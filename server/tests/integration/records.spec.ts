import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
} from 'node:crypto';
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../src/app.ts';
import { startSession } from '../../src/modules/auth/session.ts';
import { businessConnection } from '../../src/modules/business/connection.ts';
import { db, owner, disconnect } from './fixture.ts';

after(disconnect);

test('delegates only authorized records actions and filters business responses', async (t) => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const origin = 'http://127.0.0.1:3000';
  const connection = businessConnection(
    'local',
    origin,
    privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
  );
  assert.ok(connection);
  const hosted = request(
    createApp(db, randomBytes(32), { ...connection, vercel: true }),
  );
  const api = request(createApp(db, randomBytes(32), connection));
  const account = await owner.account.create({
    data: {
      email: randomUUID() + '@example.invalid',
      passwordHash: 'fixture',
      secondFactor: 'fixture',
      permissions: { create: { permission: 'PROJECT' } },
    },
  });
  const token = (await startSession(db, account.id, true)).token;
  const auth = {
    'X-Epolia-Admin': '1',
    Cookie: 'private=fixture; epolia-admin-local=' + token,
    'X-Role': 'FULL',
  };
  const id = randomUUID();
  const base = '/api/admin/student-verifications';
  const path = base + '/' + id;
  const queue = base + '?reviewable=true';
  const row = {
    id,
    status: 'PENDING',
    scanStatus: 'CLEAN',
    validFrom: '2026-09-01',
    validUntil: null,
    firstName: 'Alex',
    lastName: null,
    createdAt: new Date().toISOString(),
  };
  const filtered = {
    ...row,
    schoolDocumentStorageKey: 'secret',
    email: 'private@example.invalid',
  };
  const calls: string[] = [];
  const proofs = new Set<string>();
  const fetchMock = t.mock.method(
    globalThis,
    'fetch',
    async (url: string, init: RequestInit) => {
      const headers = new Headers(init.headers);
      const bearer = headers.get('Authorization') ?? '';
      assert.notEqual(bearer, 'Bearer ' + token);
      assert.equal(headers.has('Cookie'), false);
      assert.equal(headers.has('X-Role'), false);
      assert.equal(init.redirect, 'error');
      const proof = jwt.verify(bearer.slice(7), publicKey, {
        issuer: 'epolia-admin:local',
        audience: 'epolia-back:local',
        algorithms: ['RS256'],
      }) as jwt.JwtPayload;
      assert.equal(proof.sub, account.id);
      assert.equal(proof.scope, 'STUDENT_RECORDS');
      assert.equal(proof.method, init.method);
      assert.equal(
        proof.digest,
        createHash('sha256')
          .update(String(init.body ?? ''))
          .digest('hex'),
      );
      assert.equal(url, origin + proof.path);
      assert.ok(proof.iat && proof.exp && proof.exp - proof.iat <= 30);
      assert.ok(proof.jti && !proofs.has(proof.jti));
      proofs.add(proof.jti);
      assert.doesNotMatch(JSON.stringify(proof), /@|Unreadable/);
      calls.push(proof.path);
      if (proof.path === queue)
        return Response.json({ items: [filtered], nextCursor: null });
      if (proof.path === path + '?reviewable=true')
        return Response.json(filtered);
      if (proof.path === path + '/document')
        return new Response('fixture', {
          headers: {
            'Content-Disposition': 'attachment; filename="justificatif.pdf"',
            'Content-Type': 'application/octet-stream',
          },
        });
      if (
        proof.path === path + '/review' &&
        JSON.parse(String(init.body)).status === 'APPROVED'
      )
        return Response.json({
          id,
          ...JSON.parse(String(init.body)),
          email: 'private@example.invalid',
        });
      if (proof.path === path + '/review')
        return Response.json(
          {
            code: 'STUDENT_VERIFICATION_ALREADY_REVIEWED',
            message: 'private',
          },
          { status: 409 },
        );
      throw new Error('Unavailable');
    },
  );
  await api.get(queue).expect(401);
  await api.get(queue).set(auth).expect(403);
  const grant = {
    accountId: account.id,
    permission: 'STUDENT_RECORDS' as const,
  };
  await owner.grant.create({ data: grant });
  const review = { status: 'REJECTED', rejectionReason: 'Unreadable' };
  await api
    .get(base + '?status=APPROVED')
    .set(auth)
    .expect(400);
  await api
    .get(queue + '&after=bad')
    .set(auth)
    .expect(400);
  await api
    .patch(path + '/review')
    .set(auth)
    .send({ ...review, actor: randomUUID() })
    .expect(400);
  await api
    .get(path + '/document?url=https://example.invalid')
    .set(auth)
    .expect(400);
  await api.delete(path).set(auth).expect(404);
  await api
    .get(queue + '&path=admin/student-verifications')
    .set(auth)
    .expect(400);
  const rewrite = '?path=admin/student-verifications';
  await hosted
    .get(base + rewrite + '&reviewable=true&url=unknown')
    .set(auth)
    .expect(400);
  assert.equal(fetchMock.mock.callCount(), 0);
  await hosted
    .get(base + rewrite + '&reviewable=true')
    .set(auth)
    .expect(200, { items: [row], nextCursor: null });
  await hosted
    .get(base + '?path=untrusted&reviewable=true')
    .set(auth)
    .expect(200, { items: [row], nextCursor: null });
  await api
    .get(queue)
    .set(auth)
    .expect(200, { items: [row], nextCursor: null });
  await api
    .get(path + '?reviewable=true')
    .set(auth)
    .expect(200, row);
  const file = await hosted
    .get(path + '/document' + rewrite + '/' + id + '/document')
    .set(auth)
    .expect(200)
    .expect('Cache-Control', 'no-store');
  assert.equal(file.body.toString(), 'fixture');
  const approval = {
    status: 'APPROVED',
    validFrom: '2026-09-01',
    validUntil: '2027-08-31',
  };
  await api
    .patch(base + '/' + id.toUpperCase() + '/review')
    .set(auth)
    .send(approval)
    .expect(200, { id, ...approval });
  await hosted
    .patch(path + '/review' + rewrite + '/' + id + '/review')
    .set(auth)
    .send(review)
    .expect(409, { code: 'STUDENT_VERIFICATION_ALREADY_REVIEWED' });
  await api
    .get(queue + '&after=' + id)
    .set(auth)
    .expect(503, 'Service Unavailable');
  assert.equal(calls.length, 8);
  await request(createApp(db, randomBytes(32)))
    .get(queue)
    .set(auth)
    .expect(503, 'Service Unavailable');
  fetchMock.mock.mockImplementationOnce(async () =>
    Response.json({
      items: [{ ...row, firstName: { detail: 'private' } }],
      nextCursor: null,
    }),
  );
  await api.get(queue).set(auth).expect(503, 'Service Unavailable');
  fetchMock.mock.mockImplementationOnce(async () =>
    Response.json(
      { code: 'STUDENT_DOCUMENT_SCAN_NOT_CLEAN', detail: 'private' },
      { status: 409 },
    ),
  );
  await api
    .patch(path + '/review')
    .set(auth)
    .send(approval)
    .expect(409, 'Conflict');
  await owner.grant.deleteMany({ where: grant });
  await api
    .patch(path + '/review')
    .set(auth)
    .send(review)
    .expect(403);
  await owner.grant.create({
    data: { accountId: account.id, permission: 'FULL' },
  });
  await api.get(queue).set(auth).expect(200);
  await owner.account.update({
    where: { id: account.id },
    data: { active: false },
  });
  await api.get(queue).set(auth).expect(401);
  assert.equal(fetchMock.mock.callCount(), 11);
});
