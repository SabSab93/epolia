import { assertLocalDatabase } from '../config/database.ts';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

export function createPrismaClient(connectionString: string) {
  assertLocalDatabase(connectionString, 'admin_runtime');
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }, { schema: 'admin' }),
  });
}
