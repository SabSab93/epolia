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

test('DEV and PP share the same business API', () => {
  const dev = readConfig({ ADMIN_ENV: 'dev' });
  assert.equal(dev.businessApi, 'https://epolia-api-dev.onrender.com');
  assert.equal(readConfig({ ADMIN_ENV: 'pp' }).businessApi, dev.businessApi);
  assert.notEqual(readConfig({}).businessApi, dev.businessApi);
});

test('invalid configuration fails without exposing its contents', () => {
  for (const PORT of ['', '0', '-1', '65536', '3000x']) {
    assert.throws(() => readConfig({ PORT }), /Invalid PORT/);
  }
  assert.throws(() => readConfig({ ADMIN_ENV: 'prod' }), /Invalid ADMIN_ENV/);
  assert.throws(
    () => readConfig({ ADMIN_ENV: 'pp', BUSINESS_API_URL: 'sensitive' }),
    { message: 'Invalid BUSINESS_API_URL for this environment' },
  );
});
