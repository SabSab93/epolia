import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { expiredSessionMessage, type AdminSessionTypes } from '@/domains/auth/adminSession'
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

const submissionFormat = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Europe/Paris',
})

export function formatSubmission(date: string) {
  return submissionFormat.format(new Date(date))
}

export function studentName({ firstName, lastName }: IStudentVerificationDto) {
  return [firstName, lastName].filter(Boolean).join(' ').trim() || 'Identité indisponible'
}

function isReviewable(item: IStudentVerificationDto) {
  return item.status === 'PENDING' && item.scanStatus === 'CLEAN' && item.validFrom !== null
}

type DocumentActionTypes = 'download' | 'review'

export function useStudentVerifications(session: AdminSessionTypes) {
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
  const pendingSetup = ref(false)
  const retryDetail = ref(false)
  const queueError = ref('')
  const retryCursor = ref<string>()
  const detailError = ref('')
  const actionError = ref('')
  const fieldError = ref('')
  const notice = ref('')
  const validFrom = ref('')
  const validUntil = ref('')
  const rejecting = ref(false)
  const reason = ref('')
  const unavailableIds = new Set<string>()
  watch([validFrom, validUntil, reason], () => {
    fieldError.value = ''
  })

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
    retryDetail.value = false
    actionError.value = ''
    fieldError.value = ''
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
    },
    { flush: 'sync', immediate: true },
  )

  onMounted(() => {
    void loadQueue()
  })
  onBeforeUnmount(() => {
    requests.abort()
  })

  function handleAccessError(error: unknown) {
    if (!(error instanceof ApiError)) return false
    if (error.code === 'BUSINESS_API_PENDING') {
      pendingSetup.value = true
      clearSelection()
      items.value = []
      cursor.value = null
      notice.value = ''
      queueError.value = ''
      focus('verification-queue-heading')
      return true
    }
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
      clearSelection()
      items.value = []
      queueError.value = 'Accès aux justificatifs refusé.'
      void session.refresh()
      return true
    }
    return false
  }

  async function loadQueue(after?: string) {
    const token = session.token()
    if (!token || loadingQueue.value || pendingSetup.value || accessDenied.value) return
    loadingQueue.value = true
    queueError.value = ''
    try {
      const page = await listStudentVerifications(token, signal, after)
      if (signal.aborted) return
      const candidates = page.items.filter(
        (item) => isReviewable(item) && !unavailableIds.has(item.id),
      )
      const firstNew =
        after && candidates.find(({ id }) => !items.value.some((item) => item.id === id))
      items.value = after
        ? [
            ...items.value,
            ...candidates.filter(({ id }) => !items.value.some((item) => item.id === id)),
          ]
        : candidates
      cursor.value = page.nextCursor
      retryCursor.value = undefined
      if (firstNew) focus('verification-open-' + firstNew.id)
    } catch (error) {
      if (signal.aborted || handleAccessError(error)) return
      retryCursor.value = after
      if (error instanceof ApiError && error.code === 'BUSINESS_API_ACCESS_DENIED')
        queueError.value =
          'Le serveur étudiant refuse la connexion de l’Admin. Le raccordement doit être vérifié. Aucun dossier n’a pu être consulté.'
      else if (error instanceof ApiError && error.status === 503)
        queueError.value =
          'Le serveur des dossiers étudiants est indisponible. Réessayez dans quelques instants.'
      else
        queueError.value = after
          ? 'La suite des dossiers n’a pas pu être chargée.'
          : 'La liste n’a pas pu être chargée. Réessayez dans quelques instants.'
      if (after) focus('verification-retry')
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
    const keepDraft =
      retryDetail.value && selected.value?.id === item.id && (rejecting.value || !!validFrom.value)
    if (!keepDraft) clearSelection()
    retryDetail.value = false
    detailError.value = ''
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
      if (!keepDraft) {
        validFrom.value = result.validFrom ?? ''
        validUntil.value = result.validUntil ?? ''
      } else {
        notice.value = 'Ce dossier est toujours à traiter. Votre saisie a été conservée.'
      }
    } catch (error) {
      if (signal.aborted || handleAccessError(error)) return
      if (error instanceof ApiError && error.status === 404) {
        showUnavailable(item.id, 'Ce dossier n’est plus disponible.')
      } else {
        retryDetail.value = true
        detailError.value = 'Le dossier n’a pas pu être chargé.'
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
      if (error instanceof ApiError && error.code === 'STUDENT_DOCUMENT_NOT_FOUND') {
        detail.value = undefined
        retryDetail.value = true
        detailError.value =
          'La pièce est introuvable. Vérifiez à nouveau le dossier avant toute décision.'
        focus('verification-detail-heading')
      } else if (error instanceof ApiError && error.status === 404) {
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
    fieldError.value = ''
    rejecting.value = true
    focus('verification-reason')
  }

  function cancelRejection() {
    if (action.value) return
    rejecting.value = false
    reason.value = ''
    actionError.value = ''
    fieldError.value = ''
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
    fieldError.value = ''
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
          fieldError.value = 'La date de fin doit dépasser celle du précédent justificatif.'
          focus('verification-valid-until')
          return
        }
        if (error.status === 400) {
          const refusal = decision.status === 'REJECTED'
          fieldError.value = refusal
            ? 'Vérifiez le motif du refus avant de confirmer.'
            : 'Vérifiez les dates de validité avant d’approuver.'
          focus(refusal ? 'verification-reason' : 'verification-valid-from')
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
      // The write may have succeeded. Require a fresh read before another decision.
      detail.value = undefined
      retryDetail.value = true
      detailError.value =
        'La réponse a été interrompue. Vérifiez le dossier pour savoir s’il reste à traiter.'
      focus('verification-detail-heading')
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
    pendingSetup,
    retryDetail,
    queueError,
    retryCursor,
    detailError,
    actionError,
    fieldError,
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
