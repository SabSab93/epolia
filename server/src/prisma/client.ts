import { adminDatabaseUrl } from '../config/database.ts';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

export function createPrismaClient(
  connectionString: string,
  env: NodeJS.ProcessEnv = {},
) {
  return new PrismaClient({
    adapter: new PrismaPg(
      {
        connectionString: adminDatabaseUrl(
          connectionString,
          'admin_runtime',
          env,
        ),
        max: 2,
        connectionTimeoutMillis: 10000,
        idleTimeoutMillis: 10000,
      },
      { schema: 'admin' },
    ),
  });
}
