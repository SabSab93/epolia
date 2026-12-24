import { gunzipSync } from 'node:zlib';

const services = ['Front', 'Back', 'Admin'] as const;
interface Deployment {
  id: string;
  service: string;
  environment: string;
  simulated: boolean;
  deployedAt: string;
  commits?: string[];
  failed?: boolean;
  restoredAt?: string;
  rework?: boolean;
}
interface Iteration {
  commitment?: string[];
  production?: Partial<Record<(typeof services)[number], Deployment[]>>;
  title: string;
  startDate: string;
  duration: number;
}
interface Issue {
  id: string;
  title: string;
  url: string;
  createdAt: string;
  closedAt: string | null;
}
interface Ticket extends Issue {
  acceptedAt?: string | null;
  points?: number;
  sprint: string;
  status: string | null;
  parent: boolean;
}
interface Board {
  asOf: string;
  sprints: Iteration[];
  issues: Ticket[];
}
interface Page {
  errors?: unknown;
  data?: {
    user: {
      projectV2: {
        field: {
          configuration: {
            iterations: Iteration[];
            completedIterations: Iteration[];
          };
        };
        items: {
          pageInfo: { hasNextPage: boolean; endCursor: string | null };
          nodes: {
            content:
              | (Issue & {
                  __typename: string;
                  subIssues: { totalCount: number };
                })
              | null;
            sprint: { title: string } | null;
            status: { name: string } | null;
          }[];
        };
      };
    };
  };
}

const query =
  'query($after: String) { user(login:"SabSab93") { projectV2(number:7) {' +
  'field(name:"Sprint") { ... on ProjectV2IterationField { configuration {' +
  'iterations {title startDate duration} completedIterations {title startDate duration} } } } ' +
  'items(first:100, after:$after) { pageInfo {hasNextPage endCursor} nodes {' +
  'content { __typename ... on Issue {id title url createdAt closedAt subIssues {totalCount}} } ' +
  'sprint:fieldValueByName(name:"Sprint") { ... on ProjectV2ItemFieldIterationValue {title} } ' +
  'status:fieldValueByName(name:"Status") { ... on ProjectV2ItemFieldSingleSelectValue {name} }' +
  '} } } } }';

const issueUrl =
  /^https:\/\/github\.com\/SabSab93\/epolia(?:-back|-front|-doc)?\/issues\/[1-9]\d*$/;

function validDate(value: unknown) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}
function validText(value: unknown) {
  return typeof value === 'string' && !!value.trim();
}
function readDeployment({
  id,
  service,
  environment,
  simulated,
  deployedAt,
  commits,
  failed,
  restoredAt,
  rework,
}: Deployment) {
  if (
    !validText(id) ||
    !validText(service) ||
    !validText(environment) ||
    typeof simulated !== 'boolean' ||
    !validDate(deployedAt) ||
    (commits !== undefined &&
      (!Array.isArray(commits) || !commits.every(validDate))) ||
    (failed !== undefined && typeof failed !== 'boolean') ||
    (rework !== undefined && typeof rework !== 'boolean') ||
    (restoredAt !== undefined && !validDate(restoredAt))
  )
    throw Error('Invalid production log');
  return {
    id,
    service,
    environment,
    simulated,
    deployedAt,
    commits,
    failed,
    restoredAt,
    rework,
  };
}

function readIteration({
  title,
  startDate,
  duration,
  commitment,
  production,
}: Iteration) {
  if (
    !validText(title) ||
    !validDate(startDate) ||
    new Date(startDate).toISOString().slice(0, 10) !== startDate ||
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 366 ||
    (commitment !== undefined &&
      (!Array.isArray(commitment) || !commitment.every(validText)))
  )
    throw Error('Invalid sprint');
  const sprint: Iteration = { title, startDate, duration, commitment };
  if (production !== undefined) {
    if (
      !production ||
      typeof production !== 'object' ||
      Array.isArray(production)
    )
      throw Error('Invalid production log');
    sprint.production = {};
    for (const name of services) {
      const events = production[name];
      if (events !== undefined)
        sprint.production[name] = events.map(readDeployment);
    }
  }
  return sprint;
}

function validate(board: Board) {
  const sprints = board.sprints
    .map(readIteration)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  const names = new Set(sprints.map((s) => s.title));
  if (!validDate(board.asOf) || !names.size || names.size !== sprints.length)
    throw Error('Invalid iterations');
  const tickets = new Map<string, Ticket>();
  for (const {
    id,
    title,
    url,
    createdAt,
    closedAt,
    status,
    sprint,
    parent,
    acceptedAt,
    points,
  } of board.issues) {
    if (
      !validText(id) ||
      !validText(title) ||
      typeof url !== 'string' ||
      !issueUrl.test(url) ||
      !names.has(sprint) ||
      typeof parent !== 'boolean' ||
      (status !== null && !validText(status)) ||
      !validDate(createdAt) ||
      (closedAt !== null && !validDate(closedAt)) ||
      (acceptedAt != null && !validDate(acceptedAt)) ||
      (points !== undefined && (!Number.isFinite(points) || points < 0))
    )
      throw Error('Invalid issue');
    tickets.set(id, {
      id,
      title,
      url,
      createdAt,
      closedAt,
      status,
      sprint,
      parent,
      acceptedAt,
      points,
    });
  }
  return { asOf: board.asOf, sprints, issues: [...tickets.values()] };
}

async function githubBoard(token: string, send: typeof fetch) {
  const board: Board = {
    asOf: new Date().toISOString(),
    sprints: [],
    issues: [],
  };
  const signal = AbortSignal.timeout(10000);
  let after: string | null = null;
  for (let page = 0; page < 50; page++) {
    const response = await send('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
        'User-Agent': 'epolia-admin',
      },
      body: JSON.stringify({ query, variables: { after } }),
      signal,
      redirect: 'error',
    });
    if (!response.ok) throw Error('Project unavailable');
    const result: Page = await response.json();
    if (result.errors || !result.data) throw Error('Incomplete project');
    const project = result.data.user.projectV2;
    const { completedIterations, iterations } = project.field.configuration;
    board.sprints = [...completedIterations, ...iterations];
    for (const { content, sprint, status } of project.items.nodes) {
      if (!content) throw Error('Restricted project item');
      if (content.__typename !== 'Issue' || !sprint) continue;
      const { id, title, url, createdAt, closedAt, subIssues } = content;
      board.issues.push({
        id,
        title,
        url,
        createdAt,
        closedAt,
        parent: subIssues.totalCount > 0,
        sprint: sprint.title,
        status: status?.name || null,
      });
    }
    const { hasNextPage, endCursor }: PageInfo = project.items.pageInfo;
    if (!hasNextPage) return validate(board);
    if (!endCursor || after === endCursor) break;
    after = endCursor;
  }
  throw Error('Incomplete pagination');
}
type PageInfo = { hasNextPage: boolean; endCursor: string | null };

export function projectReader(env: NodeJS.ProcessEnv, send = fetch) {
  const {
    ADMIN_GITHUB_PROJECT_TOKEN: token,
    ADMIN_PROJECT_SNAPSHOT: snapshot,
  } = env;
  // One project per reader. A cold instance can still use the dated private export.
  let lastReading: Board | undefined;
  let pending: Promise<Board> | undefined;
  return async () => {
    if (token) {
      try {
        pending ??= githubBoard(token.trim(), send).finally(() => {
          pending = undefined;
        });
        lastReading = await pending;
        return { ...lastReading, source: 'github', stale: false };
      } catch {
        if (lastReading)
          return { ...lastReading, source: 'snapshot', stale: true };
      }
    }
    if (!snapshot) return null;
    try {
      const data: Board = JSON.parse(
        gunzipSync(Buffer.from(snapshot, 'base64'), {
          maxOutputLength: 2_000_000,
        }).toString(),
      );
      const { asOf, sprints, issues } = validate(data);
      return { asOf, sprints, issues, source: 'snapshot', stale: !!token };
    } catch {
      return null;
    }
  };
}
export type ProjectReader = ReturnType<typeof projectReader>;
