<template>
  <section class="flex min-w-0 flex-col gap-epolia-sm">
    <BaseTitle level="h3">{{ title }}</BaseTitle>
    <div class="grid flex-1 auto-cols-fr gap-epolia-sm sm:grid-flow-col"><slot /></div>
  </section>
</template>

<script setup lang="ts">
import BaseTitle from '@/shared/components/BaseTitle.vue'

defineProps<{ title: string }>()
</script>
