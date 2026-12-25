import { createHash, randomBytes } from 'node:crypto';
import type { Prisma } from '@prisma/client';

export function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export async function startSession(
  db: Prisma.TransactionClient,
  accountId: string,
  verified: boolean,
) {
  const token = randomBytes(32).toString('base64url');
  const lifetimeMinutes = verified ? 8 * 60 : 3;
  const expiresAt = new Date(Date.now() + lifetimeMinutes * 60_000);
  await db.session.create({
    data: { tokenHash: tokenHash(token), accountId, verified, expiresAt },
  });
  return { token, expiresAt };
}

export function bearerToken(header?: string) {
  return /^Bearer ([\w-]{43})$/.exec(header ?? '')?.[1];
}

export async function currentSession(
  db: Prisma.TransactionClient,
  token?: string,
) {
  if (!token) return null;
  const session = await db.session.findUnique({
    where: {
      tokenHash: tokenHash(token),
      verified: true,
      expiresAt: { gt: new Date() },
      account: { active: true },
    },
    select: {
      expiresAt: true,
      account: {
        select: {
          id: true,
          email: true,
          permissions: { select: { permission: true } },
        },
      },
    },
  });
  if (!session) return null;
  const { id, email, permissions } = session.account;
  return {
    id,
    email,
    permissions: permissions.map((grant) => grant.permission),
    expiresAt: session.expiresAt,
  };
}
