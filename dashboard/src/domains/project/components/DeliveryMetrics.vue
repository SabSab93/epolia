<template>
  <div class="flex flex-wrap items-center justify-between gap-epolia-sm">
    <BaseTitle>Livraisons · {{ sprint.title }}</BaseTitle>
    <label class="flex flex-wrap items-center gap-epolia-xs font-semibold"
      >Application
      <select v-model="service" class="admin-field w-auto">
        <option v-for="name in services" :key="name">{{ name }}</option>
      </select>
    </label>
  </div>
  <BaseCard>
    <template #header>
      <BaseTitle>Activité GitHub · {{ service }}</BaseTitle>
      <p v-if="!board.merges?.[service]" role="status">
        Historique des fusions indisponible pour cette application.
      </p>
      <p v-else>
        Les barres comptent les PR fusionnées et le délai médian entre leur ouverture et leur
        fusion. Une fusion ne garantit pas une mise en ligne.
      </p>
    </template>
    <div v-if="board.merges?.[service]" class="grid grid-cols-1 gap-epolia-lg lg:grid-cols-2">
      <MetricSeries
        label="PR fusionnées"
        :choice="sprint.title"
        :rows="series((item) => item.merges.count)"
      />
      <MetricSeries
        label="Délai médian de fusion"
        unit="h"
        :choice="sprint.title"
        :rows="series((item) => item.merges.hours)"
      />
    </div>
    <p v-if="board.merges?.[service]" class="text-sm text-epolia-text-secondary">
      Un tiret indique qu’aucune durée n’est mesurable. Les PR sont regroupées par date de fusion.
      Le délai inclut les jours non travaillés.
    </p>
  </BaseCard>
  <BaseCard>
    <template #header>
      <BaseTitle>DORA · Production {{ service }}</BaseTitle>
      <p v-if="!values.days" role="status">Période à venir.</p>
      <p
        v-else-if="values.count === null"
        role="status"
        class="rounded-epolia bg-epolia-apricot p-epolia-sm"
      >
        <template v-if="service === 'Admin' && board.adminHistoryUnavailable">
          Lecture des déploiements GitHub Actions impossible. Réessaie avec Actualiser.
        </template>
        <template v-else>
          Aucun journal de production vérifié pour cette période. La DEV, la PP et les simulations
          sont exclues.
        </template>
      </p>
      <p v-else role="status">
        {{ values.count }}
        {{ values.count === 1 ? 'mise' : 'mises' }} en production sur {{ values.days }}
        {{ values.days === 1 ? 'jour' : 'jours' }} au {{ formatStamp(log.asOf) }} (Paris).
      </p>
      <p v-if="releases.length">
        GitHub Actions · {{ releases.length }} sur {{ values.count }}
        <span v-if="releases.length !== values.count">
          · Complément issu du journal de production</span
        >
      </p>
      <ul v-if="releases.length" class="flex flex-wrap gap-epolia-md">
        <li v-for="release in releases" :key="release.id">
          <a
            :href="'https://github.com/SabSab93/epolia/actions/runs/' + release.id"
            class="inline-flex min-h-epolia-2xl items-center text-epolia-primary underline"
            >{{ release.tag }} · {{ formatStamp(release.deployedAt) }}</a
          >
        </li>
      </ul>
      <p
        v-if="releases.length && values.failure === null"
        class="text-sm text-epolia-text-secondary"
      >
        Les indicateurs liés aux incidents nécessitent un suivi des pannes et des rétablissements.
      </p>
    </template>
    <template v-if="hasData">
      <label class="grid gap-epolia-xs font-semibold"
        >Indicateur à comparer
        <select v-model="key" class="admin-field w-full">
          <option v-for="metric in metrics" :key="metric.key" :value="metric.key">
            {{ metric.name }}
          </option>
        </select>
      </label>
      <MetricSeries
        :choice="sprint.title"
        :rows="series((item) => item.dora[key])"
        :label="selected.name"
        :unit="selected.unit"
      />
      <p class="text-sm text-epolia-text-secondary">Un tiret indique une mesure indisponible.</p>
    </template>
    <details :open="values.count !== null">
      <summary class="cursor-pointer py-epolia-sm font-semibold">
        Les cinq indicateurs de production
      </summary>
      <dl class="grid gap-epolia-md">
        <div
          v-for="metric in metrics"
          :key="metric.key"
          class="flex flex-wrap items-center justify-between gap-epolia-xs border-b border-epolia-border pb-epolia-sm"
        >
          <dt class="grid min-w-0 flex-[1_1_18rem]">
            <strong>{{ metric.name }}</strong
            ><span class="text-epolia-text-secondary">{{ metric.label }}</span>
          </dt>
          <dd v-if="values.count !== null" class="font-semibold tabular-nums text-epolia-primary">
            {{ format(values[metric.key], metric.unit) }}
          </dd>
        </div>
      </dl>
    </details>
    <template #actions
      ><a
        href="https://dora.dev/guides/dora-metrics/"
        class="inline-flex min-h-epolia-2xl items-center text-epolia-primary underline"
        >Consulter les définitions DORA</a
      ></template
    >
  </BaseCard>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  day,
  lastDay,
  dora,
  mergeStats,
  productionLog,
  type IProjectDto,
  type ISprintDto,
  type ServiceTypes,
} from '@/domains/project/metrics'
import { services } from '@/domains/project/models/project.models'
import { formatStamp } from '@/domains/project/composables/useProjectBoard'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
import MetricSeries from '@/domains/project/components/MetricSeries.vue'
const { sprint, board } = defineProps<{ sprint: ISprintDto; board: IProjectDto }>()
const service = ref<ServiceTypes>('Admin')
const log = computed(() => productionLog(sprint, service.value, board.asOf))
const releases = computed(() => log.value.prod.filter((event) => event.tag).toReversed())
const rows = computed(() =>
  board.sprints.map((period) => {
    const now = day(board.asOf)
    return {
      title: period.title,
      current: now >= period.startDate && now <= lastDay(period),
      future: now < period.startDate,
      merges: mergeStats(board, period, service.value),
      dora: dora(period, service.value, board.asOf),
    }
  }),
)
const values = computed(() => dora(sprint, service.value, board.asOf))
const hasData = computed(() => rows.value.some((row) => row.dora.count !== null))
function series(get: (item: (typeof rows.value)[number]) => number | null) {
  return rows.value.map((row) => ({
    title: row.title,
    current: row.current,
    future: row.future,
    value: get(row),
  }))
}
function format(value: number | null, unit: string) {
  return value === null
    ? 'Indisponible'
    : value.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' ' + unit
}
const metrics = [
  {
    name: 'Fréquence de déploiement',
    label: 'Nombre moyen de mises en production par semaine.',
    key: 'frequency',
    unit: '/ semaine',
  },
  {
    name: 'Délai de livraison',
    label: 'Temps médian entre un commit et sa mise en production.',
    key: 'lead',
    unit: 'h',
  },
  {
    name: 'Temps de rétablissement',
    label: 'Temps médian pour rétablir le service après un déploiement en échec.',
    key: 'recovery',
    unit: 'h',
  },
  {
    name: 'Taux d’échec',
    label: 'Part des déploiements qui ont exigé une intervention immédiate.',
    key: 'failure',
    unit: '%',
  },
  {
    name: 'Déploiements correctifs',
    label: 'Part des déploiements imprévus provoqués par un incident.',
    key: 'rework',
    unit: '%',
  },
] as const
const key = ref<(typeof metrics)[number]['key']>('frequency')
const selected = computed(() => metrics.find((m) => m.key === key.value) ?? metrics[0])
</script>
