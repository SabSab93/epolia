import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue'
import { expiredSessionMessage, type AdminSessionTypes } from '@/domains/auth/adminSession'
import { ApiError } from '@/shared/api/apiClient'
import {
  listSuggestions,
  loadModerationCatalog,
  submitSuggestionDecision,
  suggestionsPageSize,
} from '@/domains/moderation/api/moderationApi'
import type {
  IModerationCatalogServiceDto,
  ISuggestionDto,
  SuggestionDecisionTypes,
  SuggestionEmailStatusTypes,
} from '@/domains/moderation/models/suggestion.dto'

type QueueTypes = 'review' | 'email'
export const rejectionReasonLimit = 1000

const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
const emailResults: Record<SuggestionEmailStatusTypes, string> = {
  SENT: 'E-mail accepté par le service de messagerie.',
  PENDING: 'E-mail en attente. L’envoi peut être relancé.',
  AWAITING_VERIFIED_EMAIL: 'En attente de la vérification de l’adresse de l’étudiant.',
}

function nameKey(name: string) {
  // Match the normalization used by the business API.
  return name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
}

export function useSuggestionModeration(session: AdminSessionTypes) {
  const queueHeading = useTemplateRef<HTMLElement>('queue-heading')
  let requests = new AbortController()

  const queue = ref<QueueTypes>('review')
  const suggestions = shallowRef<ISuggestionDto[]>([])
  const catalog = shallowRef<IModerationCatalogServiceDto[]>([])
  const cursor = ref<string>()
  const loading = ref(false)
  const loadingCatalog = ref(false)
  const catalogError = ref('')
  const queueError = ref('')
  const savingId = ref<string>()
  const decisionError = ref<{ id: string; message: string }>()
  const notice = ref('')
  const emailStatuses = ref<Record<string, string>>({})
  const editor = ref<{ id: string; status: SuggestionDecisionTypes['status'] }>()
  const reason = ref('')
  const serviceId = ref('')
  const matchingServices = computed(() => {
    const suggestion = suggestions.value.find(({ id }) => id === editor.value?.id)
    if (!suggestion || editor.value?.status !== 'APPROVED') return []
    const proposedName = nameKey(suggestion.name)
    return catalog.value.filter(
      (item) => item.domainId === suggestion.domainId && nameKey(item.label) === proposedName,
    )
  })
  const canConfirm = computed(() => {
    if (!editor.value || loading.value || savingId.value) return false
    if (editor.value.status === 'APPROVED') {
      return (
        !loadingCatalog.value && matchingServices.value.some(({ id }) => id === serviceId.value)
      )
    }
    return !!reason.value.trim() && reason.value.length <= rejectionReasonLimit
  })

  function resetEditor() {
    editor.value = undefined
    decisionError.value = undefined
    reason.value = ''
    serviceId.value = ''
  }

  function cancelDecision() {
    const active = editor.value
    resetEditor()
    if (active) {
      void nextTick(() => document.getElementById(`${active.status}-${active.id}`)?.focus())
    }
  }

  function clearPrivateData() {
    requests.abort()
    suggestions.value = []
    catalog.value = []
    cursor.value = undefined
    emailStatuses.value = {}
    notice.value = ''
    catalogError.value = ''
    loading.value = false
    loadingCatalog.value = false
    savingId.value = undefined
    resetEditor()
  }

  watch(
    session.signedIn,
    (signedIn) => {
      if (signedIn) return
      clearPrivateData()
    },
    { flush: 'sync', immediate: true },
  )

  onMounted(() => {
    void loadQueue()
    void refreshCatalog()
  })
  onBeforeUnmount(() => {
    requests.abort()
  })

  function handleAccessError(error: unknown) {
    if (!(error instanceof ApiError)) return false
    if (error.status === 401) {
      session.signOut(expiredSessionMessage)
      return true
    }
    if (error.status === 403) {
      clearPrivateData()
      requests = new AbortController()
      queueError.value = 'Accès aux demandes refusé.'
      void session.refresh()
      return true
    }
    return false
  }

  async function loadQueue(after?: string) {
    if (!session.signedIn.value || loading.value || savingId.value) return
    const signal = requests.signal
    loading.value = true
    queueError.value = ''
    try {
      const page = await listSuggestions(signal, queue.value === 'email', after)
      if (signal.aborted) return
      if (after) {
        const known = new Set(suggestions.value.map(({ id }) => id))
        suggestions.value = [...suggestions.value, ...page.filter(({ id }) => !known.has(id))]
      } else {
        suggestions.value = page
        if (!page.some(({ id }) => id === editor.value?.id)) resetEditor()
      }
      cursor.value = page.length === suggestionsPageSize ? page.at(-1)?.id : undefined
    } catch (error) {
      if (signal.aborted || handleAccessError(error)) return
      if (after && error instanceof ApiError && error.status === 404) {
        cursor.value = undefined
        queueError.value = 'La liste a changé. Actualisez-la pour reprendre.'
      } else {
        queueError.value =
          error instanceof ApiError && error.code === 'BUSINESS_API_PENDING'
            ? 'Demandes indisponibles. Le raccordement au serveur métier est en attente.'
            : 'Les demandes n’ont pas pu être chargées. Réessayez.'
      }
    } finally {
      if (!signal.aborted) loading.value = false
    }
  }

  async function refreshCatalog() {
    if (!session.signedIn.value || loadingCatalog.value) return
    const signal = requests.signal
    loadingCatalog.value = true
    catalogError.value = ''
    try {
      const services = await loadModerationCatalog(signal)
      if (!signal.aborted) catalog.value = services
    } catch (error) {
      if (signal.aborted || handleAccessError(error)) return
      catalog.value = []
      catalogError.value = 'Catalogue indisponible. Actualisez-le pour pouvoir approuver.'
    } finally {
      if (!signal.aborted) loadingCatalog.value = false
    }
  }

  function switchQueue(next: QueueTypes) {
    if (next === queue.value || loading.value || savingId.value) return
    queue.value = next
    suggestions.value = []
    cursor.value = undefined
    notice.value = ''
    resetEditor()
    void loadQueue()
  }

  function domainLabel(domainId: string) {
    return (
      catalog.value.find((item) => item.domainId === domainId)?.family ??
      domainId.replace(/^catalogue:/, '')
    )
  }

  function editDecision(suggestion: ISuggestionDto, status: SuggestionDecisionTypes['status']) {
    if (loading.value || savingId.value || suggestion.status !== 'PENDING') return
    resetEditor()
    editor.value = { id: suggestion.id, status }
    if (matchingServices.value.length === 1) serviceId.value = matchingServices.value[0]!.id
    void nextTick(() => document.getElementById(`decision-${suggestion.id}`)?.focus())
  }

  function confirmDecision(suggestion: ISuggestionDto) {
    if (editor.value?.id !== suggestion.id || suggestion.status !== 'PENDING' || !canConfirm.value)
      return
    if (editor.value.status === 'APPROVED') {
      void sendDecision(suggestion, { status: 'APPROVED', serviceId: serviceId.value })
    } else {
      void sendDecision(suggestion, { status: 'REJECTED', reason: reason.value.trim() })
    }
  }

  function retryEmail(suggestion: ISuggestionDto) {
    if (queue.value !== 'email') return
    if (suggestion.status === 'APPROVED' && suggestion.serviceId) {
      void sendDecision(suggestion, { status: 'APPROVED', serviceId: suggestion.serviceId })
    } else if (suggestion.status === 'REJECTED' && suggestion.rejectionReason) {
      void sendDecision(suggestion, { status: 'REJECTED', reason: suggestion.rejectionReason })
    }
  }

  async function sendDecision(suggestion: ISuggestionDto, decision: SuggestionDecisionTypes) {
    if (!session.signedIn.value || savingId.value || loading.value) return
    const signal = requests.signal
    const { id } = suggestion
    savingId.value = id
    notice.value = ''
    decisionError.value = undefined
    try {
      const result = await submitSuggestionDecision(signal, id, decision)
      if (signal.aborted) return
      const emailResult = emailResults[result.emailStatus]
      notice.value = (queue.value === 'review' ? 'Décision enregistrée. ' : '') + emailResult
      if (queue.value === 'review' || result.emailStatus === 'SENT') {
        suggestions.value = suggestions.value.filter((item) => item.id !== id)
        resetEditor()
        void nextTick(() => queueHeading.value?.focus())
      } else {
        emailStatuses.value[id] = emailResult
      }
    } catch (error) {
      if (signal.aborted || handleAccessError(error)) return
      let message = 'L’opération n’a pas pu être confirmée. Actualisez la liste ou réessayez.'
      if (error instanceof ApiError && error.code === 'SPECIALTY_SUGGESTION_NOT_IN_CATALOG') {
        message = 'La prestation ne correspond plus au catalogue. Actualisez-le.'
      } else if (error instanceof ApiError && [404, 409].includes(error.status)) {
        message = 'La demande a changé. Actualisez la liste avant de continuer.'
      }
      decisionError.value = { id, message }
    } finally {
      if (!signal.aborted) savingId.value = undefined
    }
  }

  return {
    queue,
    suggestions,
    cursor,
    loading,
    loadingCatalog,
    catalogError,
    queueError,
    loadQueue,
    refreshCatalog,
    switchQueue,
    matchingServices,
    canConfirm,
    domainLabel,
    savingId,
    decisionError,
    notice,
    emailStatuses,
    editor,
    reason,
    serviceId,
    editDecision,
    cancelDecision,
    confirmDecision,
    retryEmail,
    formatDate: (date: string) => dateFormat.format(new Date(date)),
  }
}
