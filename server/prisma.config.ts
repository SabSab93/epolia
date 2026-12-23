import { defineConfig } from 'prisma/config';
import { assertLocalDatabase } from './src/config/database.ts';

const url = process.env.ADMIN_MIGRATION_URL;
if (url) assertLocalDatabase(url, 'admin_migrator');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url },
});
