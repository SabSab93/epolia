<template>
  <BaseCard>
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-epolia-sm">
        <BaseTitle>Livraisons en production</BaseTitle>
        <label class="flex items-center gap-epolia-xs"
          >Application
          <select v-model="service" class="admin-field w-auto">
            <option v-for="name in services" :key="name">{{ name }}</option>
          </select>
        </label>
      </div>
      <div role="status">
        <p v-if="!values.days">Période à venir.</p>
        <p v-else-if="values.count === null && !sprint.production" class="admin-error">
          PROD simulée. Aucune mesure de production disponible pour {{ service }}.
        </p>
        <p v-else-if="values.count === null" class="admin-error">
          Journal de production indisponible pour {{ service }}.
        </p>
        <p v-else>
          Journal de production · {{ service }} · {{ values.count }} déploiement(s) sur
          {{ values.days }} jours observés
        </p>
      </div>
    </template>
    <dl class="grid gap-epolia-md">
      <div
        v-for="metric in metrics"
        :key="metric.name"
        class="flex flex-wrap items-center justify-between gap-epolia-xs border-b border-epolia-border pb-epolia-sm"
      >
        <dt class="grid min-w-0 flex-[1_1_18rem]">
          <strong>{{ metric.name }}</strong
          ><span class="text-epolia-text-secondary">{{ metric.label }}</span>
        </dt>
        <dd class="font-semibold tabular-nums text-epolia-primary">
          {{
            metric.value === null
              ? 'Indisponible'
              : metric.value.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) +
                ' ' +
                metric.unit
          }}
        </dd>
      </div>
    </dl>
    <p class="mt-epolia-sm">
      Les essais, la DEV et la PP sont exclus. Ces indicateurs décrivent le service et ses mises en
      ligne.
    </p>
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
import { dora, services, type ServiceTypes, type ISprintDto } from '@/domains/project/metrics'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
const props = defineProps<{ sprint: ISprintDto; asOf: string }>()
const service = ref<ServiceTypes>('Front')
const values = computed(() => dora(props.sprint, service.value, props.asOf))
const metrics = computed(() => [
  {
    name: 'Fréquence de déploiement',
    label: 'Nombre moyen de mises en production par semaine.',
    value: values.value.frequency,
    unit: '/ semaine',
  },
  {
    name: 'Délai de livraison',
    label: 'Temps médian entre un commit et sa mise en production.',
    value: values.value.lead,
    unit: 'h',
  },
  {
    name: 'Temps de rétablissement',
    label: 'Temps médian pour rétablir le service après un déploiement en échec.',
    value: values.value.recovery,
    unit: 'h',
  },
  {
    name: 'Taux d’échec',
    label: 'Part des déploiements qui ont exigé une intervention immédiate.',
    value: values.value.failure,
    unit: '%',
  },
  {
    name: 'Déploiements correctifs',
    label: 'Part des déploiements imprévus provoqués par un incident.',
    value: values.value.rework,
    unit: '%',
  },
])
</script>
