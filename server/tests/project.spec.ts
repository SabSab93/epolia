import assert from 'node:assert/strict';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { projectReader } from '../src/modules/project/project.ts';

const sprint = { title: 'Sprint 1', startDate: '2026-10-04', duration: 15 };
const issue = {
  id: 'front',
  title: 'Example',
  url: 'https://github.com/SabSab93/epolia-front/issues/1',
  createdAt: '2026-10-04T15:00:00Z',
  closedAt: null,
};
const node = {
  content: { ...issue, __typename: 'Issue', subIssues: { totalCount: 0 } },
  sprint: { title: sprint.title },
  status: null,
};
const env = { ADMIN_GITHUB_PROJECT_TOKEN: 'test-server-only' };
function page(nodes: unknown[], endCursor: string | null = null) {
  return Response.json({
    data: {
      user: {
        projectV2: {
          field: {
            configuration: { iterations: [sprint], completedIterations: [] },
          },
          items: { nodes, pageInfo: { hasNextPage: !!endCursor, endCursor } },
        },
      },
    },
  });
}
test('reads all pages and keeps unique IDs across repositories and missing fields', async () => {
  const payload = await projectReader(env, async (url, init) => {
    assert.equal(url, 'https://api.github.com/graphql');
    assert.equal(
      new Headers(init?.headers).get('Authorization'),
      'Bearer test-server-only',
    );
    const { variables, query } = JSON.parse(String(init?.body));
    assert.match(query, /^query/);
    if (!variables.after) return page([node], 'next');
    assert.equal(variables.after, 'next');
    return page([
      node,
      {
        ...node,
        content: {
          ...node.content,
          id: 'admin',
          url: issue.url.replace('-front', ''),
        },
      },
    ]);
  })();
  assert.deepEqual(
    payload?.issues.map((t) => t.id),
    ['front', 'admin'],
  );
  assert.equal(payload?.issues[0].status, null);
  assert(!JSON.stringify(payload).includes(env.ADMIN_GITHUB_PROJECT_TOKEN));
});
test('distinguishes confirmed empty, incomplete and unavailable data', async () => {
  const empty = await projectReader(env, async () => page([]))();
  assert.equal(empty?.sprints.length, 1);
  assert.deepEqual(empty.issues, []);
  const asOf = '2026-10-11T00:00:00Z';
  const snapshot = {
    ADMIN_PROJECT_SNAPSHOT: gzipSync(
      JSON.stringify({ asOf, sprints: [sprint], issues: [] }),
    ).toString('base64'),
  };
  assert.equal((await projectReader(snapshot)())?.stale, false);
  let n = 0;
  const previous = await projectReader({ ...env, ...snapshot }, async () =>
    ++n === 1 ? page([node], 'next') : Response.json({ errors: [{}] }),
  )();
  assert.equal(previous?.asOf, asOf);
  assert.equal(previous.stale, true);
  assert.deepEqual(previous.issues, []);
  assert.equal(
    await projectReader(env, async () => page([{ ...node, content: null }]))(),
    null,
  );
  assert.equal(
    await projectReader(env, async () =>
      page([
        { ...node, content: { ...node.content, url: 'https://evil.invalid' } },
      ]),
    )(),
    null,
  );
  assert.equal(await projectReader({ ADMIN_PROJECT_SNAPSHOT: 'bad' })(), null);
  assert.equal(await projectReader({})(), null);
});

test('projects only allowed fields and rejects malformed historical data', async () => {
  const read = (entry: object, record: object) =>
    projectReader({
      ADMIN_PROJECT_SNAPSHOT: gzipSync(
        JSON.stringify({
          asOf: '2026-12-23',
          sprints: [{ ...sprint, extra: 'private', ...entry }],
          issues: [
            {
              ...issue,
              parent: false,
              status: null,
              sprint: sprint.title,
              private: 'private',
              ...record,
            },
          ],
        }),
      ).toString('base64'),
    })();
  const board = await read(
    { commitment: ['front'], production: { Front: [] } },
    { acceptedAt: null, points: 0 },
  );
  assert.ok(board);
  assert.ok(!JSON.stringify(board).includes('private'));
  assert.equal(
    await read({ production: { Front: [{ id: 'bad' }] } }, {}),
    null,
  );
  assert.equal(await read({ commitment: 'front' }, {}), null);
  assert.equal(await read({}, { acceptedAt: 'bad' }), null);
});
