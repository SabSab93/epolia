<template>
  <a
    href="#contenu"
    class="skip-link sr-only focus:not-sr-only focus:fixed focus:top-epolia-sm focus:left-epolia-sm focus:z-10 focus:rounded-epolia focus:bg-epolia-surface focus:p-epolia-md"
    >Aller au contenu</a
  >
  <div class="min-h-dvh" :class="{ 'admin-layout lg:grid': signedIn }">
    <AdminSidebar v-if="signedIn" :session="session" />
    <main
      id="contenu"
      tabindex="-1"
      class="mx-auto w-full min-w-0 max-w-7xl px-epolia-md py-epolia-lg sm:px-epolia-xl lg:p-epolia-2xl"
    >
      <div aria-live="polite">
        <p v-if="signedIn && message" role="alert" class="mb-epolia-md">{{ message }}</p>
      </div>
      <RouterView v-if="isPublicPage || allowed" />
    </main>
  </div>
</template>

<script setup lang="ts">
import { RouterView } from 'vue-router'
import { useAdminAccess } from '@/domains/auth/composables/useAdminAccess'
import AdminSidebar from '@/domains/navigation/components/AdminSidebar.vue'

const { session, signedIn, message, isPublicPage, allowed } = useAdminAccess()
</script>

<style scoped>
@media (min-width: 64rem) {
  .admin-layout {
    grid-template-columns: 15rem minmax(0, 1fr);
  }
}
main:focus-visible {
  outline-offset: -3px;
}
</style>
