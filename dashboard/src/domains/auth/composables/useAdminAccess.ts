import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { canVisit, home, adminLoginPath } from '@/domains/navigation/spaces'

export function useAdminAccess() {
  const router = useRouter()
  const route = useRoute()
  const session = route.meta.session!
  const { signedIn, message } = session
  const path = computed(() => route.matched[0]?.path ?? '')
  const isLogin = computed(() => path.value === adminLoginPath)
  const allowed = computed(() => canVisit(session, path.value))
  watch([signedIn, allowed], () => {
    if (isLogin.value) return
    if (!signedIn.value)
      void router.replace({ path: adminLoginPath, query: { redirect: route.fullPath } })
    else if (!allowed.value) {
      message.value = 'Vos accès ont changé.'
      void router.replace(home.path)
    }
  })
  function checkSession() {
    if (!document.hidden) void session.refresh()
  }
  onMounted(() => document.addEventListener('visibilitychange', checkSession))
  onBeforeUnmount(() => document.removeEventListener('visibilitychange', checkSession))
  return { session, signedIn, message, isLogin, allowed }
}
