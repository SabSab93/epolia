import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

// These fixtures have no remote, real tag, database, Vercel access or network.
const commit = "a".repeat(40);
const previous = "b".repeat(40);
const image = "sha256:" + "c".repeat(64);
const { version } = JSON.parse(readFileSync("dashboard/package.json", "utf8"));
const dev = `dev-v${version}-rc0`;
function fixture(t, tag = dev) {
  const root = mkdtempSync(join(tmpdir(), "admin-rehearsal-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = (name) => join(root, name);
  const bin = file("cli/node_modules/.bin");
  mkdirSync(bin, { recursive: true });
  mkdirSync(file("admin-site"));
  const stub = (name, body) =>
    writeFileSync(join(bin, name), "#!/bin/sh\nset -eu\n" + body, {
      mode: 0o700,
    });
  const ref = "refs/tags/" + tag;
  writeFileSync(
    file("event"),
    JSON.stringify({ created: true, after: commit, ref }),
  );
  writeFileSync(
    file("offline.mjs"),
    `globalThis.fetch=async url=>{
       if(process.env.TARGET==="prod") return url.endsWith("/api/health")
         ? Response.json({status:"ok"}) : new Response(null,{status:401});
       return new Response(null,{status:process.env.PUBLIC?200:302,headers:{location:"https://vercel.com/sso-api"}});
     }`,
  );
  const config = {
    PATH: bin,
    SERVER_PACKAGE: readFileSync("server/package.json", "utf8"),
    RUNNER_TEMP: root,
    NODE_OPTIONS: "--import=" + file("offline.mjs"),
    GITHUB_EVENT_PATH: file("event"),
    GITHUB_OUTPUT: file("output"),
    GITHUB_STEP_SUMMARY: file("summary"),
    GITHUB_REF: ref,
    GITHUB_REF_NAME: tag,
    GITHUB_REF_TYPE: "tag",
    GITHUB_SHA: commit,
    GITHUB_REF_PROTECTED: "true",
    GITHUB_RUN_ID: "200",
    GITHUB_RUN_ATTEMPT: "1",
    GITHUB_EVENT_NAME: "push",
    TESTED_COMMIT: commit,
    BUILD_IMAGE: image,
    SERVER_IMAGE: image,
    TARGET: "dev",
    ADMIN_PROD_DOMAIN: "epolia-admin.vercel.app",
    VERCEL_ORG_ID: "team_fake",
    VERCEL_PROJECT_ID: "prj_fake",
    VERCEL_TOKEN: "fictional-token",
  };
  stub(
    "git",
    `
case "$1" in
 show-ref) echo "${commit}" ;;
 rev-parse)
   case "$2" in
     refs/remotes/*) exit 2 ;;
     refs/tags/*) echo "\${PUBLISH_COMMIT:-${commit}}" ;;
     *) echo "${commit}" ;;
   esac ;;
 show)
   case "$2" in
     "${commit}:server/package.json") echo "$SERVER_PACKAGE" ;;
     "${commit}:dashboard/package.json") /bin/cat dashboard/package.json ;;
     "${commit}:dashboard/package-lock.json") /bin/cat dashboard/package-lock.json ;;
     *) exit 2 ;;
   esac ;;
 diff) test -z "\${MIGRATIONS:-}" ;;
 *) exit 2 ;;
esac`,
  );
  stub(
    "gh",
    `echo '{"total_count":1,"workflow_runs":[{"event":"push","path":".github/workflows/admin-release.yml","head_branch":"dev-v0.1.0-rc1","conclusion":"success","run_number":5}]}'`,
  );
  stub(
    "vercel",
    `
echo "$*" >> "$RUNNER_TEMP/calls"
case "$1" in
 api)
  case "$2" in
   /v9/projects/epolia-admin*)
     targets='{}'
     if [ "\${EXISTING:-}" = "1" ]; then targets='{"production":{"id":"old"}}'; fi
     echo '{"name":"epolia-admin","id":"prj_fake","nodeVersion":"24.x","accountId":"team_fake","targets":'"$targets"'}'
     exit 0 ;;
  esac
  if [ -f "$RUNNER_TEMP/aliased" ] || echo "$2" | /usr/bin/grep -q candidate; then
    id=new; sha=${commit}
    if [ "\${BAD_BUILD:-}" = "1" ]; then sha=${previous}; fi
  else
    id=old; sha=${previous}
  fi
  name=epolia-admin-dev; target=null
  if [ "$TARGET" = prod ]; then name=epolia-admin; target='"production"'; fi
  echo '{"name":"'"$name"'","id":"'"$id"'","url":"old","target":'"$target"',"readyState":"READY","projectId":"prj_fake","meta":{"epoliaCommit":"'"$sha"'","releaseTag":"'"$GITHUB_REF_NAME"'"}}' ;;
 deploy) echo '{"deployment":{"url":"https://epolia-admin-candidate-sabristis-projects.vercel.app"}}' ;;
 alias|promote) echo ok > "$RUNNER_TEMP/aliased" ;;
 *) exit 2 ;;
esac`,
  );
  function run(args, extra = {}, success = true) {
    const result = spawnSync(process.execPath, args, {
      env: { ...config, ...extra },
      encoding: "utf8",
    });
    if (success) assert.equal(result.status, 0, result.stderr);
    else assert.notEqual(result.status, 0);
  }
  function release(step, extra, success) {
    run(["scripts/admin-release.mjs", step], extra, success);
  }
  function read(name) {
    return readFileSync(file(name), "utf8");
  }
  function plan() {
    release("identify");
    release("plan");
    const hash = read("output").match(/plan=([a-f0-9]{64})/)[1];
    return { APPROVED_PLAN: hash };
  }
  return { run, release, read, plan };
}

test("DEV publishes the checked tag without relying on a branch or the previous branch history", (t) => {
  const { release, plan, run, read } = fixture(t);
  const approved = plan();
  release("apply", { ...approved, GITHUB_RUN_ATTEMPT: "2" }, false);
  release("apply", approved);
  run(["scripts/publish-admin.mjs"]);
  const calls = read("calls");
  assert.match(calls, /--target=preview/);
  assert.ok(calls.includes("ADMIN_BUILD_TAG=" + dev));
  assert.match(
    calls,
    /alias set .* epolia-admin-dev-sabristis-projects.vercel.app/,
  );
  assert.doesNotMatch(calls, /--prod|fictional-token/);
  assert.match(read("summary"), /Active deployment/);
});
const production = { TARGET: "prod", PROD_APPROVED: "true" };
test("the first production release needs approval, a staged build and a verified promotion", (t) => {
  const { release, plan, run, read } = fixture(t, `v${version}`);
  const approved = plan();
  release("apply", approved, false);
  release("apply", { ...approved, ...production });
  assert.doesNotMatch(read("summary"), /simulat/i);
  run(["scripts/publish-admin.mjs"], { TARGET: "prod" }, false);
  run(["scripts/publish-admin.mjs"], {}, false);
  assert.throws(() => read("calls"), { code: "ENOENT" });
  run(["scripts/publish-admin.mjs"], production);
  const calls = read("calls");
  assert.match(calls, /deploy .*--prod --skip-domain/);
  assert.match(calls, /promote epolia-admin-candidate-/);
  assert.doesNotMatch(calls, /alias set|--target=preview|fictional-token/);
  assert.match(read("summary"), /first deployment/);
});

test("production rejects a different project, a changed schema or a mismatched candidate", (t) => {
  const { run, read } = fixture(t, `v${version}`);
  for (const data of [
    { VERCEL_PROJECT_ID: "other" },
    { EXISTING: "1", MIGRATIONS: "1" },
  ]) {
    run(["scripts/publish-admin.mjs"], { ...production, ...data }, false);
  }
  assert.doesNotMatch(read("calls"), /^deploy/m);
  run(["scripts/publish-admin.mjs"], { ...production, BAD_BUILD: "1" }, false);
  assert.doesNotMatch(read("calls"), /^promote/m);
  run(["scripts/publish-admin.mjs"], { ...production, EXISTING: "1" });
  assert.match(read("summary"), /Previous: b{40}/);
});
test("the tested server must declare its requirements and keep them through Apply", (t) => {
  const { release, plan, read } = fixture(t);
  const approved = plan();
  assert.match(read("summary"), /Required API capabilities: verifications/);
  for (const requiredApiCapabilities of [
    undefined,
    [],
    "verifications",
    ["unavailable"],
  ]) {
    const SERVER_PACKAGE = JSON.stringify({ requiredApiCapabilities });
    release("plan", { SERVER_PACKAGE }, false);
  }
  const SERVER_PACKAGE = JSON.stringify({
    requiredApiCapabilities: ["verifications", "verifications.renewals"],
  });
  release("plan", { SERVER_PACKAGE });
  release("apply", { ...approved, SERVER_PACKAGE }, false);
  fixture(t, `v${version}`).release("plan", { SERVER_PACKAGE }, false);
});

test("unsafe targets, unsigned context, public access and changed migrations stop before deployment", (t) => {
  const { release, run, read } = fixture(t);
  release("identify", { GITHUB_REF_PROTECTED: "false" }, false);
  for (const entry of [
    { TARGET: "prod" },
    { VERCEL_PROJECT_ID: "wrong" },
    { GITHUB_EVENT_NAME: "pull_request" },
    { PUBLIC: "1" },
    { MIGRATIONS: "1" },
    { PUBLISH_COMMIT: previous },
  ])
    run(["scripts/publish-admin.mjs"], entry, false);
  assert.doesNotMatch(read("calls"), /^deploy|^alias/m);
});
test("older runs cannot replace a newer release", (t) => {
  const { run } = fixture(t);
  for (const n of [4, 5, 6])
    run(
      [
        "--input-type=module",
        "-e",
        `import {checkLatestDev} from './scripts/admin-history.mjs';checkLatestDev(${n})`,
      ],
      {},
      n === 6,
    );
});

test("a build with different metadata never takes the DEV address", (t) => {
  const { run, read } = fixture(t);
  run(["scripts/publish-admin.mjs"], { BAD_BUILD: "1" }, false);
  assert.match(read("calls"), /^deploy/m);
  assert.doesNotMatch(read("calls"), /^alias/m);
});
