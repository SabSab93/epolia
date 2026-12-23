import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { recent } from "./admin-history.mjs";

// The shared rollback checks approvals, receipts and the simulated API.
// For a server rollback the Admin migration history must also match.
const target = process.env.TARGET;
assert(["dev", "prod"].includes(target));
const releases = recent(target);
const current = releases[0];
const previous = releases.find((run) => run.head_sha !== current.head_sha);
assert(previous, "Two distinct successful Admin deliveries are required");
function migrations(run) {
  assert(/^[a-f0-9]{40}$/.test(run.head_sha));
  return execFileSync(
    "git",
    ["rev-parse", "--verify", run.head_sha + ":server/prisma/migrations"],
    { encoding: "utf8" },
  ).trim();
}
const schema = migrations(current);
assert.equal(
  migrations(previous),
  schema,
  "Admin migrations differ. Do not reverse migrations.",
);
appendFileSync(
  process.env.GITHUB_STEP_SUMMARY,
  `Admin server and dashboard: ${current.head_sha} → ${previous.head_sha}. Unchanged Admin migration tree: ${schema}. Simulation only.\n`,
);
