import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { Worker, parentPort } from 'node:worker_threads';
import request from 'supertest';

const port = process.env.TEST_PG_PORT;
assert(port && /^\d+$/.test(port));
const database = '@127.0.0.1:' + port + '/epolia_records_test';
const runtimeUrl = 'postgresql://api_runtime:test-api' + database;
const fixtureUrl = 'postgresql://postgres:only-in-tests' + database;
assert.equal(process.env.NODE_ENV, 'test');
assert.equal(process.env.DOTENV_CONFIG_PATH, '/dev/null');
assert(process.env.DATABASE_URL === (parentPort ? runtimeUrl : fixtureUrl));

export const back = createRequire(process.env.BACK_ROOT + '/package.json');

// Each Back boots with exactly one access policy and the restricted API role.
if (parentPort) {
  const app = back('./dist/app').default;
  const { config } = back('./dist/config/env');
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  parentPort.postMessage({
    port: server.address().port,
    reviewers: config.studentVerificationReviewerIds,
  });
}

export async function startBack(policy: {
  STUDENT_VERIFICATION_REVIEWER_IDS?: string;
  ADMIN_RECORDS_PUBLIC_KEY?: string;
}) {
  const worker = new Worker(new URL(import.meta.url), {
    env: {
      NODE_ENV: 'test',
      DOTENV_CONFIG_PATH: '/dev/null',
      TEST_PG_PORT: port,
      BACK_ROOT: process.env.BACK_ROOT,
      DATABASE_URL: runtimeUrl,
      ...policy,
    },
  });
  const [ready] = await once(worker, 'message');
  const origin = 'http://127.0.0.1:' + ready.port;
  const reviewers: Set<string> = ready.reviewers;
  return { origin, reviewers, api: request(origin), stop: () => worker.terminate() };
}
