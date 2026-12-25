import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { env } from "node:process";
import { setTimeout as delay } from "node:timers/promises";

const prod = env.TARGET === "prod";
const project = prod ? "epolia-admin" : "epolia-admin-dev";
const alias = prod
  ? "epolia-admin.vercel.app"
  : "epolia-admin-dev-sabristis-projects.vercel.app";
const commit = env.TESTED_COMMIT;
const tag = env.GITHUB_REF_NAME;
assert(
  (prod || env.TARGET === "dev") &&
    env.GITHUB_EVENT_NAME === "push" &&
    env.GITHUB_REF_TYPE === "tag" &&
    env.GITHUB_REF_PROTECTED === "true",
);
if (prod) {
  assert(
    env.PROD_APPROVED === "true" && env.ADMIN_PROD_DOMAIN === alias,
    "Production approval required",
  );
  assert(/^v[0-9]+\.[0-9]+\.[0-9]+$/.test(tag), "Expected a stable tag");
} else {
  assert(
    /^dev-v[0-9]+\.[0-9]+\.[0-9]+-rc[0-9]+$/.test(tag),
    "Expected an Admin DEV tag",
  );
}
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
const api = (path) =>
  JSON.parse(vercel(["api", path + "?teamId=" + env.VERCEL_ORG_ID]));
const get = (host, path) =>
  fetch("https://" + host + path, {
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
  });

async function deployment(host) {
  const d = api("/v13/deployments/" + host);
  assert(
    d.name === project &&
      d.projectId === env.VERCEL_PROJECT_ID &&
      d.target === (prod ? "production" : null) &&
      d.readyState === "READY" &&
      d.id,
    "Unexpected or incomplete Admin deployment",
  );
  assert(
    /^[a-f0-9]{40}$/.test(d.meta?.epoliaCommit),
    "Missing release reference",
  );
  if (!prod) {
    const response = await get(host, "/api/health");
    assert(
      response.status === 302 &&
        new URL(response.headers.get("location")).hostname === "vercel.com",
      "Vercel authentication is required",
    );
  }
  return d;
}

async function active() {
  if (prod) {
    const site = api("/v9/projects/" + project);
    assert(
      site.name === project &&
        site.id === env.VERCEL_PROJECT_ID &&
        site.accountId === env.VERCEL_ORG_ID &&
        site.nodeVersion === "24.x",
      "Unexpected production project",
    );
    // On the first release the reserved production domain has no deployment.
    if (!site.targets?.production) return null;
  }
  return deployment(alias);
}

assert.equal(
  git("rev-parse", "refs/tags/" + tag + "^{commit}"),
  commit,
  "Unexpected release commit",
);
const current = await active();
if (current) {
  git(
    "diff",
    "--quiet",
    current.meta.epoliaCommit,
    commit,
    "--",
    "server/prisma/migrations",
    "server/prisma/schema.prisma",
  );
}

const site = resolve(env.RUNNER_TEMP, "admin-site");
const result = JSON.parse(
  vercel(
    [
      "deploy",
      "--yes",
      "--json",
      ...(prod ? ["--prod", "--skip-domain"] : ["--target=preview"]),
      "--meta",
      "epoliaCommit=" + commit,
      "--meta",
      "releaseTag=" + tag,
      "--build-env",
      "ADMIN_BUILD_TAG=" + tag,
    ],
    site,
  ),
);
const url = new URL(result.deployment.url);
assert(
  url.protocol === "https:" &&
    /^epolia-admin-[a-z0-9-]+-sabristis-projects\.vercel\.app$/.test(url.host),
  "Unexpected deployment host",
);
const candidate = await deployment(url.host);
assert(
  candidate.meta.epoliaCommit === commit && candidate.meta.releaseTag === tag,
  "Unverified revision",
);
assert.equal(
  (await active())?.id,
  current?.id,
  "Active release changed during build",
);

if (prod) {
  vercel(["promote", url.host, "--yes"], site);
} else {
  vercel(["alias", "set", url.host, alias]);
}
assert.equal(
  (await deployment(alias)).id,
  candidate.id,
  "Unexpected active version",
);
if (prod) {
  // Allow the production domain a few seconds to start serving the new function.
  for (let attempt = 1; ; attempt++) {
    const health = await get(alias, "/api/health");
    const session = await get(alias, "/api/admin/session");
    if (
      health.ok &&
      (await health.json()).status === "ok" &&
      session.status === 401
    )
      break;
    assert(
      attempt < 5,
      "Check the live production site and Admin authentication",
    );
    await delay(2000);
  }
}
appendFileSync(
  env.GITHUB_STEP_SUMMARY,
  [
    "",
    "### Admin " + env.TARGET.toUpperCase() + " published",
    `- [${tag}](https://${alias}) · ${commit}`,
    `- Previous: ${current?.meta.epoliaCommit ?? "first deployment"}`,
    `- Active deployment: ${url.host}`,
    "",
  ].join("\n"),
);
