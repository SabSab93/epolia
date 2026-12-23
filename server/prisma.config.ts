import { defineConfig } from 'prisma/config';
import { adminDatabaseUrl } from './src/config/database.ts';

const url = process.env.ADMIN_MIGRATION_URL;

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    url: url ? adminDatabaseUrl(url, 'admin_migrator', process.env) : undefined,
  },
});
