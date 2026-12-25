import { randomBytes, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { TOTP, Secret } from 'otpauth';
import request from 'supertest';
import { createApp } from '../../src/app.ts';
import { enroll } from '../../src/modules/auth/enrollment.ts';
import { startSession } from '../../src/modules/auth/session.ts';
import { db, owner, disconnect } from './fixture.ts';

after(disconnect);

test('enrollment, concurrent verification, replay and supervised recovery', async () => {
  const key = randomBytes(32);
  const api = request(createApp(db, key).set('trust proxy', 1));
  const email = 'factor@example.invalid';
  const password = randomUUID();
  const secret = new Secret({ size: 20 });
  const otp = new TOTP({ secret });
  const code = otp.generate();
  const invalid = String((Number(code) + 1) % 1000000).padStart(6, '0');
  const input = { email, password, secret: secret.base32, code };
  await assert.rejects(
    enroll(owner, key, 'create', { ...input, code: 'invalid' }),
  );
  await assert.rejects(enroll(owner, key, 'bootstrap', input));
  await enroll(owner, key, 'create', input);
  const user = await db.account.findUniqueOrThrow({ where: { email } });
  assert(!user.secondFactor.includes(secret.base32));
  const login = async () =>
    (await api.post('/api/admin/login').send({ email, password }).expect(202))
      .body.challenge;
  const verify = (challenge: string, code: string) =>
    api
      .post('/api/admin/verify')
      .set('X-Epolia-Admin', '1')
      .send({ challenge, code });
  const first = await login();
  await verify(first, invalid).expect(401);
  await verify(first, code).expect(401);
  const second = await login();
  const next = otp.generate({ timestamp: Date.now() + 30000 });
  const responses = await Promise.all([
    verify(first, next),
    verify(second, next),
  ]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 401]);
  const verified = responses.find((r) => r.status === 200)!;
  assert.deepEqual(Object.keys(verified.body), ['expiresAt']);
  const cookie = verified.headers['set-cookie'][0];
  assert.match(
    cookie,
    /^epolia-admin-local=.*Path=\/api\/admin; Expires=.*; HttpOnly; SameSite=Strict$/,
  );
  const profile = () =>
    api
      .get('/api/admin/session')
      .set({ Cookie: cookie.split(';')[0], 'X-Epolia-Admin': '1' });
  await profile().expect(200);
  const pending = await startSession(db, user.id, false);
  await assert.rejects(
    enroll(owner, key, 'recover', { ...input, code: otp.generate() }),
    /new factor/,
  );
  await profile().expect(200);
  const newPassword = randomUUID();
  const replacement = new Secret({ size: 20 });
  await enroll(owner, key, 'recover', {
    email,
    password: newPassword,
    secret: replacement.base32,
    code: new TOTP({ secret: replacement }).generate(),
  });
  await profile().expect(401);
  await verify(pending.token, next).expect(401);
  await api.post('/api/admin/login').send({ email, password }).expect(401);
  assert.equal(await db.session.count({ where: { accountId: user.id } }), 0);
  const fresh = await api
    .post('/api/admin/login')
    .send({ email, password: newPassword })
    .expect(202);
  const newCode = new TOTP({ secret: replacement }).generate({
    timestamp: Date.now() + 30000,
  });
  const hosted = {
    Host: 'epolia.example.invalid',
    Origin: 'https://epolia.example.invalid',
    'X-Forwarded-Proto': 'https',
    'Sec-Fetch-Site': 'same-origin',
    'X-Epolia-Admin': '1',
  };
  const success = await verify(fresh.body.challenge, newCode)
    .set(hosted)
    .expect(200);
  const secure = success.headers['set-cookie'][0];
  assert.match(
    secure,
    /^__Host-epolia-admin=.*; Path=\/; Expires=.*; HttpOnly; Secure; SameSite=Strict$/,
  );
  assert(!secure.includes('Domain='));
  const session = () =>
    api
      .get('/api/admin/session')
      .set(hosted)
      .set('Cookie', secure.split(';')[0]);
  await session().expect(200);
  await session().set('Origin', 'https://another.example.invalid').expect(401);
  await session().set('Cookie', cookie.split(';')[0]).expect(401);
  await verify(fresh.body.challenge, newCode).expect(429);
});
