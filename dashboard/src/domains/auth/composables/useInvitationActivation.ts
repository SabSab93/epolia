import { computed, nextTick, onBeforeUnmount, watch, ref, useTemplateRef } from 'vue'
import { invitationPath } from '@/domains/navigation/spaces'
import { useRoute, useRouter } from 'vue-router'
import { isInvitation, type IInvitationDto } from '@/domains/auth/invitations'
import { ApiError, isRecord, requestApi, requestJson } from '@/shared/api/apiClient'

export function useInvitationActivation() {
  const route = useRoute()
  const router = useRouter()
  let request = new AbortController()
  let token = ''
  let setup = ''
  const invitation = ref<IInvitationDto>()
  const secret = ref('')
  const password = ref('')
  const confirmation = ref('')
  const code = ref('')
  const mismatch = ref(false)
  const invalidCode = ref(false)
  watch([password, confirmation], () => {
    mismatch.value = false
  })
  const feedback = ref('')
  const busy = ref(false)
  const done = ref(false)
  const codeField = useTemplateRef<HTMLInputElement>('codeField')
  const confirmField = useTemplateRef<HTMLInputElement>('confirmField')
  const success = useTemplateRef<HTMLElement>('success')
  const uri = computed(
    () =>
      'otpauth://totp/Epolia%20Admin:' +
      encodeURIComponent(invitation.value?.email ?? '') +
      '?secret=' +
      secret.value +
      '&issuer=Epolia%20Admin&digits=6&period=30&algorithm=SHA1',
  )

  function clear() {
    feedback.value = ''
    invalidCode.value = mismatch.value = false
    token = setup = secret.value = password.value = confirmation.value = code.value = ''
    invitation.value = undefined
  }
  function report(error: unknown) {
    if (error instanceof ApiError && error.status === 410) {
      clear()
      feedback.value =
        'Ce lien est expiré, révoqué, remplacé ou déjà utilisé. Demandez un nouveau lien si votre compte n’est pas encore actif.'
    } else if (error instanceof ApiError && error.status === 429) {
      feedback.value = 'Trop de tentatives. Réessayez dans une minute.'
    } else {
      feedback.value = 'Vérification indisponible. Vérifiez votre accès à la DEV et réessayez.'
    }
  }
  async function load() {
    if (!/^[\w-]{43}$/.test(token)) {
      clear()
      feedback.value =
        'Le lien est incomplet. Après connexion à Vercel, ouvrez à nouveau le lien reçu en entier.'
      return
    }
    const { signal } = request
    busy.value = true
    feedback.value = ''
    try {
      const data = await requestJson('/api/admin/invitations/preview', signal, {
        token,
        method: 'POST',
      })
      if (signal.aborted) return
      if (
        !isRecord(data) ||
        !isInvitation(data.invitation) ||
        typeof data.setup !== 'string' ||
        typeof data.secret !== 'string' ||
        !/^[A-Z2-7]{32}$/.test(data.secret)
      )
        throw new Error('Invalid invitation setup')
      invitation.value = data.invitation
      secret.value = data.secret
      setup = data.setup
    } catch (error) {
      if (!signal.aborted) report(error)
    } finally {
      if (!signal.aborted) busy.value = false
    }
  }
  async function activate() {
    if (busy.value || !invitation.value) return
    if (password.value !== confirmation.value) {
      mismatch.value = true
      await nextTick()
      confirmField.value?.focus()
      return
    }
    const { signal } = request
    busy.value = true
    feedback.value = ''
    try {
      await requestApi('/api/admin/invitations/activate', signal, {
        token,
        body: { password: password.value, setup, code: code.value },
      })
      if (signal.aborted) return
      clear()
      done.value = true
      await nextTick()
      success.value?.focus()
    } catch (error) {
      if (signal.aborted) return
      code.value = ''
      if (error instanceof ApiError && error.status === 422) {
        invalidCode.value = true
        await nextTick()
        codeField.value?.focus()
      } else report(error)
    } finally {
      if (!signal.aborted) busy.value = false
    }
  }
  watch(
    () => route.hash,
    async (hash, previous) => {
      if (
        route.path !== invitationPath ||
        (previous !== undefined && (!hash || hash === '#contenu'))
      )
        return
      request.abort()
      request = new AbortController()
      const { signal } = request
      clear()
      done.value = false
      busy.value = false
      token = hash.slice(1)
      if (hash) await router.replace({ path: invitationPath, hash: '' })
      if (!signal.aborted) await load()
    },
    { immediate: true },
  )
  onBeforeUnmount(() => {
    request.abort()
    clear()
  })
  return {
    invitation,
    password,
    confirmation,
    secret,
    code,
    mismatch,
    invalidCode,
    feedback,
    busy,
    done,
    uri,
    activate,
    load,
    canRetry: () => !!token,
  }
}
