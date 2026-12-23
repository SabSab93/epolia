import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { createServerApp } from '../src/runtime.ts';

test('a DEV function routes only Admin API requests behind Vercel', async () => {
  const ref = 'a'.repeat(20);
  const api = createServerApp({
    ADMIN_ENV: 'dev',
    ADMIN_SUPABASE_REF: ref,
    ADMIN_DATABASE_URL: `postgresql://admin_runtime.${ref}:example@aws-0-eu-west-3.pooler.supabase.com:6543/postgres?schema=admin&sslmode=verify-full`,
    ADMIN_FACTOR_KEY: '1'.repeat(64),
    VERCEL: '1',
  });
  assert.equal(api.get('trust proxy'), 1);
  const client = request(api);
  await client
    .get('/api/health')
    .expect('Cache-Control', 'no-store')
    .expect(200, { status: 'ok' });
  await client.get('/api/admin/session').expect(401);
  await client.get('/api/admin/team').expect(401);
  await client
    .post('/api/admin/login')
    .set('X-Forwarded-For', '192.0.2.1')
    .send({})
    .expect(400);
  await client.get('/api/users').expect(404);
});
