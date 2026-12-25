export type GitHubGet = (path: string) => Promise<unknown>;

export interface WorkflowRun {
  id: number;
  run_attempt: number;
  path: string;
  event: string;
  head_branch: string;
  head_sha: string;
  conclusion: string;
}

export interface Job {
  name: string;
  conclusion: string;
  steps: {
    name: string;
    conclusion: string;
    completed_at: string;
  }[];
}

export interface Commit {
  sha: string;
  commit: { committer: { date: string } };
}

export interface RunsPage {
  total_count: number;
  workflow_runs: WorkflowRun[];
}

export interface JobsPage {
  total_count: number;
  jobs: Job[];
}

export interface CommitRange {
  status: string;
  total_commits: number;
  commits: Commit[];
}
