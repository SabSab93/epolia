import { computed, ref, watch } from 'vue'
import { ApiError, requestJson, isRecord } from '@/shared/api/apiClient'
import { expiredSessionMessage, type AdminSessionTypes } from '@/domains/auth/adminSession'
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

function validDays(days: unknown) {
  return (
    Array.isArray(days) &&
    days.every(
      (item) =>
        isRecord(item) && typeof item.date === 'string' && Number.isSafeInteger(item.sessions),
    )
  )
}

function summarize(report: IInstagramReportDto | undefined, start: string, end: string) {
  if (
    !report ||
    !validDays(report.days) ||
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

export function useInstagramReport(
  getReport: () => IInstagramReportDto | undefined,
  session?: AdminSessionTypes,
) {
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
  const range = computed(() => {
    if (error.value) return null
    if (custom.value) return { start: start.value, end: end.value }
    const first = new Date(Date.parse(today) - (Number(period.value) - 1) * dayMs)
    return { start: first.toISOString().slice(0, 10), end: today }
  })
  const measured = ref<IInstagramReportDto>()
  const loading = ref(false)
  const notice = ref('')
  const retry = ref(0)
  const canRetry = ref(false)
  watch(
    [range, retry],
    async ([dates], _, onCleanup) => {
      measured.value = undefined
      loading.value = false
      notice.value = ''
      canRetry.value = false
      if (!dates || !session) return
      const request = new AbortController()
      onCleanup(() => request.abort())
      loading.value = true
      try {
        const data = await requestJson(
          `/api/admin/marketing/instagram?${new URLSearchParams(dates)}`,
          AbortSignal.any([request.signal, AbortSignal.timeout(15000)]),
          { token: session.token() },
        )
        if (request.signal.aborted) return
        if (!isRecord(data) || !validDays(data.days)) throw Error('Incomplete report')
        measured.value = data as unknown as IInstagramReportDto
      } catch (cause) {
        if (request.signal.aborted) return
        if (cause instanceof ApiError && cause.status === 401)
          session.signOut(expiredSessionMessage)
        else if (cause instanceof ApiError && cause.status === 403)
          notice.value = 'Accès aux mesures refusé.'
        else if (cause instanceof ApiError && cause.code === 'ANALYTICS_DISABLED')
          notice.value =
            'Google Analytics 4 n’est pas raccordé. Le lien DEV permet de tester l’ouverture de l’accueil. Les visites ne sont pas mesurées.'
        else {
          canRetry.value = true
          notice.value =
            'Le relevé est inaccessible ou incomplet. Vérifiez la période ou réessayez.'
        }
      } finally {
        if (!request.signal.aborted) loading.value = false
      }
    },
    { immediate: true },
  )
  const summary = computed(() =>
    range.value
      ? summarize(session ? measured.value : getReport(), range.value.start, range.value.end)
      : null,
  )
  return { period, custom, start, end, error, summary, loading, notice, retry, canRetry }
}
