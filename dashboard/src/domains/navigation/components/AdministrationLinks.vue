<template>
  <QuickAccessCard
    :label="sections.suggestions.title"
    :to="sections.suggestions.path"
    :icon="IconRequests"
  />
  <QuickAccessCard
    :label="sections.services.title"
    :to="sections.services.path"
    :icon="IconCatalog"
  />
</template>

<script setup lang="ts">
import IconRequests from '~icons/material-symbols/rate-review-outline'
import IconCatalog from '~icons/material-symbols/category-outline'
import { sections } from '@/domains/navigation/spaces'
import QuickAccessCard from '@/shared/components/QuickAccessCard.vue'
</script>
