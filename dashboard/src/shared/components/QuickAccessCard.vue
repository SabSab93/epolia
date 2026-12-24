<template>
  <RouterLink :to="to" class="access-card group block h-full rounded-epolia">
    <BaseCard class="h-full">
      <span class="flex items-center justify-between gap-epolia-xs">
        <span
          class="inline-flex rounded-epolia bg-epolia-secondary-hover p-epolia-xs text-epolia-primary-active"
        >
          <BaseIcon :icon="icon" :size="20" />
        </span>
        <span v-if="upcoming" class="text-epolia-body-small text-epolia-text-secondary"
          >À venir</span
        >
        <BaseIcon v-else :icon="IconArrow" :size="20" class="text-epolia-primary" />
      </span>
      <span class="text-epolia-body font-semibold group-hover:underline">{{ label }}</span>
    </BaseCard>
  </RouterLink>
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import { RouterLink } from 'vue-router'
import IconArrow from '~icons/material-symbols/arrow-forward'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'

defineProps<{ to: string; icon: Component; label: string; upcoming?: boolean }>()
</script>

<style scoped>
.access-card:hover > div,
.access-card:focus-visible > div {
  border-color: var(--color-epolia-primary);
}
.access-card:active > div {
  background: var(--color-epolia-secondary-active);
}
</style>
