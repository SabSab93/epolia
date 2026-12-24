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
  recordedAt?: string;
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
  excluded?: boolean;
  acceptanceAsOf?: string;
  acceptedAt?: string | null;
  points?: number;
  sprint: string;
  status: string | null;
  parent: boolean;
}
interface Board {
  merges?: Partial<Record<Service, Merge[]>>;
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
                  stateReason?: string | null;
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
  'content { __typename ... on Issue {id title url createdAt closedAt stateReason subIssues {totalCount}} } ' +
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
    excluded,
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
      excluded: excluded === true,
      acceptedAt,
      points,
    });
  }
  return { asOf: board.asOf, sprints, issues: [...tickets.values()] };
}

async function readIssues(post: Post) {
  const board: Board = {
    asOf: new Date().toISOString(),
    sprints: [],
    issues: [],
  };
  let after: string | null = null;
  for (let page = 0; page < 50; page++) {
    const data = (await post(query, { after })) as NonNullable<Page['data']>;
    const project = data.user.projectV2;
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
        excluded:
          content.stateReason === 'NOT_PLANNED' ||
          content.stateReason === 'DUPLICATE',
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
type Service = (typeof services)[number];
type Merge = { createdAt: string; mergedAt: string };
const repositories = {
  Front: 'epolia-front',
  Back: 'epolia-back',
  Admin: 'epolia',
};
const mergedQuery = `query($name: String!, $after: String) {
 repository(owner:"SabSab93",name:$name) {
  pullRequests(first:100,states:[MERGED],orderBy:{field:UPDATED_AT,direction:DESC},after:$after){
   nodes { id createdAt mergedAt }
   pageInfo { hasNextPage endCursor }
  }
 }
}`;
type Post = (
  query: string,
  variables: Record<string, string | null>,
) => Promise<unknown>;

async function merges(post: Post, service: Service) {
  const merged = new Map<string, Merge>();
  let after: string | null = null;
  for (let page = 0; page < 20; page++) {
    const result = (await post(mergedQuery, {
      name: repositories[service],
      after,
    })) as {
      repository: {
        pullRequests: { nodes: (Merge & { id: string })[]; pageInfo: PageInfo };
      };
    };
    const { nodes, pageInfo } = result.repository.pullRequests;
    for (const { id, createdAt, mergedAt } of nodes) {
      if (
        !validText(id) ||
        !validDate(createdAt) ||
        !validDate(mergedAt) ||
        Date.parse(mergedAt) < Date.parse(createdAt)
      )
        throw Error('Invalid merge');
      merged.set(id, { createdAt, mergedAt });
    }
    if (pageInfo.hasNextPage === false) return [...merged.values()];
    if (!pageInfo.endCursor || after === pageInfo.endCursor) break;
    after = pageInfo.endCursor;
  }
  throw Error('Incomplete merge history');
}

async function githubBoard(token: string, send: typeof fetch, archive?: Board) {
  const signal = AbortSignal.timeout(10000);
  const post: Post = async (query, variables) => {
    const response = await send('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
        'User-Agent': 'epolia-admin',
      },
      body: JSON.stringify({ query, variables }),
      signal,
      redirect: 'error',
    });
    if (!response.ok) throw Error('GitHub unavailable');
    const result = await response.json();
    if (result.errors || !result.data) throw Error('Incomplete response');
    return result.data;
  };
  const board = await readIssues(post);
  // A missing repository never turns into a zero or removes the sprint board.
  const history: Board['merges'] = {};
  await Promise.all(
    services.map(async (service) => {
      try {
        history[service] = await merges(post, service);
      } catch {
        /* Missing or incomplete source for this service. */
      }
    }),
  );
  const evidence = new Map(
    archive?.issues.map((ticket) => [ticket.id, ticket]),
  );
  for (const ticket of board.issues) {
    const recorded = evidence.get(ticket.id);
    if (!recorded || ticket.url !== recorded.url) continue;
    if (
      recorded.acceptedAt &&
      archive &&
      Date.parse(recorded.acceptedAt) <= Date.parse(archive.asOf)
    )
      ticket.acceptedAt = recorded.acceptedAt;
    if (recorded.acceptedAt === null && archive) {
      ticket.acceptedAt = null;
      ticket.acceptanceAsOf = archive.asOf;
    }
    if (recorded.points !== undefined) ticket.points = recorded.points;
  }
  for (const sprint of board.sprints) {
    const recorded = archive?.sprints.find(
      (s) =>
        s.title === sprint.title &&
        s.startDate === sprint.startDate &&
        s.duration === sprint.duration,
    );
    if (recorded?.production) {
      sprint.production = recorded.production;
      sprint.recordedAt = archive?.asOf;
    }
    if (recorded?.commitment) sprint.commitment = recorded.commitment;
  }
  return { ...board, merges: history };
}

function readArchive(snapshot?: string) {
  if (!snapshot) return;
  try {
    const data: Board = JSON.parse(
      gunzipSync(Buffer.from(snapshot, 'base64'), {
        maxOutputLength: 2_000_000,
      }).toString(),
    );
    return validate(data);
  } catch {
    return;
  }
}

export function projectReader(env: NodeJS.ProcessEnv, send = fetch) {
  const {
    ADMIN_GITHUB_PROJECT_TOKEN: token,
    ADMIN_PROJECT_SNAPSHOT: snapshot,
  } = env;
  // One project per reader. A cold instance can still use the dated private export.
  const archive = readArchive(snapshot);
  let lastReading: Board | undefined;
  let pending: Promise<Board> | undefined;
  return async () => {
    if (token) {
      try {
        pending ??= githubBoard(token.trim(), send, archive).finally(() => {
          pending = undefined;
        });
        lastReading = await pending;
        return { ...lastReading, source: 'github', stale: false };
      } catch {
        if (lastReading)
          return { ...lastReading, source: 'snapshot', stale: true };
      }
    }
    return archive ? { ...archive, source: 'snapshot', stale: !!token } : null;
  };
}
export type ProjectReader = ReturnType<typeof projectReader>;
