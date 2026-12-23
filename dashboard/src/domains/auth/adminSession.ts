import { computed, ref } from 'vue'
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
  const accessToken = ref<string>()
  const grants = ref<PermissionTypes[]>([])
  const message = ref('')
  const signedIn = computed(() => !!accessToken.value)
  let expiresAt = 0
  let expirationTimer: number | undefined
  let pending: AbortController | undefined

  function allows(permission: PermissionTypes) {
    return grants.value.includes('FULL') || grants.value.includes(permission)
  }

  function revoke(value: string) {
    return requestApi('/api/admin/session', AbortSignal.timeout(5000), {
      token: value,
      method: 'DELETE',
    })
  }

  function signOut(reason = '') {
    pending?.abort()
    const previous = accessToken.value
    window.clearTimeout(expirationTimer)
    grants.value = []
    message.value = reason
    accessToken.value = undefined
    if (previous && reason !== expiredSessionMessage) {
      void revoke(previous).catch(() => {
        if (signedIn.value) return
        message.value =
          'Session fermée sur cet appareil. La fermeture côté serveur reste à confirmer.'
      })
    }
  }

  function token() {
    if (accessToken.value && expiresAt <= Date.now()) signOut(expiredSessionMessage)
    return accessToken.value
  }

  async function loadProfile(value: string, signal: AbortSignal) {
    const data = await requestJson('/api/admin/session', signal, { token: value })
    if (signal.aborted) return
    if (!isRecord(data) || !validGrants(data.permissions) || typeof data.expiresAt !== 'string')
      throw new Error('Invalid session')
    expiresAt = Date.parse(data.expiresAt)
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) throw new ApiError(401)
    window.clearTimeout(expirationTimer)
    expirationTimer = window.setTimeout(
      () => signOut(expiredSessionMessage),
      expiresAt - Date.now(),
    )
    grants.value = data.permissions
    accessToken.value = value
  }

  async function refresh() {
    const value = token()
    if (!value) return
    pending?.abort()
    const request = new AbortController()
    pending = request
    try {
      await loadProfile(value, request.signal)
    } catch (error) {
      if (!request.signal.aborted)
        signOut(
          error instanceof ApiError && error.status === 401
            ? expiredSessionMessage
            : 'Vérification des accès indisponible. Reconnectez-vous.',
        )
    }
  }

  async function verify(challenge: string, code: string, signal: AbortSignal) {
    const data = await requestJson('/api/admin/verify', signal, { body: { challenge, code } })
    if (!isRecord(data) || typeof data.token !== 'string' || !/^[\w-]{43}$/.test(data.token))
      throw new Error('Invalid token')
    try {
      await loadProfile(data.token, signal)
      if (signal.aborted) void revoke(data.token).catch(() => undefined)
    } catch {
      void revoke(data.token).catch(() => undefined)
      throw new Error('Unable to load session')
    }
  }

  return { signedIn, message, allows, verify, refresh, signOut, token }
}
