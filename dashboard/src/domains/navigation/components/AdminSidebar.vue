<template>
  <aside
    class="admin-sidebar flex flex-col bg-epolia-rail text-epolia-primary-text lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto"
    @keydown.esc="closeMenu"
  >
    <div
      class="mx-epolia-md flex flex-wrap items-center justify-between gap-epolia-xs border-b border-epolia-rail-hover py-epolia-sm lg:mx-epolia-lg lg:py-epolia-xl"
    >
      <span aria-label="Epolia Admin" class="flex flex-wrap items-center gap-x-epolia-sm">
        <span class="wordmark font-epolia-heading text-epolia-title-lg font-extrabold leading-tight"
          >epolia<span class="text-epolia-accent">.</span></span
        >
        <span
          class="rounded border border-current/50 px-epolia-xs text-epolia-body-small font-semibold"
          >Admin</span
        >
      </span>
      <button
        ref="toggle"
        type="button"
        class="flex min-h-epolia-2xl items-center gap-epolia-xs rounded-epolia px-epolia-sm lg:hidden"
        :aria-expanded="expanded"
        aria-controls="navigation"
        @click="expanded = !expanded"
      >
        <BaseIcon :icon="expanded ? IconClose : IconMenu" :size="20" />Menu
      </button>
    </div>
    <nav
      id="navigation"
      aria-label="Espaces"
      :class="expanded ? 'flex' : 'hidden'"
      class="flex-col gap-epolia-xs p-epolia-md lg:flex lg:pt-epolia-xl"
    >
      <RouterLink
        v-for="space in visibleSpaces"
        :key="space.path"
        :to="space.path"
        class="space-link flex min-h-epolia-2xl items-center gap-epolia-sm rounded-epolia px-epolia-md py-epolia-xs text-epolia-body-small font-semibold"
        :aria-current="
          route.path === space.path
            ? 'page'
            : route.meta.space === space.path
              ? 'location'
              : undefined
        "
        @click="route.path === space.path && closeMenu()"
      >
        <BaseIcon :icon="space.icon" :size="20" /><span class="min-w-0 wrap-anywhere">{{
          space.title
        }}</span>
      </RouterLink>
      <button
        class="space-link flex min-h-epolia-2xl items-center gap-epolia-sm rounded-epolia px-epolia-md py-epolia-xs text-epolia-body-small font-semibold"
        type="button"
        @click="session.signOut()"
      >
        <BaseIcon :icon="IconLogout" :size="20" />Se déconnecter
      </button>
    </nav>
    <p
      :class="expanded ? 'block' : 'hidden'"
      class="mt-auto px-epolia-md pb-epolia-lg pt-epolia-sm text-center text-epolia-body-small tabular-nums wrap-anywhere lg:block"
    >
      <span class="sr-only">Version Admin </span>{{ release }}
    </p>
  </aside>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
import IconMenu from '~icons/material-symbols/menu'
import IconClose from '~icons/material-symbols/close'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import { computed } from 'vue'
import IconLogout from '~icons/material-symbols/logout'
import type { AdminSessionTypes } from '@/domains/auth/adminSession'
import { canVisit, spaces } from '@/domains/navigation/spaces'
import { useAdminSidebar } from '@/domains/navigation/composables/useAdminSidebar'

const release = import.meta.env.ADMIN_RELEASE
const { session } = defineProps<{ session: AdminSessionTypes }>()
const visibleSpaces = computed(() => spaces.filter((space) => canVisit(session, space.path)))
const { route, expanded, toggle, closeMenu } = useAdminSidebar()
</script>

<style scoped>
.admin-sidebar {
  --color-epolia-focus: var(--color-epolia-page);
}
.wordmark {
  letter-spacing: -0.055em;
}
.space-link:hover {
  background: var(--color-epolia-rail-hover);
}
.space-link[aria-current] {
  background: var(--color-epolia-page);
  color: var(--color-epolia-primary-active);
}
@media (forced-colors: active) {
  .space-link[aria-current] {
    text-decoration: underline;
  }
}
</style>
