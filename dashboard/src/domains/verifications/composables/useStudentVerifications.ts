import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { expiredSessionMessage, type AdminSessionTypes } from '@/domains/auth/adminSession'
import { adminLoginPath } from '@/domains/navigation/spaces'
import {
  fetchStudentDocument,
  getStudentVerification,
  listStudentVerifications,
  reviewStudentVerification,
} from '@/domains/verifications/api/studentVerificationApi'
import type {
  IStudentVerificationDto,
  StudentVerificationDecisionTypes,
} from '@/domains/verifications/models/studentVerification.dto'
import { ApiError } from '@/shared/api/apiClient'

const reviewConflicts: Readonly<Record<string, string>> = {
  STUDENT_VERIFICATION_ALREADY_REVIEWED:
    'Ce dossier a déjà été traité. Votre décision n’a pas été enregistrée.',
  STUDENT_DOCUMENT_SCAN_NOT_CLEAN: 'Le résultat antivirus ne permet plus d’approuver ce dossier.',
  STUDENT_VERIFICATION_REVIEW_EXPIRED: 'Le délai d’examen est terminé.',
}

export const rejectionReasonLimit = 500
const dateFormat = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'medium',
  timeZone: 'Europe/Paris',
})

export function formatVerificationDate(date: string) {
  return dateFormat.format(new Date(date))
}

export function studentName({ firstName, lastName }: IStudentVerificationDto) {
  return [firstName, lastName].filter(Boolean).join(' ').trim() || 'Identité indisponible'
}

function isReviewable(item: IStudentVerificationDto) {
  return item.status === 'PENDING' && item.scanStatus === 'CLEAN' && item.validFrom !== null
}

type DocumentActionTypes = 'download' | 'review'

export function useStudentVerifications(session: AdminSessionTypes) {
  const route = useRoute()
  const router = useRouter()
  const requests = new AbortController()
  const { signal } = requests
  const items = ref<IStudentVerificationDto[]>([])
  const cursor = ref<string | null>(null)
  const selected = ref<IStudentVerificationDto>()
  const detail = ref<IStudentVerificationDto>()
  const loadingQueue = ref(false)
  const loadingDetail = ref(false)
  const action = ref<DocumentActionTypes>()
  const accessDenied = ref(false)
  const queueError = ref('')
  const detailError = ref('')
  const actionError = ref('')
  const notice = ref('')
  const validFrom = ref('')
  const validUntil = ref('')
  const rejecting = ref(false)
  const reason = ref('')
  const unavailableIds = new Set<string>()

  const canReview = computed(
    () => !!detail.value && isReviewable(detail.value) && !detailError.value,
  )
  const datesInverted = computed(
    () => !!validFrom.value && !!validUntil.value && validUntil.value < validFrom.value,
  )
  const canApprove = computed(
    () =>
      canReview.value &&
      /^20\d{2}-\d{2}-\d{2}$/.test(validFrom.value) &&
      /^20\d{2}-\d{2}-\d{2}$/.test(validUntil.value) &&
      !datesInverted.value,
  )
  const canReject = computed(() => {
    const explanation = reason.value.trim()
    return canReview.value && !!explanation && explanation.length <= rejectionReasonLimit
  })

  function clearSelection() {
    selected.value = undefined
    detail.value = undefined
    detailError.value = ''
    actionError.value = ''
    validFrom.value = ''
    validUntil.value = ''
    rejecting.value = false
    reason.value = ''
  }

  watch(
    session.signedIn,
    (signedIn) => {
      if (signedIn) return
      requests.abort()
      items.value = []
      notice.value = ''
      clearSelection()
      void router.replace({ path: adminLoginPath, query: { redirect: route.fullPath } })
    },
    { flush: 'sync', immediate: true },
  )

  onMounted(() => {
    document.addEventListener('visibilitychange', session.token)
    void loadQueue()
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', session.token)
    requests.abort()
  })

  function handleAccessError(error: unknown) {
    if (!(error instanceof ApiError)) return false
    if (error.status === 401) {
      session.signOut(expiredSessionMessage)
      return true
    }
    if (error.status === 403) {
      if (error.code === 'STUDENT_VERIFICATION_REVIEW_FORBIDDEN') {
        requests.abort()
        accessDenied.value = true
        items.value = []
        cursor.value = null
        loadingQueue.value = false
        notice.value = ''
        clearSelection()
        queueError.value = 'Ce compte n’est pas habilité à traiter les justificatifs étudiants.'
        focus('verification-queue-heading')
        return true
      }
      session.signOut('Ce compte n’a plus accès aux justificatifs étudiants.')
      return true
    }
    return false
  }

  async function loadQueue(after?: string) {
    const token = session.token()
    if (!token || loadingQueue.value) return
    loadingQueue.value = true
    queueError.value = ''
    try {
      const page = await listStudentVerifications(token, signal, after)
      if (signal.aborted) return
      const candidates = page.items.filter(
        (item) => isReviewable(item) && !unavailableIds.has(item.id),
      )
      items.value = after
        ? [
            ...items.value,
            ...candidates.filter(({ id }) => !items.value.some((item) => item.id === id)),
          ]
        : candidates
      cursor.value = page.nextCursor
    } catch (error) {
      if (signal.aborted || handleAccessError(error)) return
      queueError.value = 'La liste n’a pas pu être chargée.'
    } finally {
      if (!signal.aborted) loadingQueue.value = false
    }
  }

  function focus(id: string) {
    void nextTick(() => document.getElementById(id)?.focus())
  }

  function removeFromQueue(id: string) {
    unavailableIds.add(id)
    items.value = items.value.filter((item) => item.id !== id)
  }

  function showUnavailable(id: string, message: string) {
    removeFromQueue(id)
    detail.value = undefined
    detailError.value = message
    void loadQueue()
    focus('verification-detail-heading')
  }

  async function openDetail(item: IStudentVerificationDto) {
    const token = session.token()
    if (!token || loadingDetail.value || action.value) return
    clearSelection()
    notice.value = ''
    selected.value = item
    loadingDetail.value = true
    focus('verification-detail-heading')
    try {
      const result = await getStudentVerification(token, signal, item.id)
      if (signal.aborted) return
      if (!isReviewable(result)) {
        showUnavailable(item.id, 'Ce dossier n’est plus à traiter.')
        return
      }
      detail.value = result
      validFrom.value = result.validFrom ?? ''
      validUntil.value = result.validUntil ?? ''
    } catch (error) {
      if (signal.aborted || handleAccessError(error)) return
      if (error instanceof ApiError && error.status === 404) {
        showUnavailable(item.id, 'Ce dossier n’est plus disponible.')
      } else {
        detailError.value = 'Le dossier n’a pas pu être chargé. Ouvrez-le à nouveau pour réessayer.'
      }
    } finally {
      if (!signal.aborted) loadingDetail.value = false
    }
  }

  function closeDetail() {
    if (action.value || loadingDetail.value) return
    const id = selected.value?.id
    clearSelection()
    focus(
      id && items.value.some((item) => item.id === id)
        ? 'verification-open-' + id
        : 'verification-queue-heading',
    )
  }

  async function downloadDocument() {
    const token = session.token()
    const item = detail.value
    if (!token || !item || !canReview.value || action.value) return
    action.value = 'download'
    actionError.value = ''
    notice.value = ''
    try {
      const { name, blob } = await fetchStudentDocument(token, signal, item.id)
      if (signal.aborted) return
      const objectUrl = URL.createObjectURL(blob)
      try {
        const link = document.createElement('a')
        link.href = objectUrl
        link.download = name
        document.body.append(link)
        link.click()
        link.remove()
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
      }
      notice.value = 'Téléchargement lancé.'
    } catch (error) {
      if (signal.aborted || handleAccessError(error)) return
      if (error instanceof ApiError && error.status === 404) {
        showUnavailable(item.id, 'Cette pièce n’est plus téléchargeable.')
      } else {
        actionError.value = 'Le téléchargement a échoué. Réessayez.'
      }
    } finally {
      if (!signal.aborted) action.value = undefined
    }
  }

  function startRejection() {
    if (!canReview.value || action.value) return
    actionError.value = ''
    rejecting.value = true
    focus('verification-reason')
  }

  function cancelRejection() {
    if (action.value) return
    rejecting.value = false
    reason.value = ''
    actionError.value = ''
    focus('verification-refuse')
  }

  function approve() {
    if (canApprove.value) {
      void confirmDecision({
        status: 'APPROVED',
        validFrom: validFrom.value,
        validUntil: validUntil.value,
      })
    }
  }

  function reject() {
    if (canReject.value) {
      void confirmDecision({ status: 'REJECTED', rejectionReason: reason.value.trim() })
    }
  }

  async function confirmDecision(decision: StudentVerificationDecisionTypes) {
    const token = session.token()
    const item = detail.value
    if (!token || !item || action.value) return
    action.value = 'review'
    actionError.value = ''
    notice.value = ''
    try {
      await reviewStudentVerification(token, signal, item.id, decision)
      if (signal.aborted) return
      removeFromQueue(item.id)
      clearSelection()
      notice.value = decision.status === 'APPROVED' ? 'Demande approuvée.' : 'Demande refusée.'
      void loadQueue()
      focus('verification-queue-heading')
    } catch (error) {
      if (signal.aborted || handleAccessError(error)) return
      if (error instanceof ApiError) {
        if (error.code === 'STUDENT_VERIFICATION_NOT_EXTENDED') {
          actionError.value = 'La date de fin doit dépasser celle du précédent justificatif.'
          focus('verification-valid-until')
          return
        }
        if ([404, 409].includes(error.status)) {
          const message =
            reviewConflicts[error.code ?? ''] ??
            'Le dossier a changé et la décision n’a pas été enregistrée.'
          showUnavailable(item.id, message)
          return
        }
      }
      actionError.value =
        'L’enregistrement n’a pas pu être confirmé. Réessayez ou ouvrez à nouveau le dossier.'
    } finally {
      if (!signal.aborted) action.value = undefined
    }
  }

  return {
    items,
    cursor,
    selected,
    detail,
    loadingQueue,
    loadingDetail,
    action,
    canReview,
    canApprove,
    datesInverted,
    canReject,
    accessDenied,
    queueError,
    detailError,
    actionError,
    notice,
    validFrom,
    validUntil,
    rejecting,
    reason,
    loadQueue,
    openDetail,
    closeDetail,
    downloadDocument,
    startRejection,
    cancelRejection,
    approve,
    reject,
  }
}
