import assert from 'node:assert/strict';

type PublicAdmin = { id: string; status: string };
type Member = { id: string; permissions: string[] };
type Match = { publicId: string; internalId: string | null };

// Read-only checklist for the rehearsal. A match never creates an account or a grant.
export function checkInventory(
  admins: PublicAdmin[],
  reviewers: Set<string>,
  team: Member[],
  verifiedOperatorId: string,
  matches: Match[],
) {
  const operator = team.find(({ id }) => id === verifiedOperatorId);
  assert(operator?.permissions.includes('FULL'), 'Verified full access required');

  const pending = new Map(admins.map((admin) => [admin.id, admin]));
  for (const id of reviewers) {
    assert.equal(pending.get(id)?.status, 'ACTIVE', 'Invalid legacy reviewer');
  }
  const assigned = new Set<string>();
  for (const { publicId, internalId } of matches) {
    assert(pending.delete(publicId), 'Unknown or duplicate public account');
    if (internalId === null) continue; // Explicitly retired, without a successor.
    assert(reviewers.has(publicId), 'Former reviewer cannot regain access');
    assert(!assigned.has(internalId), 'Duplicate internal account');
    const member = team.find(({ id }) => id === internalId);
    assert(member, 'Missing active internal account');
    assert.deepEqual(member.permissions, ['STUDENT_RECORDS'], 'Unexpected grants');
    assigned.add(internalId);
  }
  assert.equal(pending.size, 0, 'Incomplete public inventory');
  // The operator and the explicitly assigned members are the entire approved list.
  for (const { id, permissions } of team) {
    if (permissions.includes('FULL') || permissions.includes('STUDENT_RECORDS')) {
      assert(id === verifiedOperatorId || assigned.has(id), 'Unapproved records access');
    }
  }
}
