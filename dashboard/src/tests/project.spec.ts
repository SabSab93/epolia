// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { observation, sprintReport } from '@/domains/project/report'
import App from '@/App.vue'
import { createAdminRouter } from '@/router'
import { mockAdmin, submitLogin } from '@/tests/adminFixture'
import {
  mergeStats,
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

it('separates the closing date, late recovery and PO review from current status', () => {
  const per = (closedAt: string | null, id: string) => ({
    ...ticket,
    id,
    sprint: old.title,
    closedAt,
    status: 'Review',
  })
  const summary = summarize(
    {
      ...data,
      issues: [
        per('2026-11-29T22:59:59Z', 'early'),
        per('2026-11-29T23:00:00Z', 'start'),
        per('2026-12-13T22:59:00Z', 'end'),
        per('2026-12-13T23:00:00Z', 'late'),
        per(null, 'open'),
        { ...per(null, 'cancelled'), excluded: true },
      ],
    },
    old,
  )
  expect(summary.done).toHaveLength(0)
  expect(summary.groups.during.map((t) => t.id)).toEqual(['start', 'end'])
  expect(summary.groups.open).toHaveLength(1)
  expect(summary.groups.after).toHaveLength(1)
  expect(summary.groups.early).toHaveLength(1)
  const report = sprintReport(summary, asOf)
  expect(report).toContain('J+1')
  expect(report).toContain('Relevé partiel')
  expect(observation({ ...summary, end: '2026-12-30' })).toBeUndefined()
  expect(sprintReport(summarize(data, sprint), asOf)).toContain('Point provisoire')
  expect(sprintReport(summarize(data, sprint), asOf)).not.toContain('rattrapés après')
})

it('counts merges by Paris day without reporting them as deployments', () => {
  const event = { createdAt: '2026-12-20T20:00:00Z', mergedAt: '2026-12-20T23:00:00Z' }
  const board = {
    ...data,
    merges: {
      Admin: [
        event,
        { ...event, mergedAt: '2026-12-21T01:00:00Z' },
        { ...event, mergedAt: '2027-01-01T22:00:00Z' },
      ],
      Back: [],
    },
  }
  expect(mergeStats(board, sprint, 'Admin')).toEqual({ count: 2, hours: 4 })
  expect(mergeStats(board, sprint, 'Back')).toEqual({ count: 0, hours: null })
  expect(mergeStats(board, sprint, 'Front')).toEqual({ count: null, hours: null })
  const production = {
    Admin: [
      {
        id: 'one',
        service: 'Admin' as const,
        simulated: true,
        environment: 'prod',
        deployedAt: asOf,
      },
    ],
  }
  expect(dora({ ...sprint, production }, 'Admin', asOf)).toMatchObject({
    count: null,
    frequency: null,
  })
  expect(
    dora(
      { ...sprint, production: { Front: [] }, recordedAt: '2026-12-22T13:00:00Z' },
      'Front',
      asOf,
    ),
  ).toMatchObject({ days: 2, count: 0, frequency: 0 })
})
it('keeps the sprint when switching pages and clears only the date filter', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const issue = { ...ticket, sprint: old.title, closedAt: '2026-12-15T10:00:00Z' }
  mockAdmin(
    () => Response.json({ ...data, issues: [ticket, issue], merges: { Front: [] } }),
    ['PROJECT'],
  )
  const router = createAdminRouter(createMemoryHistory())
  await router.push('/gestion-de-projet/sprints')
  await router.isReady()
  page = mount(App, { attachTo: document.body, global: { plugins: [router] } })
  await submitLogin(page)
  const main = page.get('main')
  await main.get('select').setValue(old.title)
  await flushPromises()
  expect(router.currentRoute.value.query.sprint).toBe(old.title)
  await main.get('input').setValue('Ticket')
  await main.findAll('select')[1]!.setValue('Done')
  const action = async (label: string) => {
    await main
      .findAll('button')
      .find((b) => b.text().includes(label))!
      .trigger('click')
    await flushPromises()
  }
  await action('Rattrapés après')
  expect(document.activeElement).toBe(main.get('#sprint-tickets').element)
  expect(main.get('#sprint-tickets').text()).toContain('Rattrapés après')
  expect(main.get('li a').text()).toContain('J+2')
  await action('Afficher toutes les dates')
  expect(main.get<HTMLInputElement>('input').element.value).toBe('Ticket')
  expect(main.findAll<HTMLSelectElement>('select')[1].element.value).toBe('Done')
  expect(main.get('textarea').element.value).toContain('Sprint 5')
  await main.get('a[href*="/livraisons"]').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query.sprint).toBe(old.title)
  expect(main.text()).toContain('Activité GitHub')
  expect(main.text()).toContain('Aucun journal de production')
})

it('opens verified Admin deliveries, links to the runs and respects the selected service on refresh', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const release: IDeploymentDto = {
    id: '101',
    tag: 'v1.0.0',
    service: 'Admin',
    environment: 'prod',
    simulated: false,
    deployedAt: '2026-12-22T11:00:00Z',
    commits: ['2026-12-22T10:00:00Z'],
  }
  const current = {
    ...sprint,
    recordedAt: '2026-12-21T08:00:00Z',
    production: {
      Admin: [
        release,
        { ...release, id: '102', tag: 'v1.0.1' },
        { ...release, id: '103', tag: 'v1.0.2', simulated: true },
      ],
      Front: [],
    },
  }
  expect(dora(current, 'Admin', asOf)).toMatchObject({
    days: 4,
    count: 2,
    lead: 1,
    frequency: 3.5,
    failure: null,
    recovery: null,
    rework: null,
  })
  expect(dora(current, 'Front', asOf).days).toBe(1)
  let offline = false
  mockAdmin(
    () =>
      Response.json({
        ...data,
        source: 'github',
        adminHistoryUnavailable: offline,
        sprints: [offline ? sprint : current, old],
        merges: { Admin: [], Front: [] },
      }),
    ['PROJECT'],
  )
  const router = createAdminRouter(createMemoryHistory())
  await router.push('/gestion-de-projet/livraisons')
  await router.isReady()
  page = mount(App, { attachTo: document.body, global: { plugins: [router] } })
  await submitLogin(page)
  const main = page.get('main')
  expect(main.text()).toContain('Synchronisé avec GitHub')
  expect(main.text()).toContain('DORA · Production Admin')
  expect(main.text()).toContain('2 mises en production')
  expect(main.text()).toContain('Indisponible')
  const links = main.findAll('a[href*="/actions/runs/"]')
  expect(links.map((link) => link.attributes('href'))).toEqual([
    'https://github.com/SabSab93/epolia/actions/runs/102',
    'https://github.com/SabSab93/epolia/actions/runs/101',
  ])
  expect(links[0].text()).toContain('v1.0.1')
  const refresh = async () => {
    await main
      .findAll('button')
      .find((button) => button.text() === 'Actualiser')!
      .trigger('click')
    await flushPromises()
  }
  offline = true
  await refresh()
  expect(main.text()).toContain('DORA · Production Admin')
  expect(main.text()).toContain('Lecture des déploiements GitHub Actions impossible')
  await main.findAll('select')[1].setValue('Front')
  offline = false
  await refresh()
  expect(main.text()).toContain('DORA · Production Front')
  expect(main.find('a[href*="/actions/runs/"]').exists()).toBe(false)
})
