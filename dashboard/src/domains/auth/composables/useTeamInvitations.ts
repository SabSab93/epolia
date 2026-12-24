import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import {
  expiredSessionMessage,
  type AdminSessionTypes,
  type PermissionTypes,
} from '@/domains/auth/adminSession'
import { isInvitation, type IInvitationDto } from '@/domains/auth/invitations'
import { invitationPath } from '@/domains/navigation/spaces'
import { ApiError, isRecord, requestApi, requestJson } from '@/shared/api/apiClient'

const endpoint = '/api/admin/team/invitations'
type ActionTypes = 'create' | 'renew' | 'revoke'

export function useTeamInvitations(session: AdminSessionTypes) {
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname)
  const request = new AbortController()
  const pending = ref<IInvitationDto[]>([])
  const form = ref({ firstName: '', lastName: '', email: '' })
  const grants = ref<PermissionTypes[]>([])
  const draft = computed(() => ({
    ...form.value,
    permissions: grants.value.includes('FULL') ? ['FULL' as const] : grants.value,
  }))
  const editing = ref(false)
  const confirmation = ref<{ action: ActionTypes; member: typeof draft.value; id?: string }>()
  const result = ref<{ invitation: IInvitationDto; link: string }>()
  const busy = ref(false)
  const error = ref('')
  const notice = ref('')
  const focusTarget = useTemplateRef<HTMLElement>('focusTarget')

  function reset() {
    editing.value = false
    confirmation.value = result.value = undefined
    form.value = { firstName: '', lastName: '', email: '' }
    grants.value = []
    error.value = notice.value = ''
  }
  function focus() {
    void nextTick(() => focusTarget.value?.focus())
  }
  function start() {
    reset()
    editing.value = true
    focus()
  }
  function back() {
    confirmation.value = undefined
    error.value = ''
    focus()
  }
  function close() {
    reset()
    focus()
  }
  function toggle(permission: PermissionTypes) {
    if (grants.value.includes(permission))
      grants.value = grants.value.filter((item) => item !== permission)
    else grants.value.push(permission)
  }
  function confirm(action: ActionTypes, member?: IInvitationDto) {
    result.value = undefined
    error.value = notice.value = ''
    confirmation.value = { action, member: member ?? draft.value, id: member?.id }
    focus()
  }
  async function submit(load = false) {
    const token = session.token()
    const change = confirmation.value
    if (!token || busy.value || (!load && !change)) return
    const signal = request.signal
    busy.value = true
    error.value = notice.value = ''
    try {
      if (load || !change) {
        const data = await requestJson(endpoint, signal, { token })
        if (
          !isRecord(data) ||
          !Array.isArray(data.invitations) ||
          !data.invitations.every(isInvitation)
        )
          throw new Error('Invalid invitation list')
        pending.value = data.invitations
        if (result.value && !pending.value.some((i) => i.id === result.value?.invitation.id))
          result.value = undefined
        return
      }
      const { action, member, id } = change
      if (action === 'revoke') {
        await requestApi(`${endpoint}/${id}`, signal, { token, method: 'DELETE' })
        reset()
        notice.value = 'Invitation révoquée.'
      } else {
        const data =
          action === 'create'
            ? await requestJson(endpoint, signal, { token, body: member })
            : await requestJson(`${endpoint}/${id}/renew`, signal, { token, method: 'POST' })
        if (
          !isRecord(data) ||
          !isInvitation(data.invitation) ||
          typeof data.token !== 'string' ||
          !/^[\w-]{43}$/.test(data.token)
        )
          throw new Error('Invalid invitation')
        reset()
        result.value = {
          invitation: data.invitation,
          link: window.location.origin + invitationPath + '#' + data.token,
        }
        pending.value.unshift(data.invitation)
      }
      pending.value = pending.value.filter((item) => item.id !== id)
      focus()
    } catch (failure) {
      if (signal.aborted) return
      if (failure instanceof ApiError && failure.status === 401)
        session.signOut(expiredSessionMessage)
      else if (failure instanceof ApiError && failure.status === 403) {
        reset()
        pending.value = []
        await session.refresh()
      } else if (failure instanceof ApiError && failure.status === 410) {
        reset()
        error.value = 'Cette invitation a déjà été utilisée ou remplacée. Actualisez la liste.'
      } else if (failure instanceof ApiError && failure.status === 409) {
        error.value =
          failure.code === 'ACCOUNT_EXISTS'
            ? 'Un compte existe déjà pour cette adresse.'
            : 'Cette adresse a déjà une invitation. Renouvelez ou révoquez le lien existant.'
      } else error.value = 'Opération impossible. Vérifiez la liste avant de réessayer.'
    } finally {
      busy.value = false
    }
  }
  async function copy() {
    if (!result.value) return
    try {
      await navigator.clipboard.writeText(result.value.link)
      notice.value = 'Lien copié. Envoyez-le en privé à la personne invitée.'
    } catch {
      notice.value = 'Copie automatique indisponible. Sélectionnez et copiez le lien ci-dessus.'
    }
  }
  onMounted(() => submit(true))
  onBeforeUnmount(() => request.abort())
  return {
    local,
    pending,
    form,
    grants,
    editing,
    confirmation,
    result,
    busy,
    error,
    notice,
    start,
    back,
    close,
    toggle,
    confirm,
    submit,
    copy,
  }
}
