import { computed, onBeforeUnmount, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { AdminSessionTypes } from '@/domains/auth/adminSession'
import { administration } from '@/domains/navigation/spaces'
import { ApiError } from '@/shared/api/apiClient'

export function useAdminLogin(session: AdminSessionTypes) {
  const route = useRoute()
  const router = useRouter()
  const request = new AbortController()
  const email = ref('')
  const password = ref('')
  const submitting = ref(false)
  const error = ref('')
  const feedback = computed(() => error.value || session.message.value)

  onBeforeUnmount(() => request.abort())

  async function signIn() {
    if (submitting.value) return
    submitting.value = true
    error.value = ''
    session.signOut()
    try {
      await session.signIn(email.value.trim(), password.value, request.signal)
      if (request.signal.aborted) return
      const redirect = route.query.redirect
      const next =
        typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//')
          ? router.resolve(redirect)
          : undefined
      await router.replace(next?.meta.requiresAdmin === true ? next.fullPath : administration.path)
    } catch (failure) {
      if (request.signal.aborted) return
      if (failure instanceof ApiError && failure.status === 403) {
        error.value = 'Un compte administrateur actif est nécessaire.'
      } else if (failure instanceof ApiError && [400, 401].includes(failure.status)) {
        error.value = 'Vérifiez votre adresse e-mail et votre mot de passe.'
      } else if (failure instanceof ApiError && failure.status === 429) {
        error.value = 'Trop de tentatives. Réessayez dans quelques minutes.'
      } else {
        error.value = 'Connexion indisponible. Réessayez dans un instant.'
      }
    } finally {
      password.value = ''
      submitting.value = false
    }
  }

  return { email, password, submitting, feedback, signIn }
}
