import assert from 'node:assert/strict';
import type request from 'supertest';
import { back } from './back.ts';

const { prisma } = back('./dist/prisma/client');
const queue = '/api/admin/student-specialty-suggestions';
const pending = queue + '?email=pending';

export async function checkSuggestions(
  api: ReturnType<typeof request>,
  student: Record<string, string>,
  admin: ReturnType<typeof request>,
  operator: { id: string; auth: Record<string, string> },
  recordsOnly: Record<string, string>,
) {
  const { auth, id: actorId } = operator;
  const source = await prisma.nonCesuServiceCandidate.findUniqueOrThrow({
    where: { reference: 166 },
  });
  const domainId = 'catalogue:' + source.familyKey;
  async function submit(name: string) {
    const { body } = await api
      .post('/api/student-specialty-suggestions')
      .set(student)
      .send({ domainId, name, description: 'Fixture' })
      .expect(201);
    assert.equal(body.domainId, domainId);
    return body.id as string;
  }
  const name = 'Rehearsal service';
  const first = await submit(name);
  const second = await submit('Rejected service');
  await admin.get(queue).set(recordsOnly).expect(403);
  const list = await admin.get(queue).set(auth).expect(200);
  assert.equal(list.body.length, 2);
  assert(!list.text.includes('studentId'));
  const reference = 2147483003;
  const serviceId = 'hors-cesu-' + reference;
  const approve = { status: 'APPROVED', serviceId };
  const reject = { status: 'REJECTED', reason: 'Outside the scope' };
  const review = (id: string, body: object) =>
    admin
      .post(queue + '/' + id + '/decision')
      .set(auth)
      .send(body);
  await review(first, approve).expect(409);
  await prisma.nonCesuServiceCandidate.create({
    data: { ...source, reference, label: name },
  });
  const catalog = await admin
    .get(queue + '/catalog')
    .set(auth)
    .expect(200);
  assert(
    catalog.body.some(
      (item: { id: string; domainId: string }) =>
        item.id === serviceId && item.domainId === domainId,
    ),
  );
  // No provider credentials exist in the disposable worker.
  for (const [id, body] of [
    [first, approve],
    [second, reject],
  ] as const) {
    const result = await review(id, body).expect(200);
    assert.deepEqual(result.body, {
      id,
      status: body.status,
      emailStatus: 'PENDING',
    });
  }
  await admin.get(queue).set(auth).expect(200, []);
  const before = await admin.get(pending).set(auth).expect(200);
  assert.equal(before.body.length, 2);
  assert(
    before.body.some(
      (item: { rejectionReason: string }) =>
        item.rejectionReason === reject.reason,
    ),
  );
  const read = () =>
    prisma.studentSpecialtySuggestion.findUniqueOrThrow({
      where: { id: second },
      include: { actions: true },
    });
  const original = await read();
  assert.equal(original.actions[0].actorId, actorId);
  assert.equal(original.reviewedById, null);
  await review(second, reject).expect(200);
  const after = await read();
  assert.deepEqual(after.reviewedAt, original.reviewedAt);
  assert.deepEqual(
    after.actions.map((a: { action: string }) => a.action).sort(),
    ['EMAIL_RETRY', 'REJECTED'],
  );
  await admin.get(pending).set(auth).expect(200, before.body);
}
