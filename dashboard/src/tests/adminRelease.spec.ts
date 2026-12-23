// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'

const script = resolve('../scripts/admin-release.mjs')
const cwd = mkdtempSync(join(tmpdir(), 'admin-release-'))
const env = { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }
const git = (...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.org', ...args], {
    cwd,
    env,
    encoding: 'utf8',
  }).trim()
let commit: string

beforeAll(() => {
  git('init', '-q')
  mkdirSync(join(cwd, 'dashboard'))
  const pkg = { version: '0.1.0' }
  writeFileSync(join(cwd, 'dashboard/package.json'), JSON.stringify(pkg))
  writeFileSync(
    join(cwd, 'dashboard/package-lock.json'),
    JSON.stringify({ ...pkg, packages: { '': pkg } }),
  )
  git('add', 'dashboard')
  git('commit', '-qm', 'Dashboard')
  commit = git('rev-parse', 'HEAD')
  git('update-ref', 'refs/remotes/origin/main', commit)
  for (const name of ['dev-v0.1.0-rc0', 'pp-v0.1.0-rc1', 'v0.1.0', 'v0.2.0', 'v0.1.0-rc1'])
    git('tag', name)
})
afterAll(() => rmSync(cwd, { recursive: true, force: true }))

function run(step: string, tag: string, overrides: Record<string, string> = {}) {
  const ref = 'refs/tags/' + tag
  writeFileSync(
    join(cwd, 'event.json'),
    JSON.stringify({ ref, after: commit, created: true, forced: false, deleted: false }),
  )
  return spawnSync(process.execPath, [script, step], {
    cwd,
    encoding: 'utf8',
    env: {
      ...env,
      GITHUB_EVENT_NAME: 'push',
      GITHUB_EVENT_PATH: 'event.json',
      GITHUB_REF: ref,
      GITHUB_SHA: commit,
      GITHUB_REF_PROTECTED: 'true',
      GITHUB_RUN_ID: '4',
      GITHUB_RUN_ATTEMPT: '1',
      GITHUB_OUTPUT: 'out',
      GITHUB_STEP_SUMMARY: 'report',
      TESTED_COMMIT: commit,
      BUILD_IMAGE: 'sha256:' + '1'.repeat(64),
      ...overrides,
    },
  })
}
function plan(tag: string, options: Record<string, string> = {}) {
  writeFileSync(join(cwd, 'out'), '')
  const result = run('plan', tag, options)
  expect(result.status, result.stderr).toBe(0)
  return readFileSync(join(cwd, 'out'), 'utf8').trim().slice(5)
}
it.each(['dev-v0.1.0-rc0', 'pp-v0.1.0-rc1'])('automates %s', (tag) => {
  expect(run('identify', tag).status).toBe(0)
  expect(run('apply', tag, { APPROVED_PLAN: plan(tag) }).status).toBe(0)
})
it('requires approval for a stable tag and verifies the plan on retry', () => {
  const tag = 'v0.1.0'
  const first = plan(tag)
  expect(run('apply', tag, { APPROVED_PLAN: first }).status).not.toBe(0)
  const approved = { APPROVED_PLAN: first, PROD_APPROVED: 'true' }
  expect(run('apply', tag, approved).status).toBe(0)
  expect(
    run('apply', tag, { ...approved, BUILD_IMAGE: 'sha256:' + '2'.repeat(64) }).status,
  ).not.toBe(0)
  const retry = { GITHUB_RUN_ATTEMPT: '2' }
  expect(run('apply', tag, { ...approved, ...retry }).status).not.toBe(0)
  expect(run('apply', tag, { ...approved, ...retry, APPROVED_PLAN: plan(tag, retry) }).status).toBe(
    0,
  )
})
it('rejects invalid tags, unprotected releases, a moved tag or a different build', () => {
  expect(run('plan', 'v0.2.0').stderr).toContain('version mismatch')
  expect(run('plan', 'v0.1.0-rc1').stderr).toContain('Invalid Admin tag')
  const invalid: Record<string, string>[] = [
    { GITHUB_REF_PROTECTED: 'false' },
    { GITHUB_SHA: 'other' },
    { TESTED_COMMIT: 'other' },
    { BUILD_IMAGE: '' },
  ]
  for (const values of invalid) {
    expect(run('plan', 'v0.1.0', values).status).not.toBe(0)
  }
})
