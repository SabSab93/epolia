import { computed, ref } from 'vue'
import { ApiError, isRecord, requestJson } from '@/shared/api/apiClient'

export type AdminSessionTypes = ReturnType<typeof createAdminSession>
export const expiredSessionMessage = 'Session expirée. Reconnectez-vous.'

function readExpiration(token: string) {
  try {
    const parts = token.split('.')
    if (parts.length !== 3 || !parts[1]) return undefined
    const payload: unknown = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))
    if (
      isRecord(payload) &&
      typeof payload.exp === 'number' &&
      Number.isSafeInteger(payload.exp * 1000)
    ) {
      return payload.exp * 1000
    }
  } catch {
    return undefined
  }
}

export function createAdminSession() {
  const accessToken = ref<string>()
  const message = ref('')
  const signedIn = computed(() => !!accessToken.value)
  let expiresAt = 0
  let expirationTimer: number | undefined

  function scheduleExpiration() {
    const remaining = expiresAt - Date.now()
    if (remaining <= 0) {
      signOut(expiredSessionMessage)
      return
    }
    expirationTimer = window.setTimeout(scheduleExpiration, Math.min(remaining, 2_147_483_647))
  }

  async function signIn(email: string, password: string, signal: AbortSignal) {
    const data = await requestJson('/api/auth/login', signal, { body: { email, password } })
    if (signal.aborted) return
    if (
      !isRecord(data) ||
      typeof data.accessToken !== 'string' ||
      !data.accessToken ||
      !isRecord(data.user) ||
      !Array.isArray(data.user.roles)
    ) {
      throw new Error('Session invalide')
    }
    if (!data.user.roles.includes('ADMIN')) throw new ApiError(403)
    // Le serveur valide le jeton et le rôle. L’échéance sert à retirer l’interface à temps.
    const expiration = readExpiration(data.accessToken)
    if (expiration === undefined || expiration <= Date.now()) throw new Error('Session invalide')
    window.clearTimeout(expirationTimer)
    expiresAt = expiration
    message.value = ''
    accessToken.value = data.accessToken
    scheduleExpiration()
  }

  function signOut(reason = '') {
    window.clearTimeout(expirationTimer)
    expirationTimer = undefined
    expiresAt = 0
    message.value = reason
    accessToken.value = undefined
  }

  function token() {
    if (accessToken.value && expiresAt <= Date.now()) signOut(expiredSessionMessage)
    return accessToken.value
  }

  return { signedIn, message, signIn, signOut, token }
}
