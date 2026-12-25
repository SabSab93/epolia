import { fileURLToPath } from 'node:url';

export function assertLocalDatabase(
  value: string,
  role: 'admin_migrator' | 'admin_runtime',
) {
  const db = URL.parse(value);
  if (
    !db ||
    db.protocol !== 'postgresql:' ||
    db.hostname !== '127.0.0.1' ||
    db.username !== role ||
    db.pathname !== '/epolia_admin_test' ||
    db.search !== '?schema=admin' ||
    db.hash
  ) {
    throw new Error('Expected the local Admin database and matching role');
  }
}

// This public CA comes from Supabase Database Settings. Both clients verify the host.
const certificate = fileURLToPath(
  new URL('../../prisma/supabase-ca.crt', import.meta.url),
);

export function adminDatabaseUrl(
  value: string,
  role: 'admin_migrator' | 'admin_runtime',
  env: NodeJS.ProcessEnv,
) {
  if (!env.ADMIN_ENV || env.ADMIN_ENV === 'local') {
    assertLocalDatabase(value, role);
    return value;
  }
  const db = URL.parse(value);
  const production = env.ADMIN_ENV === 'prod';
  const ref = production ? env.ADMIN_PROD_SUPABASE_REF : env.ADMIN_SUPABASE_REF;
  if (
    (!production && env.ADMIN_ENV !== 'dev') ||
    (production ? env.ADMIN_SUPABASE_REF : env.ADMIN_PROD_SUPABASE_REF) ||
    !ref ||
    !/^[a-z0-9]{20}$/.test(ref) ||
    !db ||
    db.protocol !== 'postgresql:' ||
    !/^aws-\d+-eu-[a-z]+-\d+\.pooler\.supabase\.com$/.test(db.hostname) ||
    db.username !== role + '.' + ref ||
    !db.password ||
    db.port !== (role === 'admin_runtime' ? '6543' : '5432') ||
    db.pathname !== '/postgres' ||
    db.search !== '?schema=admin&sslmode=verify-full' ||
    db.hash
  ) {
    throw new Error(
      production
        ? 'Invalid Admin PROD database or role'
        : 'Invalid Admin DEV database or role',
    );
  }
  db.searchParams.set('sslrootcert', certificate);
  return db.href;
}
