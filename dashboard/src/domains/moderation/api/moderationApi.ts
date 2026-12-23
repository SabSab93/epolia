import type {
  IModerationCatalogServiceDto,
  ISuggestionDecisionDto,
  ISuggestionDto,
  SuggestionDecisionTypes,
} from '@/domains/moderation/models/suggestion.dto'
import { isRecord, requestJson } from '@/shared/api/apiClient'

const suggestionsPath = '/api/admin/student-specialty-suggestions'
export const suggestionsPageSize = 50

function isDate(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function isSuggestion(value: unknown): value is ISuggestionDto {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.domainId === 'string' &&
    typeof value.name === 'string' &&
    typeof value.description === 'string' &&
    isDate(value.createdAt) &&
    ((value.status === 'PENDING' &&
      value.reviewedAt === null &&
      value.serviceId === null &&
      value.rejectionReason === null) ||
      (isDate(value.reviewedAt) &&
        ((value.status === 'APPROVED' &&
          typeof value.serviceId === 'string' &&
          value.rejectionReason === null) ||
          (value.status === 'REJECTED' &&
            typeof value.rejectionReason === 'string' &&
            value.serviceId === null))))
  )
}

function isCatalogService(value: unknown): value is IModerationCatalogServiceDto {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.domainId === 'string' &&
    typeof value.label === 'string' &&
    typeof value.family === 'string'
  )
}

export async function listSuggestions(
  token: string,
  signal: AbortSignal,
  emailPending: boolean,
  after?: string,
) {
  const query = new URLSearchParams()
  if (emailPending) query.set('email', 'pending')
  if (after) query.set('after', after)
  const suffix = query.size ? `?${query}` : ''
  const data = await requestJson(`${suggestionsPath}${suffix}`, signal, { token })
  if (!Array.isArray(data) || !data.every(isSuggestion)) {
    throw new Error('Liste de demandes invalide')
  }
  if (
    data.length > suggestionsPageSize ||
    data.some((item) => (item.status !== 'PENDING') !== emailPending)
  ) {
    throw new Error('File de demandes invalide')
  }
  return data
}

export async function loadModerationCatalog(token: string, signal: AbortSignal) {
  const data = await requestJson(`${suggestionsPath}/catalog`, signal, { token })
  if (!Array.isArray(data) || !data.every(isCatalogService)) throw new Error('Catalogue invalide')
  return data
}

export async function submitSuggestionDecision(
  token: string,
  signal: AbortSignal,
  id: string,
  decision: SuggestionDecisionTypes,
): Promise<ISuggestionDecisionDto> {
  const data = await requestJson(`${suggestionsPath}/${encodeURIComponent(id)}/decision`, signal, {
    token,
    body: decision,
  })
  if (
    !isRecord(data) ||
    data.id !== id ||
    data.status !== decision.status ||
    (data.emailStatus !== 'SENT' &&
      data.emailStatus !== 'PENDING' &&
      data.emailStatus !== 'AWAITING_VERIFIED_EMAIL')
  ) {
    throw new Error('Confirmation de décision invalide')
  }
  return { id, status: decision.status, emailStatus: data.emailStatus }
}
