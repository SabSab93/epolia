import { randomBytes, randomUUID } from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { Prisma, type PrismaClient } from '@prisma/client';
import { Secret } from 'otpauth';
import { openFactor, protectFactor, verifiedStep } from './factor.ts';
import { hashPassword } from './password.ts';
import { validPermissions } from './permissions.ts';
import { bearerToken, tokenHash } from './session.ts';

const fields = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  permissions: true,
  expiresAt: true,
} as const;

function issueLink() {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return {
    token,
    data: { id: randomUUID(), tokenHash: tokenHash(token), expiresAt },
  };
}

function clean(value: unknown) {
  return typeof value === 'string' && !/\p{Cc}/u.test(value)
    ? value.trim()
    : '';
}

// Mounted under the same FULL guard as the rest of the team management API.
export function teamInvitations(db: PrismaClient) {
  const router = Router();
  router.get('/', async (_req, res) => {
    const invitations = await db.invitation.findMany({
      select: fields,
      orderBy: { expiresAt: 'desc' },
    });
    res.json({ invitations });
  });
  router.post('/', async (req, res) => {
    const email = clean(req.body?.email).toLowerCase();
    const firstName = clean(req.body?.firstName);
    const lastName = clean(req.body?.lastName);
    const permissions: unknown = req.body?.permissions;
    if (
      !firstName ||
      !lastName ||
      firstName.length > 80 ||
      lastName.length > 80 ||
      email.length > 254 ||
      !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
      !validPermissions(permissions)
    )
      return res.sendStatus(400);
    if (await db.account.findUnique({ where: { email }, select: { id: true } }))
      return res.status(409).json({ code: 'ACCOUNT_EXISTS' });
    const { token, data } = issueLink();
    try {
      const invitation = await db.invitation.create({
        data: { ...data, firstName, lastName, email, permissions },
        select: fields,
      });
      return res.status(201).json({ invitation, token });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        return res.status(409).json({ code: 'INVITATION_EXISTS' });
      throw error;
    }
  });
  router.param('id', (_req, res, next, id: string) => {
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id))
      return res.sendStatus(400);
    next();
  });
  router.post('/:id/renew', async (req, res) => {
    const { token, data } = issueLink();
    const [invitation] = await db.invitation.updateManyAndReturn({
      where: { id: req.params.id },
      data,
      select: fields,
    });
    if (!invitation) return res.sendStatus(410);
    return res.json({ invitation, token });
  });
  router.delete('/:id', async (req, res) => {
    const result = await db.invitation.deleteMany({
      where: { id: req.params.id },
    });
    return res.sendStatus(result.count ? 204 : 410);
  });
  return router;
}

export function invitationActivation(db: PrismaClient, key: Buffer) {
  const router = Router({ caseSensitive: true, strict: true });
  router.use(
    rateLimit({
      windowMs: 60_000,
      limit: 30,
      standardHeaders: true,
      legacyHeaders: false,
      handler: (_req, res) => res.sendStatus(429),
    }),
  );
  router.post(['/preview', '/activate'], async (req, res) => {
    const token = bearerToken(req.headers.authorization);
    if (!token) return res.sendStatus(410);
    const digest = tokenHash(token);
    const invitation = await db.invitation.findUnique({
      where: { tokenHash: digest, expiresAt: { gt: new Date() } },
      select: fields,
    });
    if (!invitation) return res.sendStatus(410);

    // Every opening has its own setup. Only the device that finishes enrollment
    // determines the factor. Never expose a previous viewer's QR code.
    const context = 'invitation:' + digest;
    if (req.path === '/preview') {
      const secret = new Secret({ size: 20 }).base32;
      return res.json({
        invitation,
        secret,
        setup: protectFactor(key, context, secret),
      });
    }
    const { password, setup, code } = req.body ?? {};
    if (
      typeof password !== 'string' ||
      password.length < 12 ||
      password.length > 128 ||
      typeof setup !== 'string' ||
      typeof code !== 'string' ||
      !/^\d{6}$/.test(code) ||
      Object.keys(req.body).some(
        (field) => !['password', 'setup', 'code'].includes(field),
      )
    )
      return res.sendStatus(400);
    let secret: string;
    try {
      secret = openFactor(key, context, setup);
    } catch {
      return res.sendStatus(400);
    }
    const step = verifiedStep(secret, code);
    if (step === null) return res.sendStatus(422);
    const passwordHash = await hashPassword(password);
    const factor = protectFactor(key, invitation.email, secret);
    const [result] = await db.$queryRaw<{ activated: boolean }[]>`
      SELECT admin.activate_invitation(
        ${digest}, ${randomUUID()}::uuid, ${passwordHash}, ${factor}, ${step}::integer
      ) AS activated`;
    return res.sendStatus(result.activated ? 204 : 410);
  });
  return router;
}
