import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { rollbackCommits } from "./admin-history.mjs";

// The shared rollback checks approvals, receipts and API requirements.
// For a server rollback the Admin migration history must also match.
const target = process.env.TARGET;
assert(["dev", "prod"].includes(target), "Invalid Admin rollback target");
const [current, previous] = rollbackCommits(target);
function migrations(commit) {
  assert(/^[a-f0-9]{40}$/.test(commit));
  return execFileSync(
    "git",
    ["rev-parse", "--verify", commit + ":server/prisma/migrations"],
    { encoding: "utf8" },
  ).trim();
}
const schema = migrations(current);
assert.equal(
  migrations(previous),
  schema,
  "Admin migrations differ. Do not reverse migrations.",
);
execFileSync("git", [
  "diff", "--quiet", previous, current, "--", "server/prisma/schema.prisma",
]);
appendFileSync(
  process.env.GITHUB_STEP_SUMMARY,
  `Admin server and dashboard: ${current} → ${previous}. Unchanged Admin migration tree: ${schema}.\n`,
);
