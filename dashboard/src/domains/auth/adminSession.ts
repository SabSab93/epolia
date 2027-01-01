import { ref } from 'vue'
import { ApiError, isRecord, requestApi, requestJson } from '@/shared/api/apiClient'

export const permissionLabels = {
  PROJECT: 'Projet',
  MARKETING: 'Marketing',
  STUDENT_RECORDS: 'Dossiers étudiants',
  SERVICES: 'Prestations',
  REPORTS: 'Signalements',
  FULL: 'Accès complet',
} as const
export type PermissionTypes = keyof typeof permissionLabels
export const permissions = Object.keys(permissionLabels) as PermissionTypes[]
export type AdminSessionTypes = ReturnType<typeof createAdminSession>
export const expiredSessionMessage = 'Session expirée. Reconnectez-vous.'

export function validGrants(value: unknown): value is PermissionTypes[] {
  return Array.isArray(value) && value.every((item) => permissions.includes(item))
}

export function createAdminSession() {
  const signedIn = ref(false)
  const grants = ref<PermissionTypes[]>([])
  const message = ref('')
  let expirationTimer: number | undefined
  let pending: AbortController | undefined
  const unavailable = 'Impossible de reprendre votre session. Actualisez la page.'

  function allows(permission: PermissionTypes) {
    return grants.value.includes('FULL') || grants.value.includes(permission)
  }

  async function revoke() {
    try {
      const result = await requestApi('/api/admin/session', AbortSignal.timeout(5000), {
        method: 'DELETE',
      })
      if (result.status === 204) return
    } catch {
      // The server may still have an active session.
    }
    if (!signedIn.value)
      message.value = 'Déconnexion non confirmée. Ne laissez pas cet appareil sans surveillance.'
  }

  function signOut(reason = '') {
    pending?.abort()
    window.clearTimeout(expirationTimer)
    if (signedIn.value && !reason) void revoke()
    grants.value = []
    message.value = reason
    signedIn.value = false
  }

  async function loadProfile(signal: AbortSignal) {
    const data = await requestJson('/api/admin/session', signal)
    if (signal.aborted) return
    if (!isRecord(data) || !validGrants(data.permissions) || typeof data.expiresAt !== 'string')
      throw new Error('Invalid session')
    const expiresAt = Date.parse(data.expiresAt)
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) throw new ApiError(401)
    window.clearTimeout(expirationTimer)
    expirationTimer = window.setTimeout(
      () => signOut(expiredSessionMessage),
      expiresAt - Date.now(),
    )
    if (message.value === unavailable) message.value = ''
    grants.value = data.permissions
    signedIn.value = true
  }

  async function refresh() {
    pending?.abort()
    const request = new AbortController()
    pending = request
    try {
      await loadProfile(AbortSignal.any([request.signal, AbortSignal.timeout(15000)]))
    } catch (error) {
      if (request.signal.aborted) return
      if (error instanceof ApiError && error.status === 401) {
        signOut(signedIn.value ? expiredSessionMessage : '')
      } else {
        message.value = unavailable
      }
    }
  }

  async function verify(challenge: string, code: string, signal: AbortSignal) {
    await requestApi('/api/admin/verify', signal, { body: { challenge, code } })
    try {
      await loadProfile(signal)
      if (signal.aborted) void revoke()
    } catch {
      void revoke()
      throw new Error('Unable to load session')
    }
  }

  return { signedIn, message, allows, verify, refresh, signOut }
}
