<template>
  <div class="grid gap-epolia-lg">
    <BaseTitle level="h1">{{ administration.title }}</BaseTitle>
    <div class="grid gap-epolia-md sm:grid-cols-2">
      <AdministrationLinks :session="session" />
    </div>
    <TeamAccess v-if="session.allows('FULL')" :session="session" />
  </div>
</template>

<script setup lang="ts">
import TeamAccess from '@/domains/auth/components/TeamAccess.vue'
import type { AdminSessionTypes } from '@/domains/auth/adminSession'
import { administration } from '@/domains/navigation/spaces'
import AdministrationLinks from '@/domains/navigation/components/AdministrationLinks.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const { session } = defineProps<{ session: AdminSessionTypes }>()
</script>
