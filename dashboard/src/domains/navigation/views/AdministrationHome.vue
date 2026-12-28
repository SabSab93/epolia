<template>
  <div class="grid grid-cols-1 gap-epolia-lg">
    <BaseTitle level="h1">{{ administration.title }}</BaseTitle>
    <div
      v-if="session.allows('STUDENT_RECORDS') || session.allows('SERVICES')"
      class="admin-access-grid"
    >
      <AdministrationLinks :session="session" />
    </div>
    <div v-if="session.allows('SERVICES') || session.allows('REPORTS')" class="grid gap-epolia-sm">
      <BaseTitle>À venir</BaseTitle>
      <div class="admin-access-grid"><AdministrationLinks :session="session" upcoming /></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { AdminSessionTypes } from '@/domains/auth/adminSession'
import { administration } from '@/domains/navigation/spaces'
import AdministrationLinks from '@/domains/navigation/components/AdministrationLinks.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const { session } = defineProps<{ session: AdminSessionTypes }>()
</script>
