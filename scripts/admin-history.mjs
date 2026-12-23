import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

function read(path) {
  return JSON.parse(
    execFileSync("gh", ["api", "repos/{owner}/{repo}/actions/" + path], {
      encoding: "utf8",
    }),
  );
}

// An older run can finish last. A failed retry can hide its successful Apply.
export function recent(target, rollback = false) {
  const file = rollback ? "rollback.yml" : "admin-release.yml";
  const event = rollback ? "workflow_dispatch" : "push";
  const prefix = target === "prod" ? "v" : target + "-v";
  const results = [];
  let count = 0;
  for (let page = 1; ; page++) {
    const data = read(
      `workflows/${file}/runs?event=${event}&per_page=100&page=${page}`,
    );
    for (let run of data.workflow_runs) {
      if (run.path !== ".github/workflows/" + file || run.event !== event)
        continue;
      if (
        rollback
          ? run.head_branch !== "main" ||
            run.display_title !== "Rollback / " + target + " / apply"
          : !run.head_branch?.startsWith(prefix)
      )
        continue;
      while (run.conclusion !== "success" && run.run_attempt > 1) {
        const previous = run.run_attempt - 1;
        run = read(`runs/${run.id}/attempts/${previous}`);
        assert.equal(run.run_attempt, previous, "Incomplete attempt history");
      }
      if (run.conclusion === "success") results.push(run);
    }
    count += data.workflow_runs.length;
    if (count === data.total_count) break;
    assert(
      data.workflow_runs.length === 100 && page < 10,
      "Incomplete delivery history",
    );
  }
  results.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
  assert(
    !results[1] || results[0].updated_at !== results[1].updated_at,
    "Ambiguous delivery order",
  );
  return results;
}

export function sharedServer(tag, commit) {
  const [dev] = recent("dev");
  assert(
    dev &&
      dev.head_branch === tag.replace(/^pp-/, "dev-") &&
      dev.head_sha === commit,
    "PP requires the same candidate as the latest successful DEV delivery",
  );
  const [rollback] = recent("dev", true);
  assert(
    !rollback || Date.parse(rollback.updated_at) < Date.parse(dev.updated_at),
    "Confirm DEV again after a simulated rollback",
  );
  const { jobs } = read(`runs/${dev.id}/attempts/${dev.run_attempt}/jobs`);
  const apply = jobs.find(
    (job) => job.name === "Execute Apply" && job.conclusion === "success",
  );
  const step = apply?.steps.find(
    (item) =>
      item.name.startsWith("Admin server / ") && item.conclusion === "success",
  );
  const image = step?.name.slice("Admin server / ".length);
  assert(/^sha256:[a-f0-9]{64}$/.test(image), "Missing DEV server image");
  return { image, delivery: dev.id + "." + dev.run_attempt };
}
