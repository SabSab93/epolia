import { mount, RouterLinkStub } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
  afterEach(() => vi.useRealTimers())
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
    { days: [report.days[1]!, ...report.days.slice(1)] },
    { days: [{ date: '2026-03-30', sessions: -1 }, ...report.days.slice(1)] },
  ])('rejects unrelated or incomplete reports', (patch) => {
    const page = render({ ...report, ...patch })
    expect(page.get('dd').text()).toBe('Indisponible')
    expect(page.find('ol').exists()).toBe(false)
  })
})
