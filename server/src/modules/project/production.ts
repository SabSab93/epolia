import type { Board, Deployment } from './project.models.ts';
import type {
  Commit,
  GitHubGet,
  JobsPage,
  RunsPage,
  CommitRange,
  WorkflowRun,
} from './production.models.ts';

const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' });

async function candidates(get: GitHubGet) {
  const unique = new Map<number, WorkflowRun>();
  for (let page = 1; page <= 10; page++) {
    const { total_count, workflow_runs } = (await get(
      `actions/workflows/admin-release.yml/runs?event=push&per_page=100&page=${page}`,
    )) as RunsPage;
    for (const run of workflow_runs) unique.set(run.id, run);
    if (unique.size === total_count)
      return [...unique.values()].filter(
        (run) =>
          run.path === '.github/workflows/admin-release.yml' &&
          run.event === 'push' &&
          /^v\d+\.\d+\.\d+$/.test(run.head_branch) &&
          Number.isSafeInteger(run.id) &&
          Number.isSafeInteger(run.run_attempt) &&
          /^[a-f0-9]{40}$/.test(run.head_sha),
      );
    if (workflow_runs.length < 100) break;
  }
  throw Error('Incomplete Admin release history');
}

async function publication(get: GitHubGet, run: WorkflowRun) {
  // A failed retry can hide an earlier successful Apply in the runs list.
  let { run_attempt: attempt, conclusion } = run;
  while (conclusion !== 'success' && attempt > 1) {
    attempt--;
    const prior = (await get(
      `actions/runs/${run.id}/attempts/${attempt}`,
    )) as WorkflowRun;
    if (
      prior.id !== run.id ||
      prior.run_attempt !== attempt ||
      prior.head_sha !== run.head_sha
    )
      throw Error('Incomplete Admin attempt history');
    conclusion = prior.conclusion;
  }
  if (conclusion !== 'success') return;
  const { jobs, total_count } = (await get(
    `actions/runs/${run.id}/attempts/${attempt}/jobs?per_page=100`,
  )) as JobsPage;
  if (jobs.length !== total_count) throw Error('Incomplete release jobs');
  const steps = jobs
    .find((job) => job.name === 'Execute Apply' && job.conclusion === 'success')
    ?.steps.filter((step) => step.conclusion === 'success');
  const published = steps?.find(
    (step) =>
      step.name ===
      'Publish the verified Admin version to the selected environment',
  );
  const receipt = 'Delivered ' + run.head_branch + ' / sha256:';
  if (
    !published ||
    !steps?.some(
      (step) =>
        step.name === 'Require fresh production approval from the Admin owner',
    ) ||
    !steps.some(
      (step) =>
        step.name.startsWith(receipt) &&
        /^[a-f0-9]{64}$/.test(step.name.slice(receipt.length)),
    )
  )
    return;
  if (!Number.isFinite(Date.parse(published.completed_at)))
    throw Error('Invalid release date');
  return { run, deployedAt: published.completed_at };
}

// Only complete, forward commit ranges provide a comparable lead time.
async function commitDates(get: GitHubGet, head: string, previous?: string) {
  let commits: Commit[];
  if (previous) {
    const range = (await get(`compare/${previous}...${head}`)) as CommitRange;
    if (
      range.status !== 'ahead' ||
      range.total_commits !== range.commits.length
    )
      return;
    commits = range.commits;
  } else {
    commits = (await get(`commits?sha=${head}&per_page=100`)) as Commit[];
    if (commits.length >= 100) return;
  }
  const dates = commits.map((item) => item.commit.committer.date);
  if (
    commits.some((item) => item.sha === head) &&
    dates.every((date) => Number.isFinite(Date.parse(date)))
  )
    return dates;
}

export async function adminReleases(
  token: string,
  send: typeof fetch,
  signal: AbortSignal,
): Promise<Deployment[]> {
  const get: GitHubGet = async (path) => {
    const response = await send(
      'https://api.github.com/repos/SabSab93/epolia/' + path,
      {
        headers: {
          Authorization: 'Bearer ' + token,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'epolia-admin',
        },
        redirect: 'error',
        signal,
      },
    );
    if (!response.ok) throw Error('GitHub Actions unavailable');
    return response.json();
  };
  const runs = await candidates(get);
  const releases = (await Promise.all(runs.map((run) => publication(get, run))))
    .filter((item) => item !== undefined)
    .sort((a, b) => Date.parse(a.deployedAt) - Date.parse(b.deployedAt));
  return Promise.all(
    releases.map(async ({ run, deployedAt }, index) => ({
      id: String(run.id),
      tag: run.head_branch,
      deployedAt,
      service: 'Admin',
      environment: 'prod',
      simulated: false,
      commits: await commitDates(
        get,
        run.head_sha,
        releases[index - 1]?.run.head_sha,
      ).catch(() => undefined),
    })),
  );
}

export function addReleases(board: Board, releases: Deployment[]) {
  for (const sprint of board.sprints) {
    const start = Date.parse(sprint.startDate);
    const end = start + sprint.duration * 86400000;
    const records = new Map(
      sprint.production?.Admin?.map((event) => [event.id, event]),
    );
    for (const release of releases) {
      const date = Date.parse(calendar.format(new Date(release.deployedAt)));
      if (
        date < start ||
        date >= end ||
        Date.parse(release.deployedAt) > Date.parse(board.asOf)
      )
        continue;
      const previous = records.get(release.id);
      records.set(release.id, {
        ...previous,
        ...release,
        commits: release.commits ?? previous?.commits,
      });
    }
    if (records.size)
      sprint.production = {
        ...sprint.production,
        Admin: [...records.values()],
      };
  }
}
