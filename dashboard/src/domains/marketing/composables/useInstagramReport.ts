import { computed, ref } from 'vue'
import type { IInstagramReportDto } from '@/domains/marketing/models/dtos/instagramReport.dto'

export const campaign = 'lancement_epolia'
const dayMs = 86400000
const parisDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' })
const dayLabel = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC' })
const timestamp = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  dateStyle: 'short',
  timeStyle: 'short',
})

function isDate(value: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  )
}

function summarize(report: IInstagramReportDto | undefined, start: string, end: string) {
  if (
    !report ||
    report.campaign !== campaign ||
    report.source !== 'instagram' ||
    report.medium !== 'social' ||
    !Number.isFinite(Date.parse(report.collectedAt))
  )
    return null

  const expected = (Date.parse(end) - Date.parse(start)) / dayMs + 1
  const days = report.days
    .filter((day) => day.date >= start && day.date <= end)
    .sort((a, b) => a.date.localeCompare(b.date))
  // An absent day is not evidence that the campaign received zero visits.
  if (
    days.length !== expected ||
    days.some(
      (day, i) =>
        !isDate(day.date) ||
        day.date === days[i - 1]?.date ||
        !Number.isSafeInteger(day.sessions) ||
        day.sessions < 0,
    )
  )
    return null

  const total = days.reduce((sum, day) => sum + day.sessions, 0)
  const peak = days.reduce((max, day) => Math.max(max, day.sessions), 1)
  return {
    total: total.toLocaleString('fr-FR'),
    collectedAt: timestamp.format(Date.parse(report.collectedAt)),
    bars: days.map((day) => ({
      date: day.date,
      label: dayLabel.format(Date.parse(day.date)),
      value: day.sessions.toLocaleString('fr-FR'),
      width: (100 * day.sessions) / peak + '%',
    })),
  }
}

export function useInstagramReport(getReport: () => IInstagramReportDto | undefined) {
  const period = ref('7')
  const today = parisDate.format(new Date())
  const start = ref('')
  const end = ref('')
  const custom = computed(() => period.value === 'custom')
  const error = computed(() => {
    if (!custom.value) return ''
    if (!isDate(start.value) || !isDate(end.value)) return 'Indiquez les dates de début et de fin.'
    if (start.value > end.value)
      return 'La date de fin doit être égale ou postérieure à la date de début.'
    return ''
  })
  const summary = computed(() => {
    if (error.value) return null
    if (custom.value) return summarize(getReport(), start.value, end.value)
    const first = new Date(Date.parse(today) - (Number(period.value) - 1) * dayMs)
    return summarize(getReport(), first.toISOString().slice(0, 10), today)
  })
  return { period, custom, start, end, error, summary }
}
