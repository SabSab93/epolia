import type { PrismaClient } from '@prisma/client';
import { hashPassword } from './password.ts';
import { openFactor, protectFactor, verifiedStep } from './factor.ts';

export interface Enrollment {
  email: string;
  password: string;
  secret: string;
  code: string;
}

export async function enroll(
  db: PrismaClient,
  key: Buffer,
  action: string,
  input: Enrollment,
) {
  const { password, secret, code } = input;
  const email = input.email.trim().toLowerCase();
  if (
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
    email.length > 254 ||
    typeof password !== 'string' ||
    typeof secret !== 'string' ||
    !/^[A-Z2-7]{32}$/.test(secret) ||
    typeof code !== 'string' ||
    !/^\d{6}$/.test(code)
  )
    throw new Error('Invalid enrollment');
  const lastStep = verifiedStep(secret, code);
  if (lastStep === null) throw new Error('Invalid enrollment');
  const credentials = {
    passwordHash: await hashPassword(password),
    secondFactor: protectFactor(key, email, secret),
    lastStep,
  };
  if (action === 'recover') {
    const previous = await db.account.findUniqueOrThrow({
      where: { email, active: true },
      select: { secondFactor: true },
    });
    if (openFactor(key, email, previous.secondFactor) === secret) {
      throw new Error('Recovery requires a new factor');
    }
    await db.account.update({
      where: { email, active: true, secondFactor: previous.secondFactor },
      data: credentials,
    });
    return;
  }
  if (action !== 'create' && action !== 'bootstrap')
    throw new Error('Unknown operation');
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`LOCK TABLE admin.accounts IN SHARE ROW EXCLUSIVE MODE`;
    const bootstrap = action === 'bootstrap';
    if (bootstrap && (await tx.account.count()))
      throw new Error('Bootstrap requires an empty database');
    if (
      !bootstrap &&
      !(await tx.grant.count({
        where: { permission: 'FULL', account: { active: true } },
      }))
    )
      throw new Error('Bootstrap required');
    await tx.account.create({
      data: {
        email,
        ...credentials,
        permissions: bootstrap ? { create: { permission: 'FULL' } } : undefined,
      },
    });
  });
}
