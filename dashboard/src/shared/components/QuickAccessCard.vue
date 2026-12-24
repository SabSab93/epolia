<template>
  <RouterLink :to="to" class="access-card group block min-w-0 rounded-epolia">
    <BaseCard class="h-full min-h-26 justify-center" :class="{ 'access-upcoming': upcoming }">
      <span class="flex items-center gap-epolia-sm">
        <span
          class="inline-flex shrink-0 rounded-epolia bg-epolia-secondary-hover p-epolia-xs text-epolia-primary-active"
        >
          <BaseIcon :icon="icon" :size="24" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block font-semibold leading-snug group-hover:underline">{{ label }}</span>
          <span v-if="upcoming" class="text-epolia-body-small text-epolia-text-secondary"
            >À venir</span
          >
        </span>
        <BaseIcon
          v-if="!upcoming"
          :icon="IconArrow"
          :size="20"
          class="shrink-0 text-epolia-primary"
        />
      </span>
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
.access-card > div {
  padding: var(--spacing-epolia-md);
}
.access-upcoming {
  color: var(--color-epolia-text-secondary);
  border-style: dashed;
}
.access-card:hover > div,
.access-card:focus-visible > div {
  border-color: var(--color-epolia-primary);
}
.access-card:active > div {
  background: var(--color-epolia-secondary-active);
}
</style>
