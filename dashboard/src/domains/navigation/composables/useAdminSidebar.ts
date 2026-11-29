import { ref, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'

export function useAdminSidebar() {
  const route = useRoute()
  const expanded = ref(false)
  const toggle = useTemplateRef<HTMLButtonElement>('toggle')

  function closeMenu() {
    if (expanded.value) {
      expanded.value = false
      toggle.value?.focus()
    }
  }

  watch(
    () => route.path,
    () => {
      expanded.value = false
    },
  )

  return { route, expanded, toggle, closeMenu }
}
