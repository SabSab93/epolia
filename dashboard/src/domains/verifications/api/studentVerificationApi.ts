import type {
  IStudentVerificationDto,
  StudentVerificationDecisionTypes,
} from '@/domains/verifications/models/studentVerification.dto'
import { isRecord, requestApi, requestJson } from '@/shared/api/apiClient'

const verificationsPath = '/api/admin/student-verifications'
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i

function isDate(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function isVerification(value: unknown): value is IStudentVerificationDto {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    uuid.test(value.id) &&
    (value.firstName === null || typeof value.firstName === 'string') &&
    (value.lastName === null || typeof value.lastName === 'string') &&
    (value.status === 'PENDING' || value.status === 'APPROVED' || value.status === 'REJECTED') &&
    (value.scanStatus === 'CLEAN' ||
      value.scanStatus === 'DETECTED' ||
      value.scanStatus === null) &&
    isDate(value.createdAt) &&
    (value.validFrom === null || isDate(value.validFrom)) &&
    (value.validUntil === null || isDate(value.validUntil))
  )
}

function readVerification(data: unknown, id: string): IStudentVerificationDto {
  if (!isVerification(data) || data.id !== id) throw new Error('Dossier invalide')
  return data
}

export async function listStudentVerifications(token: string, signal: AbortSignal, after?: string) {
  const query = new URLSearchParams({ reviewable: 'true' })
  if (after) query.set('after', after)
  const data = await requestJson(`${verificationsPath}?${query}`, signal, { token })
  if (
    !isRecord(data) ||
    !Array.isArray(data.items) ||
    !data.items.every((item) => isVerification(item) && item.status === 'PENDING') ||
    (data.nextCursor !== null &&
      (typeof data.nextCursor !== 'string' || !uuid.test(data.nextCursor)))
  ) {
    throw new Error('Liste de dossiers invalide')
  }
  return { items: data.items as IStudentVerificationDto[], nextCursor: data.nextCursor }
}

export async function getStudentVerification(token: string, signal: AbortSignal, id: string) {
  const data = await requestJson(
    `${verificationsPath}/${encodeURIComponent(id)}?reviewable=true`,
    signal,
    { token },
  )
  return readVerification(data, id)
}

export async function fetchStudentDocument(token: string, signal: AbortSignal, id: string) {
  const response = await requestApi(
    `${verificationsPath}/${encodeURIComponent(id)}/document`,
    signal,
    { token, accept: 'application/octet-stream' },
  )
  const name = response.headers
    .get('Content-Disposition')
    ?.match(/^attachment;\s*filename=("?)(justificatif\.(?:pdf|jpg|png))\1$/i)?.[2]
  if (!name || response.headers.get('Content-Type') !== 'application/octet-stream') {
    throw new Error('Justificatif invalide')
  }
  return { name, blob: await response.blob() }
}

export async function reviewStudentVerification(
  token: string,
  signal: AbortSignal,
  id: string,
  decision: StudentVerificationDecisionTypes,
) {
  const data = await requestJson(`${verificationsPath}/${encodeURIComponent(id)}/review`, signal, {
    token,
    body: decision,
    method: 'PATCH',
  })
  if (
    !isRecord(data) ||
    data.id !== id ||
    data.status !== decision.status ||
    (decision.status === 'APPROVED' &&
      (data.validFrom !== decision.validFrom || data.validUntil !== decision.validUntil))
  ) {
    throw new Error('Décision invalide')
  }
}
