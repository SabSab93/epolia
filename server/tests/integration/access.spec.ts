import { randomBytes, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.ts';
import { startSession } from '../../src/modules/auth/session.ts';
import { db, owner, disconnect } from './fixture.ts';

after(disconnect);

test('independent section grants, direct requests and concurrent changes to full access', async () => {
  const api = request(
    createApp(db, randomBytes(32), undefined, async () => ({
      asOf: '2026-10-01',
      source: 'snapshot',
      stale: false,
      sprints: [],
      issues: [],
    })),
  );
  const first = await owner.account.findUniqueOrThrow({
    where: { email: 'first@example.invalid' },
  });
  const member = await owner.account.create({
    data: {
      email: 'member@example.invalid',
      passwordHash: 'fixture',
      secondFactor: 'fixture',
    },
  });
  const admin = 'Bearer ' + (await startSession(db, first.id, true)).token;
  const user = 'Bearer ' + (await startSession(db, member.id, true)).token;
  const marketing = '/api/admin/marketing/instagram';
  await api.get(marketing).expect(401);
  await api
    .get(marketing)
    .set('Authorization', admin)
    .expect(503, { code: 'ANALYTICS_DISABLED' });
  const team = '/api/admin/team';
  const save = (
    auth: string,
    id: string,
    permissions: unknown,
    expectedPermissions: string[] = [],
  ) =>
    api
      .put(team + '/' + id + '/permissions')
      .set('Authorization', auth)
      .send({ permissions, expectedPermissions });
  const access = (permission: string) =>
    api.get('/api/admin/access/' + permission).set('Authorization', user);
  await api.get('/api/admin/project').expect(401);
  await api
    .get('/api/admin/project')
    .set('Authorization', admin)
    .expect('Cache-Control', 'no-store')
    .expect(200);
  await api.get(team).expect(401);
  await api
    .get(team)
    .set(
      'Authorization',
      'Bearer ' + (await startSession(db, first.id, false)).token,
    )
    .expect(401);
  const list = await api.get(team).set('Authorization', admin).expect(200);
  assert.deepEqual(Object.keys(list.body.accounts[0]).sort(), [
    'email',
    'firstName',
    'id',
    'lastName',
    'permissions',
  ]);
  await save(user, member.id, ['FULL']).expect(403);
  await save(admin, first.id, [], ['FULL']).expect(409, {
    code: 'LAST_FULL_ACCESS',
  });
  await assert.rejects(
    owner.account.update({
      where: { id: first.id },
      data: { active: false },
    }),
    /LAST_FULL_ACCESS/,
  );
  await save(admin, randomUUID(), []).expect(404);
  for (const invalid of [
    'FULL',
    ['unknown'],
    ['REPORTS', 'REPORTS'],
    ['FULL', 'PROJECT'],
  ]) {
    await save(admin, member.id, invalid).expect(400);
  }
  await api
    .put(team + '/' + member.id + '/permissions')
    .set('Authorization', admin)
    .send({ permissions: ['FULL'] })
    .expect(400);
  let previous: string[] = [];
  for (const permissions of [
    [],
    ['MARKETING'],
    ['STUDENT_RECORDS'],
    ['MARKETING', 'STUDENT_RECORDS', 'REPORTS'],
    ['PROJECT', 'SERVICES'],
  ]) {
    await save(admin, member.id, permissions, previous).expect(204);
    previous = permissions;
    await api
      .get(marketing)
      .set('Authorization', user)
      .expect(permissions.includes('MARKETING') ? 503 : 403);
    for (const permission of [
      'PROJECT',
      'MARKETING',
      'STUDENT_RECORDS',
      'SERVICES',
      'REPORTS',
      'FULL',
    ]) {
      await access(permission).expect(
        permissions.includes(permission) ? 204 : 403,
      );
    }
    await api
      .get('/api/admin/project')
      .set('Authorization', user)
      .expect(permissions.includes('PROJECT') ? 200 : 403);
    await api.get(team).set('Authorization', user).expect(403);
    await api
      .get('/api/admin/student-verifications')
      .set('Authorization', user)
      .expect(permissions.includes('STUDENT_RECORDS') ? 503 : 403);
    await api
      .patch('/api/admin/student-specialty-suggestions/1')
      .set('Authorization', user)
      .expect(permissions.includes('SERVICES') ? 503 : 403);
  }
  await save(admin, member.id, ['FULL'], ['MARKETING']).expect(409, {
    code: 'PERMISSIONS_CHANGED',
  });
  await access('MARKETING').expect(403);
  await save(admin, member.id, ['FULL'], previous.reverse()).expect(204);
  await access('MARKETING').expect(204);
  await api.get(team).set('Authorization', user).expect(200);
  const results = await Promise.all([
    save(admin, first.id, [], ['FULL']),
    save(user, member.id, [], ['FULL']),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [204, 409]);
  assert.equal(
    await db.grant.count({
      where: { permission: 'FULL', account: { active: true } },
    }),
    1,
  );
});
