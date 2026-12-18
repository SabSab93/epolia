<template>
  <div class="grid min-w-0 grid-cols-1 gap-epolia-lg">
    <header class="flex flex-wrap items-center justify-between gap-epolia-md">
      <BaseTitle level="h1">{{ marketing.title }}</BaseTitle>
      <RouterLink class="admin-action inline-flex items-center" :to="sections.campaigns.path">
        {{ sections.campaigns.title }}
      </RouterLink>
    </header>
    <BaseCard>
      <template #header>
        <BaseTitle>Visites depuis Instagram</BaseTitle>
        <p class="text-epolia-text-secondary">Campagne · {{ campaign }}</p>
      </template>
      <div class="grid grid-cols-1 gap-epolia-md lg:grid-cols-3">
        <label class="grid min-w-0 gap-epolia-xs font-semibold"
          >Période
          <select v-model="period" class="admin-field">
            <option value="7">7 derniers jours</option>
            <option value="30">30 derniers jours</option>
            <option value="custom">Dates personnalisées</option>
          </select>
        </label>
        <template v-if="custom">
          <label class="grid min-w-0 gap-epolia-xs font-semibold"
            >Date de début
            <input
              v-model="start"
              type="date"
              class="admin-field"
              required
              :aria-describedby="error ? 'date-error' : undefined"
            />
          </label>
          <label class="grid min-w-0 gap-epolia-xs font-semibold"
            >Date de fin
            <input
              v-model="end"
              type="date"
              class="admin-field"
              required
              :min="start"
              :aria-invalid="!!end && !!start && !!error"
              :aria-describedby="error ? 'date-error' : undefined"
            />
          </label>
        </template>
      </div>
      <div role="status">
        <p v-if="error" id="date-error" class="admin-error">{{ error }}</p>
        <dl class="my-epolia-md grid gap-epolia-md lg:grid-cols-3">
          <div>
            <dt>Total des visites</dt>
            <dd class="text-epolia-primary text-epolia-title-md font-bold">
              {{ summary?.total ?? 'Indisponible' }}
            </dd>
          </div>
          <div>
            <dt>Source</dt>
            <dd class="font-semibold">Google Analytics 4</dd>
          </div>
          <div>
            <dt>Dernier relevé</dt>
            <dd class="font-semibold">{{ summary?.collectedAt ?? 'Indisponible' }}</dd>
          </div>
        </dl>
      </div>
      <ol v-if="summary" class="grid gap-epolia-xs tabular-nums" aria-label="Visites par jour">
        <li v-for="bar in summary.bars" :key="bar.date" class="flex items-center gap-epolia-xs">
          <time :datetime="bar.date">{{ bar.label }}</time>
          <div aria-hidden="true" class="flex-1 rounded-epolia bg-epolia-canvas">
            <div
              class="h-epolia-sm rounded-epolia bg-epolia-primary"
              :style="{ width: bar.width }"
            ></div>
          </div>
          <strong>{{ bar.value }}</strong>
        </li>
      </ol>
    </BaseCard>
  </div>
</template>
<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { campaign, useInstagramReport } from '@/domains/marketing/composables/useInstagramReport'
import type { IInstagramReportDto } from '@/domains/marketing/models/dtos/instagramReport.dto'
import { marketing, sections } from '@/domains/navigation/spaces'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const props = defineProps<{ report?: IInstagramReportDto }>()
const { period, custom, start, end, error, summary } = useInstagramReport(() => props.report)
</script>
