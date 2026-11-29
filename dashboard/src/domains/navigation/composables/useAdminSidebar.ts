import { nextTick, ref, useTemplateRef, watch } from 'vue'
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

  // Même un retour navigateur ferme le menu et annonce le nouveau contenu par le focus.
  watch(
    () => route.path,
    async () => {
      expanded.value = false
      await nextTick()
      document.getElementById('contenu')?.focus()
    },
  )

  return { route, expanded, toggle, closeMenu }
}
