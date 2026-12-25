import assert from 'node:assert/strict';
import test from 'node:test';
import { createPrismaClient } from '../src/prisma/client.ts';
import { adminDatabaseUrl } from '../src/config/database.ts';
import { createServerApp } from '../src/runtime.ts';

test('database connections cannot use migration credentials or public tables', () => {
  for (const url of [
    'invalid-secret',
    'postgresql://admin_migrator@127.0.0.1/epolia_admin_test?schema=admin',
    'postgresql://admin_runtime@127.0.0.1/epolia_admin_test?schema=public',
    'postgresql://admin_runtime@db.invalid/epolia_admin_test?schema=admin',
  ]) {
    assert.throws(
      () => createPrismaClient(url),
      /Expected the local Admin database/,
    );
  }
});

const ref = 'a'.repeat(20);
const env = { ADMIN_ENV: 'dev', ADMIN_SUPABASE_REF: ref };
const runtime = `postgresql://admin_runtime.${ref}:example@aws-0-eu-west-3.pooler.supabase.com:6543/postgres?schema=admin&sslmode=verify-full`;
const migration = runtime
  .replace('admin_runtime', 'admin_migrator')
  .replace('6543', '5432');

test('only the dedicated DEV project, role, schema and TLS mode are accepted', () => {
  const app = new URL(adminDatabaseUrl(runtime, 'admin_runtime', env));
  assert.equal(app.searchParams.get('sslmode'), 'verify-full');
  assert.match(app.searchParams.get('sslrootcert') ?? '', /supabase-ca\.crt$/);
  const cli = new URL(adminDatabaseUrl(migration, 'admin_migrator', env));
  assert.equal(cli.searchParams.get('sslmode'), 'verify-full');
  assert.equal(
    cli.searchParams.get('sslrootcert'),
    app.searchParams.get('sslrootcert'),
  );
  for (const url of [
    migration,
    runtime.replace('admin_runtime', 'postgres'),
    runtime.replace(ref, 'b'.repeat(20)),
    runtime.replace('6543', '5432'),
    runtime.replace('schema=admin', 'schema=public'),
    runtime.replace('verify-full', 'disable'),
    runtime.replace('supabase.com', 'supabase.com.invalid'),
    runtime + '&host=other',
    'postgresql://admin_runtime@127.0.0.1/epolia_admin_test?schema=admin',
  ]) {
    assert.throws(
      () => adminDatabaseUrl(url, 'admin_runtime', env),
      /Invalid Admin DEV/,
    );
  }
  assert.throws(() => adminDatabaseUrl(runtime, 'admin_migrator', env));
  for (const ADMIN_ENV of ['local', 'pp', 'prod']) {
    assert.throws(() =>
      adminDatabaseUrl(runtime, 'admin_runtime', { ...env, ADMIN_ENV }),
    );
  }
});

test('DEV cannot start without authentication or with migration credentials', () => {
  assert.throws(() => createServerApp(env), /runtime connection/);
  const config = { ...env, ADMIN_DATABASE_URL: runtime };
  assert.throws(() => createServerApp(config), /ADMIN_FACTOR_KEY/);
  assert.throws(
    () => createServerApp({ ...config, ADMIN_MIGRATION_URL: migration }),
    /runtime connection/,
  );
});

test('PROD requires its own reference, runtime role and factor key', () => {
  const prodRef = 'p'.repeat(20);
  const prod = { ADMIN_ENV: 'prod', ADMIN_PROD_SUPABASE_REF: prodRef };
  const url = runtime.replace(ref, prodRef);
  assert.equal(
    new URL(adminDatabaseUrl(url, 'admin_runtime', prod)).username,
    'admin_runtime.' + prodRef,
  );
  for (const invalid of [
    runtime,
    migration,
    url.replace('verify-full', 'disable'),
  ]) {
    assert.throws(() => adminDatabaseUrl(invalid, 'admin_runtime', prod));
  }
  assert.throws(() =>
    adminDatabaseUrl(url, 'admin_runtime', { ...env, ...prod }),
  );
  assert.throws(() =>
    adminDatabaseUrl(runtime, 'admin_runtime', { ...prod, ...env }),
  );
  assert.throws(() => createServerApp(prod), /runtime connection/);
  const config = { ...prod, ADMIN_DATABASE_URL: url };
  assert.throws(() => createServerApp(config), /ADMIN_FACTOR_KEY/);
  assert.throws(
    () => createServerApp({ ...config, ADMIN_MIGRATION_URL: migration }),
    /runtime connection/,
  );
  assert.doesNotThrow(() =>
    createServerApp({ ...config, ADMIN_FACTOR_KEY: 'f'.repeat(64) }),
  );
});
