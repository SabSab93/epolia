// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { createAdminRouter } from '@/router'
import { mockAdmin, submitLogin } from '@/tests/adminFixture'
import {
  summarize,
  dora,
  type IDeploymentDto,
  type ITicketDto,
  type IProjectDto,
} from '@/domains/project/metrics'

const asOf = '2026-12-24T11:00:00Z'
const sprint = { title: 'Sprint 6', startDate: '2026-12-21', duration: 14 }
const old = { title: 'Sprint 5', startDate: '2026-11-30', duration: 14 }
const ticket: ITicketDto = {
  id: 'a',
  sprint: sprint.title,
  title: 'Ticket',
  url: 'https://github.com/SabSab93/epolia/issues/1',
  createdAt: '2026-11-10T00:00:00Z',
  closedAt: asOf,
  parent: false,
  status: 'Done',
}
const data: IProjectDto = {
  asOf,
  sprints: [sprint, old],
  issues: [ticket],
  source: 'snapshot',
  stale: false,
}
let page: VueWrapper
afterEach(() => {
  page?.unmount()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('preserves original commitment, excludes parents and counts carry-over by Paris day', () => {
  const pending = { ...ticket, id: 'b', status: 'Review', acceptedAt: null, closedAt: null }
  const issues = [
    { ...ticket, points: 3, acceptedAt: asOf },
    pending,
    { ...ticket, id: 'late', sprint: old.title, acceptedAt: '2026-12-20T23:10:00Z', points: 5 },
    { ...ticket, id: 'p', parent: true },
    { ...ticket, id: 's', status: 'Sprint' },
    {
      ...ticket,
      id: 'extra',
      createdAt: '2026-12-22T11:00:00Z',
      acceptedAt: '2026-12-24T12:00:00Z',
      closedAt: '2026-12-24T12:00:00Z',
    },
  ]
  const v = summarize({ ...data, issues }, { ...sprint, commitment: ['a', 'b'] })
  expect(v).toMatchObject({ velocity: 8, commitment: 50, throughput: 2 })
  expect(v.scope).toHaveLength(3)
  expect(v.added.map((t) => t.id)).toEqual(['extra'])
  expect(v.late[0].sprint).toBe(old.title)
  expect(v.closed).toHaveLength(2)
  expect(
    summarize({ ...data, issues, asOf: '2026-12-05' }, { ...sprint, commitment: ['a'] }),
  ).toMatchObject({ velocity: null, commitment: null, throughput: null })
  expect(summarize(data, sprint)).toMatchObject({
    velocity: null,
    commitment: null,
    throughput: null,
  })
})
it('computes observed production DORA by service and excludes repeats, simulations and future events', () => {
  const event: IDeploymentDto = {
    id: 'a',
    service: 'Admin',
    environment: 'prod',
    simulated: false,
    deployedAt: '2026-12-22T12:00:00Z',
    commits: ['2026-12-22T10:00:00Z'],
    failed: true,
    restoredAt: '2026-12-22T13:30:00Z',
    rework: false,
  }
  const next = { ...event, id: 'b', failed: false, rework: true, commits: ['2026-12-22T08:00:00Z'] }
  const events: IDeploymentDto[] = [
    event,
    next,
    event,
    { ...event, id: 'preview', environment: 'pp' },
    { ...event, id: 'dev', environment: 'dev' },
    { ...event, id: 'test', simulated: true },
    { ...event, id: 'future', deployedAt: '2026-12-24T11:01:00Z' },
    { ...event, service: 'Front', id: 'f' },
  ]
  const board = { ...sprint, production: { Admin: events, Back: [] } }
  expect(dora(board, 'Admin', asOf)).toEqual({
    count: 2,
    days: 4,
    frequency: 3.5,
    lead: 3,
    recovery: 1.5,
    failure: 50,
    rework: 50,
  })
  expect(dora(board, 'Front', asOf).frequency).toBeNull()
  expect(dora(board, 'Back', asOf)).toMatchObject({
    count: 0,
    frequency: 0,
    failure: null,
    rework: null,
    recovery: null,
  })
  expect(dora(board, 'Admin', '2026-12-20').frequency).toBeNull()
  expect(
    dora(
      {
        ...sprint,
        production: {
          Admin: [{ ...event, restoredAt: undefined, commits: undefined, rework: undefined }],
        },
      },
      'Admin',
      asOf,
    ),
  ).toMatchObject({ lead: null, recovery: null, rework: null })
})
it('distinguishes empty sprints, missing status, read failure and revoked permission', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  let status = 200
  mockAdmin(
    (url) =>
      url === '/api/admin/project'
        ? Response.json({ ...data, issues: [{ ...ticket, status: null }] }, { status })
        : undefined,
    ['PROJECT'],
  )
  const router = createAdminRouter(createMemoryHistory())
  await router.push('/gestion-de-projet/sprints')
  await router.isReady()
  page = mount(App, { global: { plugins: [router] } })
  await submitLogin(page)
  const main = page.get('main')
  expect(main.get('li a').text()).toContain('Indisponible')
  expect(main.get('li a').attributes('href')).toBe(ticket.url)
  await main.get('select').setValue(old.title)
  expect(main.text()).toContain('Aucun ticket dans ce sprint')
  status = 503
  await main.get('button').trigger('click')
  await flushPromises()
  expect(main.text()).toContain('relevé précédent')
  expect(main.get('time').attributes('datetime')).toBe(asOf)
  status = 403
  await main.get('button').trigger('click')
  await flushPromises()
  expect(main.text()).toContain('refusé')
  expect(main.find('time').exists()).toBe(false)
})

it('recalculates the selected sprint, preserves a newer reading on outage and recovers', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const current = { ...ticket, sprint: old.title, status: 'Review', closedAt: null }
  let result: IProjectDto = { ...data, source: 'github', issues: [current] }
  mockAdmin(
    (url) => (url === '/api/admin/project' ? Response.json(result) : undefined),
    ['PROJECT'],
  )
  const router = createAdminRouter(createMemoryHistory())
  await router.push('/gestion-de-projet/sprints')
  await router.isReady()
  page = mount(App, { global: { plugins: [router] } })
  await submitLogin(page)
  const main = page.get('main')
  await main.get('select').setValue(old.title)
  const refresh = async () => {
    await main.get('button').trigger('click')
    await flushPromises()
  }
  expect(main.get('li a').text()).toContain('Review')
  expect(main.text()).toContain('0 / 1')
  result = {
    ...data,
    source: 'snapshot',
    asOf: '2026-12-24T11:30:00+02:00',
    stale: true,
    issues: [],
  }
  await refresh()
  expect(main.get('[role="alert"]').text()).toContain('relevé précédent')
  expect(main.get('time').attributes('datetime')).toBe(asOf)
  expect(main.get('li a').text()).toContain('Review')
  result = {
    ...data,
    asOf: '2026-12-24T11:01:00Z',
    source: 'github',
    issues: [{ ...current, status: 'Done', closedAt: asOf }],
  }
  await refresh()
  expect(main.find('[role="alert"]').exists()).toBe(false)
  expect(main.get('time').attributes('datetime')).toBe(result.asOf)
  expect(main.get('select').element.value).toBe(old.title)
  expect(main.get('li a').text()).toContain('Done')
  expect(main.text()).toContain('1 / 1')
  await main.get('input').setValue('Ticket')
  result = { ...data, asOf: '2026-12-24T11:02:00Z', sprints: [sprint], stale: true }
  await refresh()
  expect(main.get('select').element.value).toBe(sprint.title)
  expect(main.get<HTMLInputElement>('input').element.value).toBe('')
  expect(main.get('[role="status"]').text()).toContain('Sprint 5')
  expect(main.get('[role="status"]').text()).toContain('Sprint 6')
  expect(main.get('[role="status"]').text()).toContain('filtres réinitialisés')
})

it.each(['/gestion-de-projet/sprints', '/gestion-de-projet/livraisons'])(
  'updates %s every five visible minutes and on return with no duplicate timers',
  async (path) => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    let calls = 0
    let responseStatus = 200
    mockAdmin(
      (url) => {
        if (url !== '/api/admin/project') return
        calls++
        return Response.json(
          {
            ...data,
            source: 'github',
            issues: [{ ...ticket, status: calls === 1 ? 'Review' : 'Done' }],
          },
          { status: responseStatus },
        )
      },
      ['PROJECT'],
    )
    const router = createAdminRouter(createMemoryHistory())
    await router.push(path)
    await router.isReady()
    page = mount(App, { global: { plugins: [router] } })
    await submitLogin(page)
    expect(calls).toBe(1)
    expect(page.text()).toContain('5 minutes')
    const sprints = path.endsWith('sprints')
    if (sprints) {
      await page.get<HTMLInputElement>('main input').setValue('Ticket')
      await page.findAll<HTMLSelectElement>('main select')[1].setValue('Review')
    }
    await vi.advanceTimersByTimeAsync(299999)
    expect(calls).toBe(1)
    await vi.advanceTimersByTimeAsync(1)
    await flushPromises()
    expect(calls).toBe(2)
    if (sprints) {
      expect(page.get<HTMLInputElement>('main input').element.value).toBe('Ticket')
      expect(page.findAll<HTMLSelectElement>('main select')[1].element.value).toBe('Review')
      expect(page.text()).toContain('Aucun résultat')
      await page.findAll<HTMLSelectElement>('main select')[1].setValue('')
      expect(page.get('main li a').text()).toContain('Done')
    }
    hidden.mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(900000)
    expect(calls).toBe(2)
    hidden.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(calls).toBe(3)
    await vi.advanceTimersByTimeAsync(300000)
    expect(calls).toBe(4)
    responseStatus = 403
    await vi.advanceTimersByTimeAsync(300000)
    await flushPromises()
    expect(calls).toBe(5)
    expect(page.find('time').exists()).toBe(false)
    expect(page.text()).toContain('refusé')
    await vi.advanceTimersByTimeAsync(600000)
    expect(calls).toBe(5)
    responseStatus = 200
    await page.get('main button').trigger('click')
    await flushPromises()
    expect(calls).toBe(6)
    expect(page.find('time').exists()).toBe(true)
    await vi.advanceTimersByTimeAsync(300000)
    await flushPromises()
    expect(calls).toBe(7)
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(calls).toBe(8)
  },
)

it('stops polling and aborts the request when leaving the project', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  let signal: AbortSignal | undefined
  let calls = 0
  mockAdmin(
    (url, options) => {
      if (url !== '/api/admin/project') return
      calls++
      signal = options.signal ?? undefined
      return Response.json({ ...data, source: 'github' })
    },
    ['PROJECT'],
  )
  const router = createAdminRouter(createMemoryHistory())
  await router.push('/gestion-de-projet')
  await router.isReady()
  page = mount(App, { global: { plugins: [router] } })
  await submitLogin(page)
  expect(calls).toBe(1)
  await router.push('/')
  await flushPromises()
  expect(signal?.aborted).toBe(true)
  document.dispatchEvent(new Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(300000)
  expect(calls).toBe(1)
})
