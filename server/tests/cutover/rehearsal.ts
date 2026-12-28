import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import { Secret, TOTP } from 'otpauth';
import request from 'supertest';
import { createApp } from '../../src/app.ts';
import { enroll } from '../../src/modules/auth/enrollment.ts';
import { db, owner, disconnect } from '../integration/fixture.ts';
import { back, startBack } from './back.ts';
import { checkSuggestions } from './suggestions.ts';
import { checkInventory } from './inventory.ts';

const { prisma } = back('./dist/prisma/client');
const { hashPassword } = back('./dist/modules/auth/password');
const key = randomBytes(32);
const team = '/api/admin/team';
const records = '/api/admin/student-verifications';
const queue = records + '?reviewable=true';
const decision = { status: 'REJECTED', rejectionReason: 'Test fixture' };
const email = 'shared@example.invalid';

async function createRecord(studentId: string) {
  const item = await prisma.studentVerification.create({
    data: {
      studentId,
      schoolDocumentStorageKey: 'proofs/' + randomUUID() + '.pdf',
      scanStatus: 'CLEAN',
      validFrom: new Date('2026-09-01'),
      validUntil: new Date('2027-08-31'),
    },
  });
  return {
    id: item.id,
    path: records + '/' + item.id + '/review',
    read: () =>
      prisma.studentVerification.findUniqueOrThrow({
        where: { id: item.id },
        select: {
          status: true,
          reviewedByUserId: true,
          internalActions: { select: { actorId: true, action: true, requestId: true } },
        },
      }),
  };
}

async function signUp(
  api: ReturnType<typeof request>,
  email: string,
  action: 'bootstrap' | 'create',
) {
  const password = randomUUID();
  const secret = new Secret({ size: 20 });
  const totp = new TOTP({ secret });
  await enroll(owner, key, action, {
    email,
    password,
    secret: secret.base32,
    code: totp.generate(),
  });
  const login = await api.post('/api/admin/login').send({ email, password }).expect(202);
  const challenge = login.body.challenge;
  await api
    .get(team)
    .set({ Cookie: 'epolia-admin-local=' + challenge, 'X-Epolia-Admin': '1' })
    .expect(401);
  // Use the next accepted code, never the one consumed during enrollment.
  const verified = await api
    .post('/api/admin/verify')
    .set('X-Epolia-Admin', '1')
    .send({ challenge, code: totp.generate({ timestamp: Date.now() + 30_000 }) })
    .expect(200);
  const auth = {
    Cookie: verified.headers['set-cookie'][0].split(';')[0],
    'X-Epolia-Admin': '1',
  };
  const session = await api.get('/api/admin/session').set(auth).expect(200);
  return { auth, password, id: session.body.id, permissions: session.body.permissions };
}

test('rehearse a separate internal identity, cutover, suspension and recovery', async (t) => {
  t.after(async () => {
    await Promise.all([disconnect(), prisma.$disconnect()]);
  });
  const password = randomUUID();
  const previous = await prisma.user.create({
    data: {
      email,
      passwordHash: await hashPassword(password),
      emailVerifiedAt: new Date(),
      birthDate: new Date('1998-01-01'),
      studentProfile: { create: {} },
      roles: { create: [{ role: 'ADMIN' }, { role: 'STUDENT' }] },
    },
  });
  const retired = await prisma.user.create({
    data: { status: 'SUSPENDED', roles: { create: { role: 'ADMIN' } } },
  });
  const credentials = { email: 'operator@example.invalid', password: randomUUID() };
  const applicant = await prisma.user.create({
    data: {
      email: credentials.email,
      passwordHash: await hashPassword(credentials.password),
      emailVerifiedAt: new Date(),
      birthDate: new Date('2001-01-01'),
      studentProfile: { create: {} },
      roles: { create: { role: 'STUDENT' } },
    },
  });
  const legacy = await startBack({ STUDENT_VERIFICATION_REVIEWER_IDS: previous.id });
  t.after(legacy.stop);
  const login = await legacy.api.post('/api/auth/login').send({ email, password }).expect(200);
  const legacyAuth = { Authorization: 'Bearer ' + login.body.accessToken };
  const studentLogin = await legacy.api.post('/api/auth/login').send(credentials).expect(200);
  const student = { Authorization: 'Bearer ' + studentLogin.body.accessToken };
  const old = await createRecord(applicant.id);
  await legacy.api.patch(old.path).set(legacyAuth).send(decision).expect(200);
  const history = {
    status: decision.status,
    reviewedByUserId: previous.id,
    internalActions: [],
  };
  assert.deepEqual(await old.read(), history);

  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const signed = {
    ADMIN_RECORDS_PUBLIC_KEY: publicKey.export({ type: 'spki', format: 'pem' }),
  };
  const candidate = await startBack(signed);
  t.after(candidate.stop);
  const connect = (businessApi: string) =>
    request(createApp(db, key, { target: 'local', businessApi, key: privateKey, vercel: false }));
  const admin = connect(candidate.origin);
  const operator = await signUp(admin, credentials.email, 'bootstrap');
  const member = await signUp(admin, email, 'create');
  assert.notEqual(member.id, previous.id);
  assert.deepEqual(member.permissions, []);
  await admin.get(queue).set(member.auth).expect(403);
  await admin.post('/api/admin/login').send({ email, password }).expect(401);
  await candidate.api
    .post('/api/auth/login')
    .send({ email, password: member.password })
    .expect(401);
  await admin.get(queue).set(student).expect(401);
  await admin.get(queue).set(legacyAuth).expect(401);
  await candidate.api.get('/api/auth/me').set(member.auth).expect(401);
  const grant = (id: string, permissions: string[], expectedPermissions: string[]) =>
    admin
      .put(team + '/' + id + '/permissions')
      .set(operator.auth)
      .send({ permissions, expectedPermissions });
  await grant(operator.id, [], ['FULL']).expect(409, { code: 'LAST_FULL_ACCESS' });
  await grant(member.id, ['STUDENT_RECORDS'], []).expect(204);
  const inventory = await prisma.user.findMany({
    where: { roles: { some: { role: 'ADMIN' } } },
    select: { id: true, status: true },
  });
  const { body } = await admin.get(team).set(operator.auth).expect(200);
  checkInventory(inventory, legacy.reviewers, body.accounts, operator.id, [
    { publicId: previous.id, internalId: member.id },
    { publicId: retired.id, internalId: null },
  ]);
  t.diagnostic(
    'All legacy IDs accounted for. Independent passwords, MFA and sessions verified.',
  );

  await checkSuggestions(candidate.api, student, admin, operator, member.auth);
  t.diagnostic('Suggestions approved and rejected. Pending mail and authors preserved on retry.');

  const next = await createRecord(applicant.id);
  const result = await admin.patch(next.path).set(member.auth).send(decision).expect(200);
  const audit = {
    status: decision.status,
    reviewedByUserId: null,
    internalActions: [
      {
        actorId: member.id,
        action: decision.status,
        requestId: result.headers['x-request-id'],
      },
    ],
  };
  assert.deepEqual(await next.read(), audit);
  async function checkStudent(api: typeof candidate.api) {
    const response = await api.get('/api/student-verifications/me').set(student).expect(200);
    assert.equal(response.body.currentStatus, decision.status);
    assert.equal(response.body.history[0].id, next.id);
    assert.equal(response.body.history[0].status, decision.status);
    assert.equal(response.body.history[1].id, old.id);
    assert(!response.text.includes(member.id) && !response.text.includes(previous.id));
  }
  await checkStudent(candidate.api);
  assert.equal(candidate.reviewers.size, 0);
  await legacy.api.get(queue).set(legacyAuth).expect(200);
  await legacy.stop();
  const pending = await createRecord(previous.id);
  await admin.get(queue).set(member.auth).expect(200);
  await candidate.api.get(queue).set(legacyAuth).expect(401);
  await candidate.api.patch(pending.path).set(legacyAuth).send(decision).expect(401);
  const fresh = await candidate.api
    .post('/api/auth/login')
    .send({ email, password })
    .expect(200);
  await candidate.api
    .get(queue)
    .set('Authorization', 'Bearer ' + fresh.body.accessToken)
    .expect(401);
  t.diagnostic(
    'Correct attribution before cutover. Legacy reads and decisions denied afterwards.',
  );

  await grant(member.id, [], ['STUDENT_RECORDS']).expect(204);
  async function checkRevocation(api: typeof admin, reviewers: Set<string>) {
    assert.equal(reviewers.size, 0);
    const teamList = await api.get(team).set(operator.auth).expect(200);
    checkInventory(inventory, reviewers, teamList.body.accounts, operator.id, [
      { publicId: previous.id, internalId: null },
      { publicId: retired.id, internalId: null },
    ]);
  }
  await admin.patch(pending.path).set(member.auth).send(decision).expect(403);
  await candidate.stop();
  await admin.get(queue).set(operator.auth).expect(503, { code: 'BUSINESS_API_UNAVAILABLE' });
  const suspended = await startBack({});
  t.after(suspended.stop);
  const safe = request(createApp(db, key));
  await checkRevocation(safe, suspended.reviewers);
  await safe.get(queue).set(operator.auth).expect(503, { code: 'BUSINESS_API_PENDING' });
  await safe.patch(pending.path).set(operator.auth).send(decision).expect(503);
  await safe.patch(pending.path).set(member.auth).send(decision).expect(403);
  await checkStudent(suspended.api);
  await suspended.api.get(queue).set(legacyAuth).expect(403);
  await suspended.api.patch(pending.path).set(legacyAuth).send(decision).expect(403);
  await suspended.stop();

  const restored = await startBack(signed);
  t.after(restored.stop);
  const recovered = connect(restored.origin);
  const mailQueue = '/api/admin/student-specialty-suggestions?email=pending';
  const queueAfterRestart = await recovered.get(mailQueue).set(operator.auth).expect(200);
  assert.equal(queueAfterRestart.body.length, 2);
  await checkRevocation(recovered, restored.reviewers);
  await recovered.get(queue).set(operator.auth).expect(200);
  await recovered.patch(pending.path).set(member.auth).send(decision).expect(403);
  await restored.api.patch(pending.path).set(legacyAuth).send(decision).expect(401);
  assert.deepEqual(await pending.read(), {
    status: 'PENDING',
    reviewedByUserId: null,
    internalActions: [],
  });
  assert.deepEqual(await old.read(), history);
  assert.deepEqual(await next.read(), audit);
  await recovered.patch(pending.path).set(operator.auth).send(decision).expect(200);
  assert.equal((await pending.read()).internalActions[0].actorId, operator.id);
  await recovered.delete('/api/admin/session').set(member.auth).expect(204);
  await recovered.get(queue).set(member.auth).expect(401);
  await checkStudent(restored.api);
  t.diagnostic(
    'Outage, safe suspension and recovery verified. No restored grants or lost decisions.',
  );
});
