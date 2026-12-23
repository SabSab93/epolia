import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { AdminSessionTypes } from '@/domains/auth/adminSession'
import { adminLoginPath, home } from '@/domains/navigation/spaces'
import { ApiError, isRecord, requestJson } from '@/shared/api/apiClient'

export function useAdminLogin(session: AdminSessionTypes) {
  const route = useRoute()
  const router = useRouter()
  const request = new AbortController()
  const email = ref('')
  const password = ref('')
  const code = ref('')
  const challenge = ref('')
  const codeField = useTemplateRef<HTMLInputElement>('codeField')
  const passwordField = useTemplateRef<HTMLInputElement>('passwordField')
  const submitting = ref(false)
  const error = ref('')
  const feedback = computed(() => error.value || session.message.value)
  let timer: number | undefined

  onBeforeUnmount(() => {
    request.abort()
    window.clearTimeout(timer)
  })

  async function restart(reason = '') {
    window.clearTimeout(timer)
    challenge.value = code.value = ''
    error.value = reason
    await nextTick()
    passwordField.value?.focus()
  }

  async function signIn() {
    if (submitting.value) return
    submitting.value = true
    error.value = session.message.value = ''
    try {
      if (!challenge.value) {
        const data = await requestJson('/api/admin/login', request.signal, {
          body: { email: email.value.trim(), password: password.value },
        })
        if (request.signal.aborted) return
        if (
          !isRecord(data) ||
          typeof data.challenge !== 'string' ||
          !data.challenge ||
          typeof data.expiresAt !== 'string' ||
          !(Date.parse(data.expiresAt) > Date.now())
        )
          throw new Error('Invalid challenge')
        challenge.value = data.challenge
        timer = window.setTimeout(
          () => restart('Le délai de vérification est écoulé. Reconnectez-vous.'),
          Date.parse(data.expiresAt) - Date.now(),
        )
        await nextTick()
        codeField.value?.focus()
        return
      }
      await session.verify(challenge.value, code.value, request.signal)
      if (request.signal.aborted) return
      const redirect = route.query.redirect
      const next =
        typeof redirect === 'string' && /^\/(?![/\\])/.test(redirect)
          ? router.resolve(redirect)
          : undefined
      window.clearTimeout(timer)
      await router.replace(next && next.path !== adminLoginPath ? next.fullPath : home.path)
    } catch (failure) {
      if (request.signal.aborted) return
      if (failure instanceof ApiError && [400, 401].includes(failure.status)) {
        error.value = challenge.value
          ? 'Code incorrect ou déjà utilisé. Essayez le prochain code.'
          : 'Vérifiez votre adresse e-mail et votre mot de passe.'
      } else if (failure instanceof ApiError && failure.status === 429) {
        error.value = 'Trop de tentatives. Réessayez dans quelques minutes.'
      } else {
        await restart('Connexion indisponible. Recommencez avec votre mot de passe.')
      }
      await nextTick()
      const field = challenge.value ? codeField : passwordField
      field.value?.focus()
    } finally {
      password.value = code.value = ''
      submitting.value = false
    }
  }

  return { email, password, code, challenge, submitting, feedback, signIn, restart }
}
