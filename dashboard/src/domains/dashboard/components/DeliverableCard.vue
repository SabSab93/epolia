<template>
  <BaseCard class="h-full">
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-epolia-xs text-epolia-body-small">
        <span
          class="inline-flex items-center gap-epolia-xs font-semibold text-epolia-text-secondary"
        >
          <BaseIcon :icon="item.domain === 'Développement' ? IconCode : IconMarketing" :size="20" />
          {{ item.domain }}
        </span>
        <span
          class="rounded-full px-epolia-sm py-epolia-2xs font-semibold"
          :class="
            item.status === 'À valider'
              ? 'bg-epolia-apricot text-epolia-text'
              : 'bg-epolia-secondary-active text-epolia-primary-active'
          "
        >
          {{ item.status ?? 'Indisponible' }}
        </span>
      </div>
    </template>
    <BaseTitle level="h3">{{ item.title }}</BaseTitle>
    <dl class="flex flex-wrap gap-x-epolia-xs text-epolia-body-small">
      <template v-if="item.domain === 'Développement'">
        <dt class="text-epolia-text-secondary">Sprint d’engagement</dt>
        <dd class="font-semibold">{{ item.committedSprint ?? 'Indisponible' }}</dd>
      </template>
      <template v-else>
        <dt class="text-epolia-text-secondary">Échéance</dt>
        <dd class="font-semibold">{{ item.dueDate ?? 'Indisponible' }}</dd>
      </template>
    </dl>
    <template #actions><TicketReference :source="item.source" /></template>
  </BaseCard>
</template>

<script setup lang="ts">
import IconCode from '~icons/material-symbols/code-rounded'
import IconMarketing from '~icons/material-symbols/campaign-outline'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import TicketReference from '@/domains/dashboard/components/TicketReference.vue'
import type { IDemoDeliverable } from '@/domains/dashboard/models/dashboard'

defineProps<{ item: IDemoDeliverable }>()
</script>
