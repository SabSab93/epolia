import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.ts';
import { hashPassword } from '../../src/modules/auth/password.ts';
import { startSession, tokenHash } from '../../src/modules/auth/session.ts';
import { db, owner, disconnect, sessionHeaders } from './fixture.ts';

after(disconnect);

test('an internal password never grants access before the second factor', async () => {
  const api = request(createApp(db, randomBytes(32)));
  const email = 'same@example.invalid';
  const password = 'internal account only';
  const user = await owner.account.update({
    where: { email },
    data: { passwordHash: await hashPassword(password) },
  });
  const sessions = await owner.session.count();
  await api
    .post('/api/admin/login')
    .send({ email: email + '\0', password })
    .expect('Cache-Control', 'no-store')
    .expect(400, 'Bad Request');
  assert.equal(await owner.session.count(), sessions);
  await api.post('/api/admin/register').send({ email, password }).expect(404);
  await api.post('/api/auth/login').send({ email, password }).expect(404);
  await api
    .post('/api/admin/login')
    .send({ email, password: 'public-only' })
    .expect(401);
  await api
    .post('/api/admin/login')
    .set('Content-Type', 'application/json')
    .send('{"private":"not for the response"')
    .expect('Cache-Control', 'no-store')
    .expect(400, 'Bad Request');
  const login = await api
    .post('/api/admin/login')
    .send({ email: '  ' + email.toUpperCase() + '  ', password })
    .expect(202);
  assert.deepEqual(Object.keys(login.body).sort(), ['challenge', 'expiresAt']);
  await api
    .get('/api/admin/session')
    .set(sessionHeaders(login.body.challenge))
    .expect(401);
  await api
    .get('/api/admin/session')
    .set('Authorization', 'Bearer public.token.signature')
    .expect(401);
  assert.equal(
    await db.session.count({
      where: {
        tokenHash: tokenHash(login.body.challenge),
        accountId: user.id,
        verified: false,
      },
    }),
    1,
  );
});

test('logout, expiry and deactivation invalidate internal sessions', async () => {
  const api = request(createApp(db, randomBytes(32)));
  const user = await owner.account.findUniqueOrThrow({
    where: { email: 'same@example.invalid' },
  });
  const session = () => startSession(db, user.id, true);
  const get = (token: string) =>
    api.get('/api/admin/session').set(sessionHeaders(token));
  const first = await session();
  const remaining = first.expiresAt.getTime() - Date.now();
  assert(remaining > 8 * 3600000 - 10000 && remaining <= 8 * 3600000);
  const headers = sessionHeaders(first.token);
  const path = '/api/admin/session';
  await api.post('/api/admin/verify').send({}).expect(403);
  await api
    .post('/api/admin/verify')
    .set(headers)
    .set('Origin', 'https://other.invalid')
    .send({})
    .expect(403);
  await api
    .get(path)
    .set(headers)
    .set('Host', 'epolia.example.invalid')
    .expect(401);
  await api.get(path).set('Cookie', headers.Cookie).expect(401);
  await api
    .get(path)
    .set('Authorization', 'Bearer ' + first.token)
    .expect(401);
  await api
    .get(path)
    .set(headers)
    .set('Cookie', headers.Cookie + '; ' + headers.Cookie)
    .expect(401);
  await api
    .delete(path)
    .set(headers)
    .set('Origin', 'https://other.invalid')
    .expect(403);
  await api
    .delete(path)
    .set(headers)
    .set('Sec-Fetch-Site', 'same-site')
    .expect(403);
  await api.delete(path).set('Cookie', headers.Cookie).expect(403);
  await api
    .get(path)
    .set(headers)
    .set('Host', 'localhost:5174')
    .set('Origin', 'http://localhost:5174')
    .expect(200);
  const publicDb = new URL(process.env.ADMIN_DATABASE_URL!);
  function recoverPublicAccount(value: 'reset' | 'public-only') {
    execFileSync(
      'psql',
      [
        '-X',
        '-v',
        'ON_ERROR_STOP=1',
        '-U',
        'api_runtime',
        '-h',
        '127.0.0.1',
        '-p',
        publicDb.port,
        '-d',
        'epolia_admin_test',
        '-c',
        "UPDATE public.users SET credential = '" +
          value +
          "' WHERE email = 'same@example.invalid'",
      ],
      { env: { PATH: process.env.PATH, PGPASSWORD: 'test-api' } },
    );
  }
  recoverPublicAccount('reset');
  const profile = await get(first.token).expect(200);
  assert.equal(profile.body.expiresAt, first.expiresAt.toISOString());
  assert.equal(
    (await db.account.findUniqueOrThrow({ where: { id: user.id } }))
      .passwordHash,
    user.passwordHash,
  );
  recoverPublicAccount('public-only');
  assert.deepEqual(Object.keys(profile.body).sort(), [
    'email',
    'expiresAt',
    'id',
    'permissions',
  ]);
  await api
    .delete('/api/admin/session')
    .set(sessionHeaders(first.token))
    .expect(
      'Set-Cookie',
      /epolia-admin-local=;.*Expires=Thu, 01 Jan 1970.*HttpOnly/,
    )
    .expect(204);
  await get(first.token).expect(401);
  const expired = await session();
  await owner.session.update({
    where: { tokenHash: tokenHash(expired.token) },
    data: { expiresAt: new Date(0) },
  });
  await get(expired.token).expect(401);
  const revoked = await session();
  const where = { id: user.id };
  await owner.account.update({ where, data: { active: false } });
  await get(revoked.token).expect(401);
  await owner.account.update({ where, data: { active: true } });
  await get(revoked.token).expect(401);
});
