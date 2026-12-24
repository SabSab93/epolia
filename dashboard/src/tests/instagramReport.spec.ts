import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAdminSession } from '@/domains/auth/adminSession'
import { instagramLink } from '@/domains/marketing/composables/useInstagramCampaign'
import InstagramCampaign from '@/domains/marketing/views/InstagramCampaign.vue'
import MarketingHome from '@/domains/marketing/views/MarketingHome.vue'
import type { IInstagramReportDto } from '@/domains/marketing/models/dtos/instagramReport.dto'

const report: IInstagramReportDto = {
  source: 'instagram',
  medium: 'social',
  campaign: 'lancement_epolia',
  collectedAt: '2026-03-29T22:15:00Z',
  days: Array.from({ length: 30 }, (_, i) => ({
    date: '2026-03-' + String(i + 1).padStart(2, '0'),
    sessions: i,
  })).reverse(),
}
function render(data?: IInstagramReportDto) {
  return mount(MarketingHome, {
    props: { report: data },
    global: { stubs: { RouterLink: RouterLinkStub } },
  })
}

describe('Instagram report', () => {
  beforeEach(() => vi.setSystemTime(new Date('2026-03-29T22:20:00Z')))
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  it('keeps production empty until a measured report is connected', () => {
    const page = render()
    expect(page.get('select').element.value).toBe('7')
    expect(page.get('dd').text()).toBe('Indisponible')
    expect(page.find('ol').exists()).toBe(false)
  })
  it('includes today in Paris across the clock change and updates both totals and bars', async () => {
    const page = render(report)
    expect(page.get('dd').text()).toBe('182')
    expect(page.get('time').text()).toBe('24/03/2026')
    expect(page.findAll('li')).toHaveLength(7)
    expect(page.get('li strong').text()).toBe('23')
    expect(page.get('dl').text()).toContain('30/03/2026 00:15')
    await page.get('select').setValue('30')
    expect(page.get('dd').text()).toBe('435')
    expect(page.findAll('li')).toHaveLength(30)
    expect(page.get('time').text()).toBe('01/03/2026')
  })
  it('validates inclusive custom ranges and distinguishes zero from unavailable', async () => {
    const page = render(report)
    await page.get('select').setValue('custom')
    expect(page.get('dd').text()).toBe('Indisponible')
    expect(page.get('[role=status]').text()).toContain('Indiquez')
    const [start, end] = page.findAll('input')
    await start!.setValue('2026-03-02')
    await end!.setValue('2026-03-01')
    expect(page.get('#date-error').text()).toContain('postérieure')
    await start!.setValue('2026-03-01')
    expect(page.get('dd').text()).toBe('0')
    expect(page.findAll('li')).toHaveLength(1)
    await end!.setValue('2026-03-03')
    expect(page.get('dd').text()).toBe('3')
    expect(page.findAll('li')).toHaveLength(3)
  })
  it.each([
    { campaign: 'other' },
    { medium: 'email' },
    { source: 'direct' },
    { collectedAt: 'invalid' },
    { days: report.days.slice(1) },
    { days: [null, ...report.days.slice(1)] as unknown as IInstagramReportDto['days'] },
    { days: [report.days[1]!, ...report.days.slice(1)] },
    { days: [{ date: '2026-03-30', sessions: -1 }, ...report.days.slice(1)] },
  ])('rejects unrelated or incomplete reports', (patch) => {
    const page = render({ ...report, ...patch })
    expect(page.get('dd').text()).toBe('Indisponible')
    expect(page.find('ol').exists()).toBe(false)
  })
})

describe('Instagram campaign in DEV', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    document.body.replaceChildren()
  })
  it('keeps the approved test URL, opens a separate tab and supports a manual copy', async () => {
    const page = mount(InstagramCampaign, {
      attachTo: document.body,
      global: { stubs: { RouterLink: RouterLinkStub } },
    })
    const url =
      'https://epolia-dev.vercel.app/?utm_source=instagram&utm_medium=social&utm_campaign=lancement_epolia'
    expect(page.get('textarea').element.value).toBe(url)
    expect(page.get('a[target="_blank"]').attributes('href')).toBe(url)
    expect(page.get('a[target="_blank"]').attributes('rel')).toContain('noreferrer')
    const writeText = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(Error('denied'))
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    await page.get('button').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith(url)
    expect(page.get('[role=status]').text()).toContain('copié')
    await page.get('button').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(page.get('textarea').element)
    expect(page.get('textarea').element.selectionEnd).toBe(url.length)
    page.unmount()
  })
  it('requests only the Admin API, refreshes the graph and clears it on a disabled response', async () => {
    vi.setSystemTime(new Date('2026-03-29T22:20:00Z'))
    const fetchReport = vi
      .fn()
      .mockResolvedValueOnce(Response.json(report))
      .mockResolvedValueOnce(Response.json({ code: 'ANALYTICS_DISABLED' }, { status: 503 }))
    vi.stubGlobal('fetch', fetchReport)
    const page = mount(MarketingHome, {
      props: { session: createAdminSession() },
      global: { stubs: { RouterLink: RouterLinkStub } },
    })
    await flushPromises()
    expect(fetchReport.mock.calls[0][0]).toBe(
      '/api/admin/marketing/instagram?start=2026-03-24&end=2026-03-30',
    )
    expect(page.get('dd').text()).toBe('182')
    await page.get('select').setValue('30')
    await flushPromises()
    expect(fetchReport.mock.calls[1][0]).toBe(
      '/api/admin/marketing/instagram?start=2026-03-01&end=2026-03-30',
    )
    expect(page.text()).toContain('n’est pas raccordé')
    expect(page.find('button').exists()).toBe(false)
    expect(page.find('ol').exists()).toBe(false)
    expect(page.get('dd').text()).toBe('Indisponible')
    page.unmount()
  })
})

it('builds a production link exclusively on a configured public home page', () => {
  const link = instagramLink('prod', 'https://front.example.org')
  expect(link).toEqual({
    test: false,
    url: 'https://front.example.org/?utm_source=instagram&utm_medium=social&utm_campaign=lancement_epolia',
  })
  for (const origin of [
    undefined,
    'not-a-url',
    'http://front.example.org',
    'https://front.example.org/other',
    'https://u@front.example.org',
    'https://epolia-dev.vercel.app/',
    'https://epolia-pp.vercel.app',
    'https://epolia-maquette.vercel.app',
    'https://epolia.vercel.app',
  ])
    expect(instagramLink('prod', origin)).toBeUndefined()
  expect(instagramLink('unknown', 'https://front.example.org')).toBeUndefined()
  expect(instagramLink('dev', 'https://front.example.org')?.url).toContain(
    'https://epolia-dev.vercel.app/?',
  )
})
