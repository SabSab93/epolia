<template>
  <a
    v-if="source"
    :href="source.url"
    class="inline-flex min-h-epolia-2xl max-w-full flex-wrap items-center gap-epolia-xs rounded-epolia text-epolia-body-small font-semibold text-epolia-primary hover:underline"
  >
    {{ source.tool }} · {{ source.ticket }}<BaseIcon :icon="IconOutward" :size="20" />
  </a>
  <p v-else class="text-epolia-body-small text-epolia-text-secondary">Source · Indisponible</p>
</template>

<script setup lang="ts">
import IconOutward from '~icons/material-symbols/arrow-outward'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import type { ITicketReference } from '@/domains/dashboard/models/dashboard'

defineProps<{ source: ITicketReference | null }>()
</script>
