<template>
  <section class="grid min-w-0 content-start gap-epolia-sm">
    <h3 class="font-semibold">{{ label }}</h3>
    <ol class="grid gap-epolia-xs text-epolia-body-small tabular-nums">
      <li
        v-for="row in rows"
        :key="row.title"
        :aria-current="row.title === choice ? 'true' : undefined"
        class="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-x-epolia-sm gap-y-epolia-2xs"
        :class="{ 'font-bold': row.title === choice }"
      >
        <span>{{ row.title }}{{ row.current ? ' · en cours' : '' }}</span>
        <span v-if="row.future">À venir</span>
        <span v-else-if="row.value === null">
          <span aria-hidden="true">—</span><span class="sr-only">Indisponible</span>
        </span>
        <span v-else>{{ format(row.value) }} {{ unit }}</span>
        <div
          aria-hidden="true"
          class="col-span-2 h-epolia-sm rounded-epolia bg-epolia-secondary-active"
        >
          <div
            v-if="row.value !== null"
            class="h-full rounded-epolia"
            :class="row.title === choice ? 'bg-epolia-primary' : 'bg-epolia-text-secondary'"
            :style="{ width: (100 * row.value) / maximum + '%' }"
          ></div>
        </div>
      </li>
    </ol>
  </section>
</template>
<script setup lang="ts">
import { computed } from 'vue'
const {
  rows,
  choice,
  label,
  unit = '',
} = defineProps<{
  rows: { title: string; current: boolean; future: boolean; value: number | null }[]
  choice: string
  label: string
  unit?: string
}>()
const maximum = computed(() =>
  unit === '%' ? 100 : Math.max(0.001, ...rows.map((r) => r.value ?? 0)),
)
function format(value: number) {
  return value > 0 && value < 0.01
    ? '< 0,01'
    : value.toLocaleString('fr-FR', { maximumFractionDigits: 2 })
}
</script>
