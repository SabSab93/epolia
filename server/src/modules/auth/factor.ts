import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { TOTP } from 'otpauth';
import { startSession, tokenHash } from './session.ts';

export function factorKey(value?: string) {
  if (!value || !/^[0-9a-f]{64}$/i.test(value))
    throw new Error('Invalid ADMIN_FACTOR_KEY');
  return Buffer.from(value, 'hex');
}

export function protectFactor(key: Buffer, email: string, secret: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(Buffer.from(email));
  const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), data]).toString('base64');
}

export function openFactor(key: Buffer, email: string, encrypted: string) {
  const data = Buffer.from(encrypted, 'base64');
  const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
  cipher.setAAD(Buffer.from(email));
  cipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([
    cipher.update(data.subarray(28)),
    cipher.final(),
  ]).toString('utf8');
}

export function verifiedStep(secret: string, code: string) {
  const totp = new TOTP({ secret });
  const timestamp = Date.now();
  const delta = totp.validate({ token: code, timestamp, window: 1 });
  return delta === null ? null : totp.counter({ timestamp }) + delta;
}

export async function verifyChallenge(
  db: PrismaClient,
  key: Buffer,
  challenge: string,
  code: string,
) {
  const hash = tokenHash(challenge);
  return db.$transaction(async (tx) => {
    const pending = await tx.session.findUnique({
      where: {
        tokenHash: hash,
        verified: false,
        expiresAt: { gt: new Date() },
      },
      select: { accountId: true },
    });
    if (!pending) return null;
    // Serialize verification and recovery for this account.
    const [account] = await tx.$queryRaw<
      { email: string; second_factor: string; last_step: number | null }[]
    >`SELECT email, second_factor, last_step FROM admin.accounts WHERE id = ${pending.accountId}::uuid AND active FOR UPDATE`;
    if (!account) return null;
    const secret = openFactor(key, account.email, account.second_factor);
    const step = verifiedStep(secret, code);
    if (step === null || step <= (account.last_step ?? -1)) return null;
    const used = await tx.session.deleteMany({
      where: {
        tokenHash: hash,
        verified: false,
        expiresAt: { gt: new Date() },
      },
    });
    if (!used.count) return null;
    await tx.account.update({
      where: { id: pending.accountId },
      data: { lastStep: step },
      select: { id: true },
    });
    return startSession(tx, pending.accountId, true);
  });
}
