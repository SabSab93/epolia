<template>
  <QuickAccessCard
    v-if="!upcoming && canVisit(session, sections.studentVerifications.path)"
    :label="sections.studentVerifications.title"
    :to="sections.studentVerifications.path"
    :icon="IconVerification"
  />

  <QuickAccessCard
    v-if="upcoming && canVisit(session, sections.suggestions.path)"
    :label="sections.suggestions.title"
    :to="sections.suggestions.path"
    :icon="IconRequests"
    upcoming
  />
  <QuickAccessCard
    v-if="upcoming && canVisit(session, sections.services.path)"
    :label="sections.services.title"
    :to="sections.services.path"
    :icon="IconCatalog"
    upcoming
  />
  <QuickAccessCard
    v-if="upcoming && canVisit(session, sections.reports.path)"
    :label="sections.reports.title"
    :to="sections.reports.path"
    :icon="IconReport"
    upcoming
  />
</template>

<script setup lang="ts">
import IconVerification from '~icons/material-symbols/verified-user-outline'
import IconRequests from '~icons/material-symbols/rate-review-outline'
import IconCatalog from '~icons/material-symbols/category-outline'
import IconReport from '~icons/material-symbols/flag-outline'
import type { AdminSessionTypes } from '@/domains/auth/adminSession'
import { canVisit, sections } from '@/domains/navigation/spaces'
import QuickAccessCard from '@/shared/components/QuickAccessCard.vue'
defineProps<{ session: AdminSessionTypes; upcoming?: boolean }>()
</script>
