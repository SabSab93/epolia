export const services = ['Front', 'Back', 'Admin'] as const;
export interface Deployment {
  tag?: string;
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
export interface Iteration {
  recordedAt?: string;
  commitment?: string[];
  production?: Partial<Record<(typeof services)[number], Deployment[]>>;
  title: string;
  startDate: string;
  duration: number;
}
export interface Issue {
  id: string;
  title: string;
  url: string;
  createdAt: string;
  closedAt: string | null;
}
export interface Ticket extends Issue {
  excluded?: boolean;
  acceptanceAsOf?: string;
  acceptedAt?: string | null;
  points?: number;
  sprint: string;
  status: string | null;
  parent: boolean;
}
export interface Board {
  adminHistoryUnavailable?: boolean;
  merges?: Partial<Record<Service, Merge[]>>;
  asOf: string;
  sprints: Iteration[];
  issues: Ticket[];
}
export interface Page {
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

export type PageInfo = { hasNextPage: boolean; endCursor: string | null };
export type Service = (typeof services)[number];
export type Merge = { createdAt: string; mergedAt: string };
export type Post = (
  query: string,
  variables: Record<string, string | null>,
) => Promise<unknown>;
