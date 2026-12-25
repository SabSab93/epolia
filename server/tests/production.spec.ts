import assert from 'node:assert/strict';
import test from 'node:test';
import { projectReader } from '../src/modules/project/project.ts';
import {
  adminReleases,
  addReleases,
} from '../src/modules/project/production.ts';
import type { Board } from '../src/modules/project/project.models.ts';

const sprint = { title: 'Sprint 6', startDate: '2026-12-21', duration: 14 };
const first = {
  id: 101,
  event: 'push',
  path: '.github/workflows/admin-release.yml',
  head_branch: 'v1.0.0',
  head_sha: 'a'.repeat(40),
  run_attempt: 2,
  conclusion: 'success',
};
const next = {
  ...first,
  id: 102,
  head_branch: 'v1.0.1',
  head_sha: 'b'.repeat(40),
};
const deployedAt = '2026-12-20T23:10:00Z'; // Monday in Paris
const createdAt = '2026-12-19T13:40:00Z';
const runs = [
  next,
  first,
  ...['dev-v1.0.1-rc0', 'pp-v1.0.0-rc0', 'v1.0.1-rc0', 'v1.0.2', 'v1.0.3'].map(
    (head_branch, index) => ({ ...first, id: 201 + index, head_branch }),
  ),
  { ...first, id: 301, run_attempt: 1, conclusion: 'failure' },
  { ...first, id: 302, event: 'workflow_dispatch' },
  { ...first, id: 303, path: '.github/workflows/rollback.yml' },
];
function jobs(tag: string, time: string, hasReceipt = true) {
  const names = [
    'Require fresh production approval from the Admin owner',
    'Publish the verified Admin version to the selected environment',
  ];
  if (hasReceipt)
    names.push('Delivered ' + tag + ' / sha256:' + 'c'.repeat(64));
  return Response.json({
    total_count: 1,
    jobs: [
      {
        name: 'Execute Apply',
        conclusion: 'success',
        steps: names.map((name) => ({
          name,
          conclusion: 'success',
          completed_at: time,
        })),
      },
    ],
  });
}
function commit(sha: string) {
  return { sha, commit: { committer: { date: createdAt } } };
}
function github(key: string, failures = new Set<string>()) {
  const seen: string[] = [];
  const send: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin, 'https://api.github.com');
    assert.equal(
      new Headers(init?.headers).get('authorization'),
      'Bearer ' + key,
    );
    assert.equal(init?.redirect, 'error');
    if (url.pathname === '/graphql') {
      const { variables } = JSON.parse(String(init?.body));
      const pageInfo = { hasNextPage: false, endCursor: null };
      const list = { pageInfo, nodes: [] };
      if (variables.name)
        return Response.json({ data: { repository: { pullRequests: list } } });
      return Response.json({
        data: {
          user: {
            projectV2: {
              field: {
                configuration: {
                  iterations: [sprint],
                  completedIterations: [],
                },
              },
              items: list,
            },
          },
        },
      });
    }
    const path = url.pathname.replace('/repos/SabSab93/epolia/', '');
    seen.push(path);
    if (failures.has(path.split('/')[0]))
      return new Response(null, { status: 503 });
    if (path === 'actions/workflows/admin-release.yml/runs')
      return Response.json({ total_count: runs.length, workflow_runs: runs });
    if (path === 'actions/runs/101/attempts/2/jobs')
      return jobs(first.head_branch, deployedAt);
    if (path === 'actions/runs/102/attempts/2/jobs')
      return jobs(next.head_branch, '2026-12-21T11:00:00Z');
    if (path === 'actions/runs/204/attempts/2/jobs')
      return jobs('v1.0.2', deployedAt, false);
    if (path === 'actions/runs/205/attempts/2/jobs')
      return jobs('v1.0.4', deployedAt);
    if (path === 'commits' && url.searchParams.get('sha') === first.head_sha)
      return Response.json([commit(first.head_sha)]);
    if (path === 'compare/' + first.head_sha + '...' + next.head_sha)
      return Response.json({
        status: 'ahead',
        total_commits: 1,
        commits: [commit(next.head_sha)],
      });
    throw Error('Unexpected request');
  };
  return { send, seen };
}
test('DEV and PROD read the same board, approved versions and commit ranges with separate credentials', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-25') });
  for (const key of ['dev-private', 'prod-private']) {
    const { send, seen } = github(key);
    const board = await projectReader(
      { ADMIN_GITHUB_PROJECT_TOKEN: key },
      send,
    )();
    assert.equal(board?.source, 'github');
    assert.deepEqual(board?.merges?.Admin, []);
    const deliveries = board?.sprints[0].production?.Admin;
    assert.deepEqual(
      deliveries?.map((event) => event.tag),
      ['v1.0.0', 'v1.0.1'],
    );
    assert.equal(deliveries?.[0].deployedAt, deployedAt);
    assert.deepEqual(
      deliveries?.map((event) => event.commits),
      [[createdAt], [createdAt]],
    );
    assert.equal(deliveries?.[0].failed, undefined);
    assert.equal(deliveries?.[1].rework, undefined);
    assert.equal(seen.filter((path) => path.endsWith('/jobs')).length, 4);
    assert.ok(!JSON.stringify(board).includes(key));
  }
});
test('a failed source never hides sprints or fabricates a zero or an incomplete lead time', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-25') });
  for (const source of ['actions', 'compare']) {
    const { send } = github('fixture', new Set([source]));
    const board = await projectReader(
      { ADMIN_GITHUB_PROJECT_TOKEN: 'fixture' },
      send,
    )();
    assert.equal(board?.source, 'github');
    assert.equal(board?.adminHistoryUnavailable, source === 'actions');
    assert.equal(board?.sprints[0].title, sprint.title);
    const events = board?.sprints[0].production?.Admin;
    assert.equal(events?.length, source === 'actions' ? undefined : 2);
    assert.equal(events?.[1].commits, undefined);
  }
  await assert.rejects(
    adminReleases(
      'fixture',
      async () => Response.json({ total_count: 2, workflow_runs: [first] }),
      AbortSignal.timeout(1000),
    ),
    /Incomplete/,
  );
});
test('matches Paris sprint boundaries and preserves incident records without double counting', async () => {
  const { send } = github('fixture');
  const [delivery] = await adminReleases(
    'fixture',
    send,
    AbortSignal.timeout(1000),
  );
  const board: Board = {
    asOf: '2027-01-03T23:30:00Z',
    issues: [],
    sprints: [
      {
        ...sprint,
        production: { Front: [], Admin: [{ ...delivery, failed: true }] },
      },
    ],
  };
  const last = { ...delivery, id: '2', deployedAt: '2027-01-03T22:59:59Z' };
  addReleases(board, [
    delivery,
    delivery,
    last,
    { ...last, id: '3', deployedAt: '2027-01-03T23:00:00Z' },
  ]);
  assert.deepEqual(
    board.sprints[0].production?.Admin?.map((event) => event.id),
    ['101', '2'],
  );
  assert.equal(board.sprints[0].production?.Admin?.[0].failed, true);
  assert.deepEqual(board.sprints[0].production?.Front, []);
});

test('a failed retry does not remove a release or move its publication date', async () => {
  const { send } = github('fixture');
  const retry = { ...first, run_attempt: 3, conclusion: 'failure' };
  const releases = await adminReleases(
    'fixture',
    async (input, init) => {
      const path = new URL(String(input)).pathname;
      if (path.endsWith('/admin-release.yml/runs'))
        return Response.json({ total_count: 1, workflow_runs: [retry] });
      if (path.endsWith('/101/attempts/2')) return Response.json(first);
      return send(input, init);
    },
    AbortSignal.timeout(1000),
  );
  assert.equal(releases.length, 1);
  assert.equal(releases[0].deployedAt, deployedAt);
  assert.equal(releases[0].id, '101');
});
