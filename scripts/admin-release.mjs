import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { argv, env } from "node:process";
import { sharedServer } from "./admin-history.mjs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, "utf8"));
assert(
  env.GITHUB_EVENT_NAME === "push" &&
    event.created === true &&
    !event.deleted &&
    !event.forced &&
    event.ref === env.GITHUB_REF &&
    event.ref.startsWith("refs/tags/"),
  "Expected a new tag",
);
const tag = event.ref.slice("refs/tags/".length);
const number = "(?:0|[1-9][0-9]*)";
const match = new RegExp(
  `^(?:(dev|pp)-)?v(${number}\\.${number}\\.${number})(?:-rc(${number}))?$`,
).exec(tag);
assert(
  match && Boolean(match[1]) === (match[3] !== undefined),
  "Invalid Admin tag",
);
const target = match[1] || "prod";
const version = match[2];
const object = git("show-ref", "--hash", "--verify", event.ref);
const commit = git("rev-parse", "--verify", object + "^{commit}");
assert(
  [object, commit].includes(env.GITHUB_SHA) &&
    [object, commit].includes(event.after),
  "Tag changed",
);
assert(
  git(
    "for-each-ref",
    "--count=1",
    "--contains=" + commit,
    "refs/remotes/origin/",
  ),
  "Push the branch first",
);
if (target === "prod") {
  assert(
    env.GITHUB_REF_PROTECTED === "true",
    "Expected a protected stable tag",
  );
  const tips = git(
    "for-each-ref",
    "--format=%(refname)",
    "--points-at=" + commit,
    "refs/remotes/origin/",
  ).split("\n");
  assert(
    tips.includes("refs/remotes/origin/main") ||
      tips.includes("refs/remotes/origin/release/" + tag),
    "Expected the tip of main or the matching release branch",
  );
}
const pkg = JSON.parse(git("show", commit + ":dashboard/package.json"));
const lock = JSON.parse(git("show", commit + ":dashboard/package-lock.json"));
assert(
  pkg.version === version &&
    lock.version === version &&
    lock.packages[""].version === version,
  "Admin version mismatch",
);

const step = argv[2];
if (step === "identify") {
  appendFileSync(env.GITHUB_OUTPUT, `commit=${commit}\ntarget=${target}\n`);
} else {
  assert(step === "plan" || step === "apply", "Unknown operation");
  assert(
    commit === env.TESTED_COMMIT &&
      /^sha256:[a-f0-9]{64}$/.test(env.BUILD_IMAGE),
    "Unverified build",
  );
  const server =
    target === "pp" ? sharedServer(tag, commit) : { image: env.SERVER_IMAGE };
  assert(/^sha256:[a-f0-9]{64}$/.test(server.image), "Unverified Admin server");
  assert(
    target !== "pp" || !env.SERVER_IMAGE,
    "PP cannot replace the shared server",
  );
  const migrations = git("rev-parse", commit + ":server/prisma/migrations");
  const inventory = JSON.parse(
    readFileSync("scripts/simulated-api.json", "utf8"),
  );
  const api = inventory[target === "prod" ? "prod" : "test"];
  const required = inventory.requirements[version];
  assert(
    required?.length &&
      required.every((item) => api.capabilities.includes(item)) &&
      /^[a-f0-9]{40}$/.test(api.commit) &&
      /^sha256:[a-f0-9]{64}$/.test(api.digest) &&
      (target === "prod" ? api.backup === "ready" : api.health === "ok"),
    "Incompatible simulated API",
  );
  const plan = {
    tag,
    commit,
    image: env.BUILD_IMAGE,
    server,
    migrations,
    api,
    planner: git("rev-parse", "HEAD"),
    run: env.GITHUB_RUN_ID,
    attempt: env.GITHUB_RUN_ATTEMPT,
  };
  const fingerprint = createHash("sha256")
    .update(JSON.stringify(plan))
    .digest("hex");
  if (step === "plan") {
    appendFileSync(env.GITHUB_OUTPUT, "plan=" + fingerprint + "\n");
  } else {
    assert.equal(
      env.APPROVED_PLAN,
      fingerprint,
      "Plan changed. Re-run all jobs",
    );
    assert(
      target !== "prod" || env.PROD_APPROVED === "true",
      "Manual confirmation required",
    );
    // The shared rollback workflow accepts one digest per delivery.
    const receipt =
      target === "pp"
        ? plan.image
        : "sha256:" +
          createHash("sha256")
            .update(JSON.stringify([plan.image, server.image, migrations]))
            .digest("hex");
    appendFileSync(
      env.GITHUB_OUTPUT,
      `server=${server.image}\nreceipt=${receipt}\n`,
    );
  }
  appendFileSync(
    env.GITHUB_STEP_SUMMARY,
    [
      `**Admin / ${step} (simulation)** — ${target}, ${tag}, ${commit}`,
      `- Dashboard: ${plan.image}`,
      `- Server: ${server.image}` +
        (server.delivery ? " (reuse DEV " + server.delivery + ")" : ""),
      `- Simulated API: ${api.version} / ${api.commit}`,
      target === "pp"
        ? "- Dashboard only. No server replacement or migration."
        : `- Verified admin migration tree: ${migrations}`,
      "- No publication, deployment or shared database write.",
      "",
    ].join("\n"),
  );
}
