import {
  isAdminRequest,
  sessionCookie,
  sessionToken,
} from './sessionCookie.ts';
import { verifyChallenge } from './factor.ts';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { PrismaClient } from '@prisma/client';
import { verifyPassword } from './password.ts';
import { currentSession, startSession, tokenHash } from './session.ts';

export function authRouter(db: PrismaClient, key: Buffer) {
  const router = Router();
  const limit = rateLimit({
    windowMs: 60_000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => res.sendStatus(429),
  });

  router.post('/login', limit, async (req, res) => {
    const { email, password } = req.body ?? {};
    if (
      typeof email !== 'string' ||
      email.length > 254 ||
      /[\p{Cc}\p{Cs}]/u.test(email) ||
      typeof password !== 'string' ||
      password.length > 128 ||
      !password
    ) {
      return res.sendStatus(400);
    }
    const address = email.trim().toLowerCase();
    if (address.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) {
      return res.sendStatus(400);
    }
    const account = await db.account.findUnique({
      where: { email: address },
      select: { id: true, active: true, passwordHash: true },
    });
    const valid = await verifyPassword(password, account?.passwordHash);
    if (!account?.active || !valid) return res.sendStatus(401);
    const challenge = await db.$transaction(async (tx) => {
      // Recheck after the password calculation in case access was revoked.
      const [current] = await tx.$queryRaw<
        { password_hash: string }[]
      >`SELECT password_hash FROM admin.accounts WHERE id = ${account.id}::uuid AND active FOR UPDATE`;
      if (current?.password_hash !== account.passwordHash) return null;
      await tx.session.deleteMany({
        where: { expiresAt: { lte: new Date() } },
      });
      return startSession(tx, account.id, false);
    });
    if (!challenge) return res.sendStatus(401);
    return res
      .status(202)
      .json({ challenge: challenge.token, expiresAt: challenge.expiresAt });
  });

  router.post('/verify', limit, async (req, res) => {
    if (!isAdminRequest(req)) return res.sendStatus(403);
    const { challenge, code } = req.body ?? {};
    if (
      typeof challenge !== 'string' ||
      !/^[\w-]{43}$/.test(challenge) ||
      typeof code !== 'string' ||
      !/^\d{6}$/.test(code)
    )
      return res.sendStatus(400);
    const session = await verifyChallenge(db, key, challenge, code);
    if (!session) return res.sendStatus(401);
    sessionCookie(req, res, session);
    return res.json({ expiresAt: session.expiresAt });
  });

  router.get('/session', async (req, res) => {
    const user = await currentSession(db, sessionToken(req));
    if (!user) return res.sendStatus(401);
    return res.json(user);
  });

  router.delete('/session', async (req, res) => {
    if (!isAdminRequest(req)) return res.sendStatus(403);
    const token = sessionToken(req);
    if (token)
      await db.session.deleteMany({ where: { tokenHash: tokenHash(token) } });
    sessionCookie(req, res);
    return res.sendStatus(204);
  });

  return router;
}
