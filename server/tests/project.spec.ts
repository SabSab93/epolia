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

test('refreshes project data after a temporary outage without fabricating a new date', async () => {
  const snapshotDate = '2026-03-21T11:00:00Z';
  const fallback = gzipSync(
    JSON.stringify({ asOf: snapshotDate, sprints: [sprint], issues: [] }),
  ).toString('base64');
  let reads = 0;
  const read = projectReader(
    { ...env, ADMIN_PROJECT_SNAPSHOT: fallback },
    async (_, init) => {
      if (JSON.parse(String(init?.body)).variables.name)
        return Response.json({ errors: [{}] });
      reads++;
      if (reads === 1) return page([node]);
      if (reads === 2) return new Response(null, { status: 403 });
      return page([
        {
          ...node,
          status: { name: 'Done' },
          content: { ...node.content, closedAt: '2026-10-12T10:00:00Z' },
        },
      ]);
    },
  );
  const first = await read();
  assert.equal(first?.source, 'github');
  assert.equal(first.issues[0].closedAt, null);
  const failed = await read();
  assert.equal(failed?.stale, true);
  assert.equal(failed.asOf, first.asOf);
  assert.deepEqual(failed.issues, first.issues);
  const latest = await read();
  assert.equal(latest?.source, 'github');
  assert.equal(latest.stale, false);
  assert.equal(latest.issues[0].status, 'Done');
  assert.equal(latest.issues[0].sprint, sprint.title);
  assert.equal(latest.issues[0].closedAt, '2026-10-12T10:00:00Z');
  assert.equal(latest.issues[0].acceptedAt, undefined);
  assert.equal(latest.issues[0].points, undefined);
});

test('both environments use the same project and return the same issues with separate credentials', async () => {
  const calls: unknown[] = [];
  async function read(key: string) {
    return projectReader(
      { ADMIN_GITHUB_PROJECT_TOKEN: key },
      async (_, init) => {
        assert.equal(
          new Headers(init?.headers).get('Authorization'),
          'Bearer ' + key,
        );
        const body = JSON.parse(String(init?.body));
        if (body.variables.name) return Response.json({ errors: [{}] });
        assert.match(
          body.query,
          /user\(login:"SabSab93"\).*projectV2\(number:7\)/s,
        );
        assert.doesNotMatch(body.query, /mutation/i);
        calls.push(body);
        return page([node]);
      },
    )();
  }
  const preview = await read('preview-fixture');
  const production = await read('production-fixture');
  assert.equal(preview?.source, 'github');
  assert.equal(production?.source, 'github');
  assert.deepEqual(calls[0], calls[1]);
  assert.deepEqual(preview.sprints, production.sprints);
  assert.deepEqual(preview.issues, production.issues);
});

test('overlapping reads share pagination but a later refresh performs a new read', async () => {
  let calls = 0;
  const read = projectReader(env, async (_, init) => {
    if (JSON.parse(String(init?.body)).variables.name)
      return Response.json({ errors: [{}] });
    calls++;
    return page([node]);
  });
  const [a, b] = await Promise.all([read(), read()]);
  assert.equal(calls, 1);
  assert.equal(a?.source, 'github');
  assert.deepEqual(a, b);
  await read();
  assert.equal(calls, 2);
  const other = projectReader(
    env,
    async () => new Response(null, { status: 401 }),
  );
  assert.equal(await other(), null);
});

test('counts distinct merged PRs, skips incomplete repositories and keeps dated evidence separate', async () => {
  const asOf = '2026-10-19T10:00:00Z';
  const snapshot = gzipSync(
    JSON.stringify({
      asOf,
      sprints: [
        { ...sprint, production: { Front: [] }, commitment: ['front'] },
      ],
      issues: [
        {
          ...issue,
          sprint: sprint.title,
          status: 'Done',
          parent: false,
          acceptedAt: '2026-10-12T10:00:00Z',
          points: 3,
        },
      ],
    }),
  ).toString('base64');
  const names = new Set<string>();
  const read = projectReader(
    { ...env, ADMIN_PROJECT_SNAPSHOT: snapshot },
    async (_, init) => {
      const {
        query,
        variables: { name, after },
      } = JSON.parse(String(init?.body));
      if (!name)
        return page([
          { ...node, content: { ...node.content, stateReason: 'NOT_PLANNED' } },
        ]);
      assert.match(query, /states:\[MERGED\]/);
      assert.doesNotMatch(query, /author|mutation/);
      names.add(name);
      const entry = {
        id: 'a',
        createdAt: '2026-10-06T09:00:00Z',
        mergedAt: '2026-10-06T11:00:00Z',
        private: 'secret',
      };
      if (name === 'epolia-back' && after)
        return Response.json({ errors: [{}] });
      const more = !after && name !== 'epolia';
      return Response.json({
        data: {
          repository: {
            pullRequests: {
              nodes:
                name === 'epolia'
                  ? []
                  : after
                    ? [entry, { ...entry, id: 'b' }]
                    : [entry],
              pageInfo: { hasNextPage: more, endCursor: more ? 'next' : null },
            },
          },
        },
      });
    },
  );
  const board = await read();
  assert.deepEqual(names, new Set(['epolia', 'epolia-front', 'epolia-back']));
  assert.equal(board?.source, 'github');
  assert.equal(board?.issues[0].excluded, true);
  assert.equal(board?.issues[0].points, 3);
  assert.equal(board?.issues[0].acceptedAt, '2026-10-12T10:00:00Z');
  assert.equal(board?.merges?.Front?.length, 2);
  assert.equal(board?.merges?.Back, undefined);
  assert.deepEqual(board?.merges?.Admin, []);
  assert.equal(board?.sprints[0].recordedAt, asOf);
  assert.deepEqual(board?.sprints[0].production, { Front: [] });
  assert.deepEqual(board?.sprints[0].commitment, ['front']);
  assert(!JSON.stringify(board).includes('secret'));
});
