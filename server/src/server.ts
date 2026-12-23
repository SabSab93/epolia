import { factorKey } from './modules/auth/factor.ts';
import { createApp } from './app.ts';
import { readConfig } from './config/env.ts';
import { createPrismaClient } from './prisma/client.ts';

const config = readConfig(process.env);
const db = process.env.ADMIN_DATABASE_URL
  ? createPrismaClient(process.env.ADMIN_DATABASE_URL)
  : undefined;
createApp(db, db ? factorKey(process.env.ADMIN_FACTOR_KEY) : undefined).listen(
  config.port,
  '127.0.0.1',
  (error) => {
    if (error) {
      console.error('Unable to start the Admin server');
      process.exitCode = 1;
      return;
    }
    console.log('Admin server listening on port ' + config.port);
  },
);
