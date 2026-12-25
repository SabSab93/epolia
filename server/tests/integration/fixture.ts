import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { assertLocalDatabase } from '../../src/config/database.ts';
import { createPrismaClient } from '../../src/prisma/client.ts';

const url = process.env.ADMIN_MIGRATION_URL ?? '';
assertLocalDatabase(url, 'admin_migrator');
export const owner = new PrismaClient({
  adapter: new PrismaPg({ connectionString: url }, { schema: 'admin' }),
});
export const db = createPrismaClient(process.env.ADMIN_DATABASE_URL ?? '');

export async function disconnect() {
  await Promise.all([db.$disconnect(), owner.$disconnect()]);
}

export function sessionHeaders(token: string) {
  return { Cookie: 'epolia-admin-local=' + token, 'X-Epolia-Admin': '1' };
}
