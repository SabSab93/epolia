<template>
  <div
    class="flex min-w-0 flex-col gap-epolia-md rounded-epolia border border-epolia-border bg-epolia-surface p-epolia-md text-epolia-body text-epolia-text wrap-anywhere lg:p-epolia-lg"
  >
    <div v-if="$slots.header" class="grid min-w-0 grid-cols-1 gap-epolia-xs">
      <slot name="header" />
    </div>
    <div v-if="$slots.default" class="grid min-w-0 grid-cols-1 gap-epolia-xs"><slot /></div>
    <div
      v-if="$slots.actions"
      class="mt-auto flex min-w-0 flex-wrap items-center gap-epolia-xs border-t border-epolia-border"
    >
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { VNodeChild } from 'vue'

defineSlots<{
  header?(): VNodeChild
  default?(): VNodeChild
  actions?(): VNodeChild
}>()
</script>
