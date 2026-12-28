// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'

const script = resolve('../scripts/admin-release.mjs')
const cwd = mkdtempSync(join(tmpdir(), 'admin-release-'))
const apiFixture = join(cwd, 'server/tests/fixtures/business-api.json')
const env = { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }
const git = (...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.org', ...args], {
    cwd,
    env,
    encoding: 'utf8',
  }).trim()
let commit: string
let previous: string
let changed: string
let schemaChanged: string

beforeAll(() => {
  git('init', '-q')
  mkdirSync(join(cwd, 'dashboard'))
  mkdirSync(join(cwd, 'server/prisma/migrations'), { recursive: true })
  writeFileSync(
    join(cwd, 'server/prisma/migrations/migration_lock.toml'),
    'provider = "postgresql"',
  )
  mkdirSync(join(cwd, 'server/tests/fixtures'), { recursive: true })
  copyFileSync(resolve('../server/package.json'), join(cwd, 'server/package.json'))
  // Simulate read-only GitHub Actions history inside the temporary repository.
  writeFileSync(
    join(cwd, 'gh'),
    `#!/usr/bin/env node
const url = process.argv[3]
const dev={id:9,run_attempt:1,event:'push',path:'.github/workflows/admin-release.yml',conclusion:'success',head_branch:'dev-v1.0.2-rc0',head_sha:process.env.DEV_COMMIT || process.env.GITHUB_SHA,updated_at:'2026-01-03'}
const rollback={id:10,event:'workflow_dispatch',path:'.github/workflows/rollback.yml',head_branch:'main',conclusion:'success',run_attempt:1,display_title:"Rollback / dev / restore",updated_at:'2026-01-02'}
const old={...dev,id:8,head_sha:process.env.PREVIOUS,head_branch:'dev-v0.0.1-rc0',updated_at:'2026-01-01'}
function runs(list){console.log(JSON.stringify({workflow_runs:list,total_count:list.length}))}
if(url.includes('admin-release.yml'))runs([old,{...dev,conclusion:'failure',run_attempt:2}])
else if(url.endsWith('/runs/9/attempts/1'))console.log(JSON.stringify(dev))
else if(url.includes('rollback.yml'))runs(process.env.RESTORED ? [rollback] : [])
else if(url.endsWith('/runs/10/attempts/1/jobs'))console.log(JSON.stringify({jobs:[{name:'rollback / Execute Apply',conclusion:'success',steps:[{name:'Restored dev-v0.0.1-rc0 / sha256:'+'1'.repeat(64)+' / '+process.env.RESTORED,conclusion:'success'}]}]}))
else process.exit(1)
`,
    { mode: 0o700 },
  )
  const pkg = { version: '1.0.2' }
  writeFileSync(join(cwd, 'dashboard/package.json'), JSON.stringify(pkg))
  writeFileSync(
    join(cwd, 'dashboard/package-lock.json'),
    JSON.stringify({ ...pkg, packages: { '': pkg } }),
  )
  git('add', 'dashboard', 'server')
  git('commit', '-qm', 'Previous Admin')
  previous = git('rev-parse', 'HEAD')
  git('commit', '--allow-empty', '-qm', 'Dashboard')
  commit = git('rev-parse', 'HEAD')
  git('update-ref', 'refs/remotes/origin/main', previous)
  for (const name of ['dev-v1.0.2-rc0', 'pp-v1.0.2-rc0', 'v1.0.2', 'v0.2.0', 'v1.0.2-rc1'])
    git('tag', name)
  writeFileSync(join(cwd, 'server/prisma/migrations/new.sql'), '-- new migration')
  git('add', 'server')
  git('commit', '-qm', 'New Admin migration')
  changed = git('rev-parse', 'HEAD')
  git('checkout', '-q', '--detach', previous)
  writeFileSync(join(cwd, 'server/prisma/schema.prisma'), '// changed')
  git('add', 'server')
  git('commit', '-qm', 'Schema only')
  schemaChanged = git('rev-parse', 'HEAD')
  git('checkout', '-q', '--detach', previous)
})
beforeEach(() => {
  copyFileSync(resolve('../server/tests/fixtures/business-api.json'), apiFixture)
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
      PATH: cwd + ':' + env.PATH,
      ADMIN_PROD_DOMAIN: 'epolia-admin.vercel.app',
      SERVER_IMAGE: 'sha256:' + '3'.repeat(64),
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
function expectTarget(tag: string, target: string) {
  writeFileSync(join(cwd, 'out'), '')
  const result = run('identify', tag)
  expect(result.status, result.stderr).toBe(0)
  expect(readFileSync(join(cwd, 'out'), 'utf8')).toContain('target=' + target + '\n')
}

it.each(['main', 'release/v1.0.2', 'feature/example'])(
  'runs DEV automatically from %s even if the branch moves',
  (branch) => {
    const ref = 'refs/remotes/origin/' + branch
    const tag = 'dev-v1.0.2-rc0'
    git('update-ref', ref, commit)
    try {
      expectTarget(tag, 'dev')
      const approved = plan(tag)
      git('update-ref', ref, changed)
      expect(run('apply', tag, { APPROVED_PLAN: approved }).status).toBe(0)
    } finally {
      git('update-ref', ref, previous)
    }
  },
)
it('accepts a protected stable tag from a feature branch but rejects a moved tag', () => {
  git('update-ref', 'refs/remotes/origin/feature/example', commit)
  const tag = 'v1.0.2'
  const approved = plan(tag)
  git('update-ref', 'refs/tags/' + tag, changed)
  try {
    expect(run('apply', tag, { APPROVED_PLAN: approved, PROD_APPROVED: 'true' }).stderr).toContain(
      'Tag changed',
    )
  } finally {
    git('update-ref', 'refs/tags/' + tag, commit)
  }
})
it('requires approval for a stable tag and verifies the plan on retry', () => {
  const tag = 'v1.0.2'
  expectTarget(tag, 'prod')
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
  expect(run('plan', 'v1.0.2-rc1').stderr).toContain('Invalid Admin tag')
  const invalid: Record<string, string>[] = [
    { GITHUB_REF_PROTECTED: 'false' },
    { GITHUB_SHA: 'other' },
    { TESTED_COMMIT: 'other' },
    { BUILD_IMAGE: '' },
  ]
  for (const values of invalid) {
    expect(run('plan', 'v1.0.2', values).status).not.toBe(0)
  }
})

it('refuses PP tags and rollback requests', () => {
  for (const step of ['identify', 'plan', 'apply']) {
    expect(run(step, 'pp-v1.0.2-rc0').stderr).toContain('Invalid Admin tag')
  }
  const result = spawnSync(process.execPath, [resolve('../scripts/check-admin-rollback.mjs')], {
    cwd,
    encoding: 'utf8',
    env: { ...env, TARGET: 'pp' },
  })
  expect(result.stderr).toContain('Invalid Admin rollback target')
})

function changeApi(changes: Record<string, unknown>) {
  const api = JSON.parse(readFileSync(apiFixture, 'utf8'))
  Object.assign(api.dev, changes)
  writeFileSync(apiFixture, JSON.stringify(api))
}

it('invalidates a DEV plan after an API change', () => {
  const tag = 'dev-v1.0.2-rc0'
  const approved = { APPROVED_PLAN: plan(tag) }
  changeApi({ digest: 'sha256:' + '5'.repeat(64) })
  expect(run('apply', tag, approved).stderr).toContain('Plan changed')
})

it('identifies both images in a single DEV receipt and refuses an unverified server', () => {
  const tag = 'dev-v1.0.2-rc0'
  const approved = { APPROVED_PLAN: plan(tag) }
  expect(
    run('apply', tag, { ...approved, SERVER_IMAGE: 'sha256:' + '4'.repeat(64) }).stderr,
  ).toContain('Plan changed')
  expect(run('plan', tag, { SERVER_IMAGE: '' }).status).not.toBe(0)
  expect(run('apply', tag, approved).status).toBe(0)
  const output = readFileSync(join(cwd, 'out'), 'utf8')
  expect(output).toContain('server=sha256:' + '3'.repeat(64))
  expect(output).toMatch(/receipt=sha256:[a-f0-9]{64}/)
  expect(output).not.toContain('receipt=sha256:' + '1'.repeat(64))
})

it('checks both Admin releases before a server rollback and refuses any migration difference', () => {
  function check(current: string, restored?: string) {
    return spawnSync(process.execPath, [resolve('../scripts/check-admin-rollback.mjs')], {
      cwd,
      encoding: 'utf8',
      env: {
        ...env,
        PATH: cwd + ':' + env.PATH,
        PREVIOUS: previous,
        DEV_COMMIT: current,
        RESTORED: restored,
        TARGET: 'dev',
        GITHUB_STEP_SUMMARY: 'rollback-report',
      },
    })
  }
  expect(check(commit).status).toBe(0)
  expect(readFileSync(join(cwd, 'rollback-report'), 'utf8')).toContain(commit + ' → ' + previous)
  expect(check(changed).stderr).toContain('Admin migrations differ')
  expect(check(schemaChanged).status).not.toBe(0)
  expect(check(commit, changed).stderr).toContain('Admin migrations differ')
  expect(check(commit, previous).status).toBe(0)
})

it.each([
  { capabilities: ['account'] },
  { health: 'unavailable' },
  { digest: 'unverified' },
  { commit: '' },
])('rejects an incompatible DEV API %j', (changes) => {
  changeApi(changes)
  expect(run('plan', 'dev-v1.0.2-rc0').stderr).toContain('Incompatible simulated API')
})

it('requires a current production workflow and matching migrations before approval', () => {
  const tag = 'v1.0.2'
  expect(run('plan', tag, { ADMIN_PROD_DOMAIN: '' }).status).not.toBe(0)
  writeFileSync(apiFixture, 'not an API')
  expect(run('plan', tag).status).toBe(0)
  git('checkout', '-q', '--detach', changed)
  try {
    expect(run('plan', tag).status).not.toBe(0)
  } finally {
    git('checkout', '-q', '--detach', previous)
  }
})
