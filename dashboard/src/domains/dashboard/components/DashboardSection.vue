<template>
  <section class="flex min-w-0 flex-col gap-epolia-sm">
    <BaseTitle level="h3">{{ title }}</BaseTitle>
    <div class="admin-access-grid">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
import BaseTitle from '@/shared/components/BaseTitle.vue'

defineProps<{ title: string }>()
</script>
