import { instagramReport } from './modules/marketing/instagram.ts';
import { projectReader } from './modules/project/project.ts';
import { createApp } from './app.ts';
import { readConfig } from './config/env.ts';
import { factorKey } from './modules/auth/factor.ts';
import { createPrismaClient } from './prisma/client.ts';
import { recordsConnection } from './modules/records/records.routes.ts';

export function createServerApp(env: NodeJS.ProcessEnv) {
  const { target, businessApi } = readConfig(env);
  if (
    target !== 'local' &&
    (!env.ADMIN_DATABASE_URL || env.ADMIN_MIGRATION_URL)
  ) {
    throw new Error('Expected only the Admin runtime connection');
  }
  if (!env.ADMIN_DATABASE_URL) return createApp();

  const key = factorKey(env.ADMIN_FACTOR_KEY);
  const db = createPrismaClient(env.ADMIN_DATABASE_URL, env);
  const app = createApp(
    db,
    key,
    businessApi
      ? recordsConnection(
          target,
          businessApi,
          env.ADMIN_RECORDS_PRIVATE_KEY,
          env.VERCEL === '1',
        )
      : undefined,
    projectReader(env),
    instagramReport(env),
  );
  if (env.VERCEL === '1') app.set('trust proxy', 1);
  return app;
}
