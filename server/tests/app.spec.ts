import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.ts';
import { readConfig } from '../src/config/env.ts';

test('health reveals only status and unknown operations are denied', async () => {
  const app = request(createApp());
  await app.get('/api/health').expect(200, { status: 'ok' });
  await app.post('/api/health').expect(404);
  await app.get('/api/users').expect(404);
  await app.get('/api/proxy?url=https://example.invalid').expect(404);
});

test('DEV uses the business API and PP is rejected', () => {
  const dev = readConfig({ ADMIN_ENV: 'dev' });
  assert.equal(dev.businessApi, 'https://epolia-api-dev.onrender.com');
  assert.throws(() => readConfig({ ADMIN_ENV: 'pp' }), /Invalid ADMIN_ENV/);
  assert.notEqual(readConfig({}).businessApi, dev.businessApi);
});

test('invalid configuration fails without exposing its contents', () => {
  for (const PORT of ['', '0', '-1', '65536', '3000x']) {
    assert.throws(() => readConfig({ PORT }), /Invalid PORT/);
  }
  assert.throws(
    () => readConfig({ ADMIN_ENV: 'production' }),
    /Invalid ADMIN_ENV/,
  );
  assert.throws(
    () => readConfig({ ADMIN_ENV: 'dev', BUSINESS_API_URL: 'sensitive' }),
    { message: 'Invalid BUSINESS_API_URL for this environment' },
  );
});

test('PROD cannot contact the DEV student API even with a signing key', () => {
  const env = { ADMIN_ENV: 'prod' };
  assert.equal(readConfig(env).businessApi, undefined);
  for (const extra of [
    { BUSINESS_API_URL: 'https://epolia-api-dev.onrender.com' },
    { ADMIN_RECORDS_PRIVATE_KEY: 'secret' },
  ]) {
    assert.throws(
      () => readConfig({ ...env, ...extra }),
      /records are disabled/,
    );
  }
});
