import { randomBytes, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { TOTP } from 'otpauth';
import request from 'supertest';
import { createApp } from '../../src/app.ts';
import { startSession, tokenHash } from '../../src/modules/auth/session.ts';
import { db, owner, disconnect, sessionHeaders } from './fixture.ts';

after(disconnect);
const api = request(createApp(db, randomBytes(32)));
const team = '/api/admin/team/invitations';
const identity = {
  firstName: 'Alex',
  lastName: 'Exemple',
  email: 'alex@example.invalid',
  permissions: ['MARKETING'],
};
const preview = (token: string) =>
  api.post('/api/admin/invitations/preview').auth(token, { type: 'bearer' });
const activate = (token: string, data: object) =>
  api
    .post('/api/admin/invitations/activate')
    .auth(token, { type: 'bearer' })
    .send(data);

async function session(full: boolean) {
  const account = await owner.account.create({
    data: {
      email: randomUUID() + '@example.invalid',
      passwordHash: 'fixture',
      secondFactor: 'fixture',
      permissions: { create: { permission: full ? 'FULL' : 'MARKETING' } },
    },
  });
  return (await startSession(db, account.id, true)).token;
}
const invite = (auth: string, data: object) =>
  api.post(team).set(sessionHeaders(auth)).send(data);

test('only full members manage invitations, with a single outstanding link per address', async () => {
  const admin = await session(true);
  const user = await session(false);
  await api.get(team).expect(401);
  await api.get(team).set(sessionHeaders(user)).expect(403);
  await invite(user, identity).expect(403);
  for (const patch of [
    { firstName: '  ' },
    { lastName: 12 },
    { email: 'invalid' },
    { permissions: ['FULL', 'PROJECT'] },
    { permissions: ['OWNER'] },
  ])
    await invite(admin, { ...identity, ...patch }).expect(400);
  const before = Date.now();
  const { body: created } = await invite(admin, identity).expect(201);
  const expiry = Date.parse(created.invitation.expiresAt);
  assert(expiry >= before + 86400000 && expiry <= Date.now() + 86400000);
  const id = created.invitation.id;
  const row = await owner.invitation.findUniqueOrThrow({ where: { id } });
  assert.equal(row.tokenHash, tokenHash(created.token));
  const { body: list } = await api
    .get(team)
    .set(sessionHeaders(admin))
    .expect(200);
  assert.deepEqual(list.invitations, [created.invitation]);
  assert(
    !('tokenHash' in created.invitation) && !('token' in created.invitation),
  );
  await invite(admin, {
    ...identity,
    email: identity.email.toUpperCase(),
  }).expect(409);
  await api
    .delete(team + '/' + id)
    .set(sessionHeaders(user))
    .expect(403);
  await api
    .post(team + '/' + id + '/renew')
    .set(sessionHeaders(user))
    .expect(403);
  const original = await preview(created.token).expect(200);
  const { body: fresh } = await api
    .post(team + '/' + id + '/renew')
    .set(sessionHeaders(admin))
    .expect(200);
  await preview(created.token).expect(410, 'Gone');
  await preview(fresh.token).expect(200);
  await activate(fresh.token, {
    password: randomUUID(),
    setup: original.body.setup,
    code: new TOTP({ secret: original.body.secret }).generate(),
  }).expect(400);
  await owner.invitation.update({
    where: { id: fresh.invitation.id },
    data: { expiresAt: new Date() },
  });
  await preview(fresh.token).expect(410, 'Gone');
  await activate(fresh.token, {}).expect(410, 'Gone');
  const { body: renewed } = await api
    .post(team + '/' + fresh.invitation.id + '/renew')
    .set(sessionHeaders(admin))
    .expect(200);
  await api
    .delete(team + '/' + renewed.invitation.id)
    .set(sessionHeaders(admin))
    .expect(204);
  await preview(renewed.token).expect(410);
});

for (const permission of ['MARKETING', 'FULL']) {
  test(
    permission +
      ' enrollment is bound to the invitation and consumed once, even concurrently',
    async () => {
      const admin = await session(true);
      const email = permission.toLowerCase() + '@example.invalid';
      const input = { ...identity, email, permissions: [permission] };
      const {
        body: { token },
      } = await invite(admin, input).expect(201);
      const first = await preview(token).expect(200);
      const {
        body: { invitation, secret, setup },
      } = await preview(token).expect(200);
      assert.equal(invitation.email, email);
      assert.notEqual(secret, first.body.secret);
      const otp = new TOTP({ secret });
      const password = randomUUID();
      const code = otp.generate();
      const data = { password, setup, code };
      let invalid = '000000';
      while (otp.validate({ token: invalid, window: 1 }) !== null)
        invalid = String(Number(invalid) + 1).padStart(6, '0');
      await activate(token, { ...data, code: invalid }).expect(
        422,
        'Unprocessable Entity',
      );
      await activate(token, { ...data, setup: 'tampered' }).expect(400);
      await activate(token, {
        ...data,
        email: identity.email,
        permissions: ['FULL'],
      }).expect(400);
      await activate(token, { ...data, password: 'short' }).expect(400);
      assert.equal(await db.account.count({ where: { email } }), 0);
      const results = await Promise.all([
        activate(token, data),
        activate(token, data),
      ]);
      assert.deepEqual(results.map((r) => r.status).sort(), [204, 410]);
      await preview(token).expect(410);
      await activate(token, data).expect(410);
      await invite(admin, input).expect(409, { code: 'ACCOUNT_EXISTS' });
      const account = await db.account.findUniqueOrThrow({ where: { email } });
      assert.equal(account.firstName, identity.firstName);
      assert.equal(account.lastName, identity.lastName);
      assert.notEqual(password, account.passwordHash);
      const login = await api
        .post('/api/admin/login')
        .send({ email, password })
        .expect(202);
      const challenge = login.body.challenge;
      await api
        .post('/api/admin/verify')
        .set('X-Epolia-Admin', '1')
        .send({ challenge, code })
        .expect(401);
      const next = otp.generate({ timestamp: Date.now() + 30000 });
      const verified = await api
        .post('/api/admin/verify')
        .set('X-Epolia-Admin', '1')
        .send({ challenge, code: next })
        .expect(200);
      const headers = {
        Cookie: verified.headers['set-cookie'][0].split(';')[0],
        'X-Epolia-Admin': '1',
      };
      await api.get('/api/admin/access/MARKETING').set(headers).expect(204);
      await api
        .get('/api/admin/team')
        .set(headers)
        .expect(permission === 'FULL' ? 200 : 403);
    },
  );
}

test('activation leaves a separately created account unchanged and cannot insert directly', async () => {
  const admin = await session(true);
  const email = 'conflict@example.invalid';
  const {
    body: { token, invitation },
  } = await invite(admin, { ...identity, email, permissions: ['FULL'] }).expect(
    201,
  );
  const {
    body: { secret, setup },
  } = await preview(token).expect(200);
  const data = { email, passwordHash: 'original', secondFactor: 'unchanged' };
  await assert.rejects(db.account.create({ data }));
  const existing = await owner.account.create({ data });
  await activate(token, {
    setup,
    password: randomUUID(),
    code: new TOTP({ secret }).generate(),
  }).expect(410);
  await preview(token).expect(410);
  await api
    .post(team + '/' + invitation.id + '/renew')
    .set(sessionHeaders(admin))
    .expect(410);
  assert.deepEqual(await db.account.findUnique({ where: { email } }), existing);
  assert.equal(await db.grant.count({ where: { accountId: existing.id } }), 0);
});
