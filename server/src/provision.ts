import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { adminDatabaseUrl } from './config/database.ts';
import { enroll } from './modules/auth/enrollment.ts';
import { factorKey } from './modules/auth/factor.ts';

async function main() {
  const url = adminDatabaseUrl(
    process.env.ADMIN_MIGRATION_URL ?? '',
    'admin_migrator',
    process.env,
  );
  if (process.stdin.isTTY)
    throw new Error('Provide input through a private pipe');
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }, { schema: 'admin' }),
  });
  try {
    let data = '';
    for await (const chunk of process.stdin.setEncoding('utf8')) {
      data += chunk;
      if (data.length > 4096) throw new Error('Invalid enrollment');
    }
    await enroll(
      db,
      factorKey(process.env.ADMIN_FACTOR_KEY),
      process.argv[2],
      JSON.parse(data),
    );
  } finally {
    await db.$disconnect();
  }
}
main().catch(() => {
  console.error('Admin enrollment failed');
  process.exitCode = 1;
});
