<template>
  <div class="grid gap-epolia-lg">
    <header class="flex flex-wrap items-center justify-between gap-epolia-md">
      <BaseTitle level="h1">{{ administration.title }}</BaseTitle>
      <button v-if="signedIn" type="button" class="admin-action" @click="signOut()">
        Se déconnecter
      </button>
      <RouterLink v-else :to="adminLoginPath" class="admin-action inline-flex items-center"
        >Se connecter</RouterLink
      >
    </header>
    <div class="grid gap-epolia-md sm:grid-cols-2">
      <AdministrationLinks />
    </div>
  </div>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { AdminSessionTypes } from '@/domains/auth/adminSession'
import { administration, adminLoginPath } from '@/domains/navigation/spaces'
import AdministrationLinks from '@/domains/navigation/components/AdministrationLinks.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const { session } = defineProps<{ session: AdminSessionTypes }>()
const { signedIn, signOut } = session
</script>
