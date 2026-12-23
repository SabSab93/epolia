import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.ts';
import { hashPassword } from '../../src/modules/auth/password.ts';
import { startSession, tokenHash } from '../../src/modules/auth/session.ts';
import { db, owner, disconnect } from './fixture.ts';

after(disconnect);

test('an internal password never grants access before the second factor', async () => {
  const api = request(createApp(db, randomBytes(32)));
  const email = 'same@example.invalid';
  const password = 'internal account only';
  const user = await owner.account.update({
    where: { email },
    data: { passwordHash: await hashPassword(password) },
  });
  await api.post('/api/admin/register').send({ email, password }).expect(404);
  await api.post('/api/auth/login').send({ email, password }).expect(404);
  await api
    .post('/api/admin/login')
    .send({ email, password: 'public-only' })
    .expect(401);
  const login = await api
    .post('/api/admin/login')
    .send({ email: email.toUpperCase(), password })
    .expect(202);
  assert.deepEqual(Object.keys(login.body).sort(), ['challenge', 'expiresAt']);
  await api
    .get('/api/admin/session')
    .set('Authorization', 'Bearer ' + login.body.challenge)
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
    api.get('/api/admin/session').set('Authorization', 'Bearer ' + token);
  const first = await session();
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
    .set('Authorization', 'Bearer ' + first.token)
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
