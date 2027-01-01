import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mock, test } from 'node:test';
import type { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../src/app.ts';
import { hashPassword } from '../src/modules/auth/password.ts';

const path = '/api/admin/login';
const password = 'test-only-password';

function loginClient(
  account: { active: boolean; passwordHash: string } | null = null,
) {
  const findUnique = mock.fn(async () => account);
  const transaction = mock.fn(async () =>
    assert.fail('Unexpected session attempt'),
  );
  const db = { account: { findUnique }, $transaction: transaction };
  const api = request(
    createApp(db as unknown as PrismaClient, randomBytes(32)),
  );
  return { api, findUnique, transaction };
}

function refusalHeaders(response: request.Response) {
  const headers = { ...response.headers };
  assert.equal(headers['cache-control'], 'no-store');
  assert.equal(headers['set-cookie'], undefined);
  assert.equal(headers.location, undefined);
  assert.equal(headers['ratelimit-remaining'], '9');
  // Only the clock and the time left in the current window may vary.
  delete headers.date;
  delete headers['ratelimit-reset'];
  return headers;
}

test('invalid login addresses are rejected before account lookup or a challenge', async (t) => {
  const errors = t.mock.method(console, 'error', () => {});
  const warnings = t.mock.method(console, 'warn', () => {});
  let expected;
  for (const email of [
    null,
    {},
    '',
    '  ',
    'missing-domain',
    'a@@example.invalid',
    'a@invalid',
    'a b@example.invalid',
    'a\0b@example.invalid',
    'a@example.invalid\n',
    'a\u007fb@example.invalid',
    'a\ud800b@example.invalid',
    'a'.repeat(255),
    'İ'.repeat(128) + '@example.invalid',
  ]) {
    const { api, findUnique, transaction } = loginClient();
    const response = await api.post(path).send({ email, password });
    assert.equal(findUnique.mock.callCount(), 0);
    assert.equal(transaction.mock.callCount(), 0);
    assert.equal(response.status, 400);
    assert.equal(response.text, 'Bad Request');
    const headers = refusalHeaders(response);
    expected ??= headers;
    assert.deepEqual(headers, expected);
  }
  assert.equal(errors.mock.callCount(), 0);
  assert.equal(warnings.mock.callCount(), 0);
});

test('missing, disabled and incorrect accounts have the same credential refusal', async () => {
  const passwordHash = await hashPassword(password);
  let expected;
  for (const account of [
    null,
    { active: false, passwordHash },
    { active: true, passwordHash },
  ]) {
    const { api, findUnique, transaction } = loginClient(account);
    const response = await api.post(path).send({
      email: '  Team+Test@EXAMPLE.invalid  ',
      password: account?.active ? 'incorrect' : password,
    });
    assert.equal(findUnique.mock.callCount(), 1);
    assert.deepEqual(findUnique.mock.calls[0].arguments, [
      {
        where: { email: 'team+test@example.invalid' },
        select: { id: true, active: true, passwordHash: true },
      },
    ]);
    assert.equal(transaction.mock.callCount(), 0);
    assert.equal(response.status, 401);
    assert.equal(response.text, 'Unauthorized');
    const headers = refusalHeaders(response);
    expected ??= headers;
    assert.deepEqual(headers, expected);
  }
});

test('invalid login attempts still use the shared attempt limit', async () => {
  const { api, findUnique, transaction } = loginClient();
  for (let i = 0; i < 10; i++) {
    await api.post(path).send({ email: 'invalid', password }).expect(400);
  }
  await api
    .post(path)
    .send({ email: 'team@example.invalid', password })
    .expect(429);
  await api.post('/api/admin/verify').send({}).expect(429);
  assert.equal(findUnique.mock.callCount(), 0);
  assert.equal(transaction.mock.callCount(), 0);
});
