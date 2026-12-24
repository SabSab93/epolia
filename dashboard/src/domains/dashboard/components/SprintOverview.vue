<template>
  <section
    aria-labelledby="sprint-title"
    class="relative isolate overflow-hidden rounded-epolia border border-epolia-border bg-epolia-secondary-hover"
  >
    <div
      aria-hidden="true"
      class="sprint-pattern pointer-events-none absolute inset-y-0 right-0 hidden w-1/3 sm:block"
    ></div>
    <div
      class="relative flex flex-col items-start gap-epolia-xs p-epolia-lg sm:w-2/3 sm:px-epolia-xl"
    >
      <p
        class="flex items-center gap-epolia-xs text-epolia-body-small font-semibold text-epolia-primary-active"
      >
        <BaseIcon :icon="IconFlag" :size="20" />Exemple de sprint
      </p>
      <BaseTitle id="sprint-title">{{ sprint.name }} · {{ sprint.objective }}</BaseTitle>
      <p class="flex flex-wrap items-center gap-epolia-xs text-epolia-body-small">
        <BaseIcon :icon="IconCalendar" :size="20" />{{ sprint.period ?? 'Indisponible' }}
      </p>
      <TicketReference :source="sprint.source" />
    </div>
  </section>
</template>

<script setup lang="ts">
import IconCalendar from '~icons/material-symbols/calendar-month-outline'
import IconFlag from '~icons/material-symbols/flag-outline'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
import TicketReference from '@/domains/dashboard/components/TicketReference.vue'
import type { IDemoSprint } from '@/domains/dashboard/models/dashboard'

defineProps<{ sprint: IDemoSprint }>()
</script>

<style scoped>
/* Motif abstrait du bandeau. Son retrait sur mobile réserve la largeur au texte. */
.sprint-pattern {
  background:
    radial-gradient(circle at 82% 60%, var(--color-epolia-accent) 0 0.72rem, transparent 0.77rem),
    repeating-radial-gradient(
      circle at 102% 110%,
      transparent 0 1.15rem,
      var(--color-epolia-primary) 1.18rem 1.24rem,
      transparent 1.27rem 1.75rem
    );
}
</style>
