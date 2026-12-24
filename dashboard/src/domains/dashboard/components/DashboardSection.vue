<template>
  <section class="flex min-w-0 flex-col gap-epolia-sm">
    <BaseTitle level="h3">{{ title }}</BaseTitle>
    <div class="grid flex-1 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-epolia-sm">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
import BaseTitle from '@/shared/components/BaseTitle.vue'

defineProps<{ title: string }>()
</script>
