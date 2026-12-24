import { computed, ref, onMounted, onBeforeUnmount, shallowRef, watch } from 'vue'
import { type AdminSessionTypes, expiredSessionMessage } from '@/domains/auth/adminSession'
import { ApiError, requestJson, isRecord } from '@/shared/api/apiClient'
import { summarize, day, reference, type IProjectDto } from '@/domains/project/metrics'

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
  const request = new AbortController()
  const history = computed(() => {
    const data = board.value
    return data ? data.sprints.map((s) => summarize(data, s)) : []
  })
  const active = computed(() => history.value.find((s) => s.sprint.title === choice.value))
  const statuses = computed(() =>
    [...new Set(active.value?.tickets.map((t) => t.status || 'Indisponible'))].sort(),
  )
  const filtered = computed(
    () =>
      active.value?.tickets.filter(
        (t) =>
          (!status.value || status.value === (t.status || 'Indisponible')) &&
          (reference(t) + ' ' + t.title).toLowerCase().includes(query.value.toLowerCase().trim()),
      ) ?? [],
  )
  const maximum = computed(() => Math.max(1, ...history.value.map((s) => s.closed.length)))
  watch(choice, () => {
    status.value = ''
    query.value = ''
  })
  async function refresh() {
    if (loading.value) return
    loading.value = true
    error.value = ''
    try {
      const data = await requestJson(
        '/api/admin/project',
        AbortSignal.any([request.signal, AbortSignal.timeout(15000)]),
        { token: session.token() },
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
      board.value = result
      if (!active.value)
        choice.value =
          result.sprints.find((s) => s.startDate <= day(result.asOf))?.title ??
          result.sprints[0].title
    } catch (cause) {
      if (request.signal.aborted) return
      if (cause instanceof ApiError && [401, 403].includes(cause.status)) {
        board.value = undefined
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
  onMounted(refresh)
  onBeforeUnmount(() => request.abort())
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
    refresh,
  }
}
