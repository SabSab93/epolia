import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { env } from "node:process";

const alias = "epolia-admin-dev-sabristis-projects.vercel.app";
const project = "epolia-admin-dev";
const commit = env.TESTED_COMMIT;
const tag = env.GITHUB_REF_NAME;
assert(
  env.TARGET === "dev" &&
    env.GITHUB_EVENT_NAME === "push" &&
    env.GITHUB_REF_TYPE === "tag" &&
    env.GITHUB_REF_PROTECTED === "true",
);
assert(
  /^dev-v[0-9]+\.[0-9]+\.[0-9]+-rc[0-9]+$/.test(tag),
  "Expected an Admin DEV tag",
);
assert(
  /^[a-f0-9]{40}$/.test(commit) &&
    env.VERCEL_TOKEN &&
    env.VERCEL_PROJECT_ID &&
    env.VERCEL_ORG_ID,
);
const run = (cmd, args, cwd) =>
  execFileSync(cmd, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
const git = (...args) => run("git", args);
const cli = resolve(env.RUNNER_TEMP, "cli/node_modules/.bin/vercel");
const vercel = (args, cwd) =>
  run(cli, [...args, "--scope", env.VERCEL_ORG_ID, "--non-interactive"], cwd);

async function preview(host) {
  const d = JSON.parse(
    vercel([
      "api",
      "/v13/deployments/" + host + "?teamId=" + env.VERCEL_ORG_ID,
    ]),
  );
  assert(
    d.name === project &&
      d.projectId === env.VERCEL_PROJECT_ID &&
      d.target === null &&
      d.readyState === "READY",
    "Expected a ready Admin DEV preview",
  );
  assert(
    /^[a-f0-9]{40}$/.test(d.meta?.epoliaCommit),
    "Missing release reference",
  );
  const response = await fetch("https://" + host + "/api/health", {
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
  });
  assert(
    response.status === 302 &&
      new URL(response.headers.get("location")).hostname === "vercel.com",
    "Vercel authentication is required",
  );
  return d;
}

const current = await preview(alias);
const previous = current.meta.epoliaCommit;
assert.equal(
  git("rev-parse", "refs/tags/" + tag + "^{commit}"),
  commit,
  "Unexpected release commit",
);
assert.equal(
  git("rev-parse", "refs/remotes/origin/main"),
  commit,
  "Tag the tested main revision",
);
git("merge-base", "--is-ancestor", previous, commit);
git(
  "diff",
  "--quiet",
  previous,
  commit,
  "--",
  "server/prisma/migrations",
  "server/prisma/schema.prisma",
);
const result = JSON.parse(
  vercel(
    [
      "deploy",
      "--yes",
      "--json",
      "--target=preview",
      "--meta",
      "epoliaCommit=" + commit,
      "--meta",
      "releaseTag=" + tag,
      "--build-env",
      "ADMIN_BUILD_TAG=" + tag,
      "--build-env",
      "ADMIN_COMMIT=" + commit,
    ],
    resolve(env.RUNNER_TEMP, "admin-site"),
  ),
);
const url = new URL(result.deployment.url);
assert(
  url.protocol === "https:" &&
    /^epolia-admin-[a-z0-9-]+-sabristis-projects\.vercel\.app$/.test(url.host),
  "Unexpected preview host",
);
const candidate = await preview(url.host);
assert(
  candidate.meta.epoliaCommit === commit && candidate.meta.releaseTag === tag,
  "Unverified revision",
);
assert.equal(
  (await preview(alias)).id,
  current.id,
  "Active release changed during build",
);
vercel(["alias", "set", url.host, alias]);
assert.equal(
  (await preview(alias)).id,
  candidate.id,
  "Unexpected active version",
);
appendFileSync(
  env.GITHUB_STEP_SUMMARY,
  [
    "",
    "### Admin DEV published",
    `- [${tag}](https://${alias}) · ${commit}`,
    `- Previous preview: ${current.url} · ${previous}`,
    `- Active preview: ${url.host}`,
    "",
  ].join("\n"),
);
