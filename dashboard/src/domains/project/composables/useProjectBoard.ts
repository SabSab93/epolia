import { computed, ref, onMounted, onBeforeUnmount, shallowRef, watch } from 'vue'
import { type AdminSessionTypes, expiredSessionMessage } from '@/domains/auth/adminSession'
import { ApiError, requestJson, isRecord } from '@/shared/api/apiClient'
import { summarize, day, reference, type IProjectDto } from '@/domains/project/metrics'

const refreshIntervalMs = 5 * 60 * 1000
const date = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Europe/Paris',
})
const stamp = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Europe/Paris',
})
export function formatDay(value: string) {
  return date.format(new Date(value))
}
export function formatStamp(value: string) {
  return stamp.format(new Date(value))
}

export function useProjectBoard(session: AdminSessionTypes) {
  const board = shallowRef<IProjectDto>()
  const choice = ref('')
  const query = ref('')
  const status = ref('')
  const loading = ref(false)
  const error = ref('')
  const sprintNotice = ref('')
  const request = new AbortController()
  let interval: number | undefined
  const history = computed(() => {
    const data = board.value
    return data ? data.sprints.map((s) => summarize(data, s)) : []
  })
  const active = computed(() => history.value.find((s) => s.sprint.title === choice.value))
  const statuses = computed(() => {
    const values = new Set(active.value?.tickets.map((t) => t.status || 'Indisponible'))
    // A selected status can temporarily have no matches after a refresh.
    if (status.value) values.add(status.value)
    return [...values].sort()
  })
  const filtered = computed(
    () =>
      active.value?.tickets.filter(
        (t) =>
          (!status.value || status.value === (t.status || 'Indisponible')) &&
          (reference(t) + ' ' + t.title).toLowerCase().includes(query.value.toLowerCase().trim()),
      ) ?? [],
  )
  const maximum = computed(() => Math.max(1, ...history.value.map((s) => s.closed.length)))
  watch(
    choice,
    () => {
      status.value = ''
      query.value = ''
      sprintNotice.value = ''
    },
    { flush: 'sync' },
  )
  async function refresh() {
    if (loading.value || request.signal.aborted) return
    const token = session.token()
    if (!token || !session.allows('PROJECT')) {
      board.value = undefined
      stopSync()
      return
    }
    loading.value = true
    try {
      const data = await requestJson(
        '/api/admin/project',
        AbortSignal.any([request.signal, AbortSignal.timeout(15000)]),
        { token },
      )
      if (request.signal.aborted) return
      if (
        !isRecord(data) ||
        !Array.isArray(data.sprints) ||
        !data.sprints.length ||
        !Array.isArray(data.issues) ||
        typeof data.asOf !== 'string'
      )
        throw Error('Missing board')
      const result = data as unknown as IProjectDto
      if (result.stale && board.value && Date.parse(board.value.asOf) > Date.parse(result.asOf))
        throw Error('Older snapshot')
      error.value = ''
      if (!board.value) scheduleSync()
      board.value = result
      sprintNotice.value = ''
      if (!active.value) {
        const previous = choice.value
        choice.value =
          result.sprints.find((s) => s.startDate <= day(result.asOf))?.title ??
          result.sprints[0].title
        if (previous)
          sprintNotice.value = `Le relevé ne contient plus « ${previous} ». Affichage de « ${choice.value} » avec les filtres réinitialisés.`
      }
    } catch (cause) {
      if (request.signal.aborted) return
      if (cause instanceof ApiError && [401, 403].includes(cause.status)) {
        board.value = undefined
        stopSync()
        if (cause.status === 401) session.signOut(expiredSessionMessage)
        error.value = 'Accès au projet refusé.'
      } else
        error.value = board.value
          ? 'Actualisation impossible. Le relevé précédent reste affiché.'
          : 'Lecture du tableau GitHub impossible.'
    } finally {
      loading.value = false
    }
  }

  function stopSync() {
    window.clearInterval(interval)
    document.removeEventListener('visibilitychange', syncVisibleBoard)
  }
  function scheduleSync() {
    window.clearInterval(interval)
    document.addEventListener('visibilitychange', syncVisibleBoard)
    if (!document.hidden) interval = window.setInterval(refresh, refreshIntervalMs)
  }
  function syncVisibleBoard() {
    scheduleSync()
    if (!document.hidden) void refresh()
  }
  onMounted(syncVisibleBoard)
  onBeforeUnmount(() => {
    stopSync()
    request.abort()
  })
  return {
    board,
    history,
    choice,
    status,
    statuses,
    query,
    filtered,
    maximum,
    active,
    loading,
    error,
    sprintNotice,
    refresh,
  }
}
