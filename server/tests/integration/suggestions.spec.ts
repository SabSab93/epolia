import {
  generateKeyPairSync,
  randomBytes,
  randomUUID,
  createHash,
} from 'node:crypto';
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../src/app.ts';
import { startSession } from '../../src/modules/auth/session.ts';
import { db, owner, disconnect, sessionHeaders } from './fixture.ts';

after(disconnect);

test('forwards only permitted moderation operations and protects private fields', async (t) => {
  const { privateKey: key, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const businessApi = 'http://127.0.0.1:3000';
  const api = request(
    createApp(db, randomBytes(32), {
      target: 'local',
      key,
      businessApi,
      vercel: true,
    }),
  );
  const account = await owner.account.create({
    data: {
      email: randomUUID() + '@example.invalid',
      passwordHash: 'fixture',
      secondFactor: 'fixture',
      permissions: { create: { permission: 'STUDENT_RECORDS' } },
    },
  });
  const auth = sessionHeaders((await startSession(db, account.id, true)).token);
  const base = '/api/admin/student-specialty-suggestions';
  const id = randomUUID();
  const decision = base + '/' + id + '/decision';
  const body = { status: 'REJECTED', reason: 'Fixture reason' };
  const row = {
    id,
    domainId: 'catalogue:audio',
    name: 'Mix',
    description: 'Fixture',
    createdAt: new Date().toISOString(),
    status: 'PENDING',
    reviewedAt: null,
    serviceId: null,
    rejectionReason: null,
  };
  const item = {
    id: 'hors-cesu-123',
    domainId: row.domainId,
    label: row.name,
    family: 'Audio',
  };
  const confirmed = { id, status: body.status, emailStatus: 'PENDING' };
  const paths: string[] = [];
  let response = () =>
    Response.json([{ ...row, studentId: randomUUID(), email: account.email }]);
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    assert.ok(!headers.has('cookie'));
    assert.equal(init.redirect, 'error');
    const proof = jwt.verify(
      headers.get('authorization')!.slice(7),
      publicKey,
      {
        algorithms: ['RS256'],
        issuer: 'epolia-admin:local',
        audience: 'epolia-back:local',
      },
    ) as jwt.JwtPayload;
    assert.equal(proof.sub, account.id);
    assert.equal(proof.scope, 'SERVICES');
    assert.equal(proof.method, init.method);
    assert.equal(
      proof.digest,
      createHash('sha256')
        .update(String(init.body ?? ''))
        .digest('hex'),
    );
    assert.equal(url, businessApi + proof.path);
    paths.push(proof.path);
    return response();
  });
  await api.get(base).expect(401);
  await api.get(base).set(auth).set('X-Role', 'FULL').expect(403);
  await api
    .get(base + '/catalog')
    .set(auth)
    .expect(403);
  await api.post(decision).set(auth).send(body).expect(403);
  await owner.grant.create({
    data: { accountId: account.id, permission: 'SERVICES' },
  });
  await api
    .get(base + '?user=fake')
    .set(auth)
    .expect(400);
  await api
    .get(base + '?email=sent')
    .set(auth)
    .expect(400);
  await api
    .get(base + '?after=abc')
    .set(auth)
    .expect(400);
  await api
    .post(decision)
    .set(auth)
    .send({ ...body, actorId: account.id })
    .expect(400);
  await api
    .post(decision)
    .set(auth)
    .send({ ...body, reason: ' ' })
    .expect(400);
  assert.deepEqual(paths, []);
  await api
    .get(base + '?path=ignored')
    .set(auth)
    .expect(200, [row])
    .expect('Cache-Control', 'no-store');
  response = () => Response.json([{ ...item, privateField: 'excluded' }]);
  await api
    .get(base + '/catalog')
    .set(auth)
    .expect(200, [item]);
  response = () => Response.json({ ...confirmed, reviewedById: account.id });
  await api.post(decision).set(auth).send(body).expect(200, confirmed);
  const waiting = {
    ...row,
    status: 'REJECTED',
    reviewedAt: row.createdAt,
    rejectionReason: body.reason,
  };
  response = () => Response.json([waiting]);
  const after = base + '?email=pending&after=' + id;
  await api.get(after).set(auth).expect(200, [waiting]);
  assert.deepEqual(paths, [
    base,
    '/api/education-catalog/candidates',
    decision,
    after,
  ]);
  response = () =>
    Response.json(
      { code: 'SPECIALTY_SUGGESTION_ALREADY_REVIEWED', detail: 'hidden' },
      { status: 409 },
    );
  await api
    .post(decision)
    .set(auth)
    .send(body)
    .expect(409, { code: 'SPECIALTY_SUGGESTION_ALREADY_REVIEWED' });
  response = () =>
    Response.json(
      { code: 'BUSINESS_API_PENDING', detail: 'private' },
      { status: 503 },
    );
  await api.get(base).set(auth).expect(503, 'Service Unavailable');
  response = () => Response.json({ detail: 'private' }, { status: 401 });
  await api.get(base).set(auth).expect(503, 'Service Unavailable');
  response = () =>
    Response.json([{ ...row, description: { nested: 'invalid' } }]);
  await api.get(base).set(auth).expect(503);
  response = () => {
    throw new Error('Connection lost');
  };
  const before = paths.length;
  await api
    .post(decision)
    .set(auth)
    .send(body)
    .expect(503, 'Service Unavailable');
  await owner.grant.deleteMany({
    where: { accountId: account.id, permission: 'SERVICES' },
  });
  await api.post(decision).set(auth).send(body).expect(403);
  assert.equal(paths.length, before + 1);
});
