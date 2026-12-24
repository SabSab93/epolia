import assert from 'node:assert/strict';
import test from 'node:test';
import { checkInventory } from './cutover/inventory.ts';

const admins = [
  { id: 'legacy', status: 'ACTIVE' },
  { id: 'retired', status: 'SUSPENDED' },
];
const team = [
  { id: 'operator', permissions: ['FULL'] },
  { id: 'member', permissions: ['STUDENT_RECORDS'] },
];
const reviewers = new Set(['legacy']);
const match = { publicId: 'legacy', internalId: 'member' };
const retired = { publicId: 'retired', internalId: null };
const plan = [match, retired];

test('no unlisted access or restored grants after revocation', () => {
  for (const permission of ['FULL', 'STUDENT_RECORDS']) {
    const extra = { id: 'unlisted', permissions: [permission] };
    assert.throws(
      () => checkInventory(admins, reviewers, [...team, extra], 'operator', plan),
      /Unapproved records access/,
    );
  }
  const revoked = [{ publicId: 'legacy', internalId: null }, retired];
  assert.throws(
    () => checkInventory(admins, new Set(), team, 'operator', revoked),
    /Unapproved records access/,
  );
  checkInventory(admins, new Set(), [team[0]], 'operator', revoked);
});

test('every public admin needs exactly one explicit decision', () => {
  const check = (entries: typeof plan) =>
    checkInventory(admins, reviewers, team, 'operator', entries);
  check(plan);
  assert.throws(() => check([match]), /Incomplete/);
  assert.throws(() => check([...plan, match]), /duplicate public/);
  assert.throws(() => check([{ ...match, internalId: 'missing' }, retired]), /Missing active/);
  assert.throws(
    () => check([{ ...match, internalId: 'operator' }, retired]),
    /Unexpected grants/,
  );
  assert.throws(() => check([match, { ...retired, internalId: 'member' }]), /Former reviewer/);
});

test('reject stale reviewer lists, ambiguous matches and an unusable operator', () => {
  const both = new Set(['legacy', 'retired']);
  assert.throws(() => checkInventory(admins, both, team, 'operator', plan), /Invalid legacy/);
  assert.throws(
    () => checkInventory(admins, reviewers, team, 'member', plan),
    /Verified full/,
  );
  const active = admins.map(({ id }) => ({ id, status: 'ACTIVE' }));
  assert.throws(
    () =>
      checkInventory(active, both, team, 'operator', [
        match,
        { ...retired, internalId: 'member' },
      ]),
    /Duplicate internal/,
  );
});
