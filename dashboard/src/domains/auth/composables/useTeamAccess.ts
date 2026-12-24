import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  validGrants,
  expiredSessionMessage,
  type AdminSessionTypes,
  type PermissionTypes,
} from '@/domains/auth/adminSession'
import { ApiError, isRecord, requestApi, requestJson } from '@/shared/api/apiClient'

interface ITeamAccountDto {
  id: string
  email: string
  firstName?: string | null
  lastName?: string | null
  permissions: PermissionTypes[]
}

function isAccount(value: unknown): value is ITeamAccountDto {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.email === 'string' &&
    validGrants(value.permissions)
  )
}

export function useTeamAccess(session: AdminSessionTypes) {
  const request = new AbortController()
  const invitations = ref(false)
  const accounts = ref<ITeamAccountDto[]>([])
  const selected = ref('')
  const current = computed(() => accounts.value.find((item) => item.id === selected.value))
  const grants = ref<PermissionTypes[]>([])
  const selection = computed<PermissionTypes[]>(() =>
    grants.value.includes('FULL') ? ['FULL'] : grants.value,
  )
  const busy = ref(false)
  const error = ref('')
  const notice = ref('')
  const changed = computed(() => {
    const saved = current.value?.permissions
    return (
      saved &&
      (saved.length !== selection.value.length || saved.some((p) => !selection.value.includes(p)))
    )
  })

  function select(id: string) {
    selected.value = id
    grants.value = [...(current.value?.permissions ?? [])]
    error.value = notice.value = ''
  }

  function toggle(permission: PermissionTypes) {
    error.value = notice.value = ''
    if (grants.value.includes(permission))
      grants.value = grants.value.filter((item) => item !== permission)
    else grants.value.push(permission)
  }

  async function update(save: boolean) {
    const token = session.token()
    if (!token || busy.value) return
    if (!save && changed.value) return
    const account = current.value
    const signal = request.signal
    busy.value = true
    error.value = notice.value = ''
    try {
      if (save && account) {
        const permissions = [...selection.value]
        await requestApi(`/api/admin/team/${encodeURIComponent(account.id)}/permissions`, signal, {
          token,
          method: 'PUT',
          body: { permissions, expectedPermissions: account.permissions },
        })
        if (signal.aborted) return
        account.permissions = permissions
        grants.value = [...permissions]
        notice.value = 'Accès enregistrés pour ' + account.email + '.'
        await session.refresh()
      } else {
        const data = await requestJson('/api/admin/team', signal, { token })
        if (signal.aborted) return
        if (!isRecord(data) || !Array.isArray(data.accounts) || !data.accounts.every(isAccount))
          throw new Error('Invalid accounts')
        accounts.value = data.accounts
        select(current.value?.id ?? '')
      }
    } catch (failure) {
      if (signal.aborted) return
      if (failure instanceof ApiError && failure.status === 401)
        session.signOut(expiredSessionMessage)
      else if (failure instanceof ApiError && failure.status === 403) {
        select('')
        accounts.value = []
        error.value = 'Vous ne pouvez plus gérer les accès de l’équipe.'
        await session.refresh()
      } else if (failure instanceof ApiError && failure.code === 'PERMISSIONS_CHANGED') {
        accounts.value = []
        select('')
        error.value =
          'Les droits ont changé entre-temps. Rechargez les comptes avant de les modifier.'
      } else if (failure instanceof ApiError && failure.code === 'LAST_FULL_ACCESS')
        error.value = 'Attribuez d’abord l’accès complet à un autre membre de l’équipe.'
      else
        error.value = save
          ? 'Enregistrement impossible. Réessayez.'
          : 'Liste indisponible. Réessayez.'
    } finally {
      busy.value = false
    }
  }
  onMounted(() => update(false))
  onBeforeUnmount(() => request.abort())
  return {
    invitations,
    accounts,
    selected,
    current,
    grants,
    busy,
    error,
    notice,
    changed,
    select,
    toggle,
    update,
  }
}
