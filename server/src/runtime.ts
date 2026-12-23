import { createApp } from './app.ts';
import { readConfig } from './config/env.ts';
import { factorKey } from './modules/auth/factor.ts';
import { createPrismaClient } from './prisma/client.ts';

export function createServerApp(env: NodeJS.ProcessEnv) {
  const { target } = readConfig(env);
  if (
    target === 'dev' &&
    (!env.ADMIN_DATABASE_URL || env.ADMIN_MIGRATION_URL)
  ) {
    throw new Error('Expected only the Admin runtime connection');
  }
  if (!env.ADMIN_DATABASE_URL) return createApp();

  const key = factorKey(env.ADMIN_FACTOR_KEY);
  const db = createPrismaClient(env.ADMIN_DATABASE_URL, env);
  const app = createApp(db, key);
  if (env.VERCEL === '1') app.set('trust proxy', 1);
  return app;
}
