<template>
  <div class="flex flex-col gap-epolia-xl">
    <header class="flex flex-wrap items-center justify-between gap-epolia-sm">
      <BaseTitle level="h1">Tableau de bord</BaseTitle>
      <span
        v-if="allows('PROJECT')"
        class="inline-flex items-center gap-epolia-xs rounded-full border border-epolia-border bg-epolia-surface px-epolia-sm py-epolia-2xs text-epolia-body-small font-semibold"
      >
        <span aria-hidden="true" class="size-2 rounded-full bg-epolia-accent"></span>Données de
        démonstration
      </span>
    </header>
    <SprintOverview v-if="allows('PROJECT')" :sprint="sprint" />
    <section
      v-if="allows('PROJECT')"
      aria-labelledby="deliverables-heading"
      class="grid gap-epolia-md"
    >
      <BaseTitle id="deliverables-heading">Livrables du sprint</BaseTitle>
      <div class="grid gap-epolia-md md:grid-cols-2">
        <DeliverableCard v-for="item in visibleDeliverables" :key="item.domain" :item="item" />
      </div>
    </section>
    <p v-if="!hasAccess" role="status">
      Aucune rubrique attribuée. Contactez un administrateur de l’équipe pour obtenir un accès.
    </p>
    <section
      v-else
      aria-labelledby="access-heading"
      class="grid gap-epolia-md border-t border-epolia-border pt-epolia-lg"
    >
      <BaseTitle id="access-heading">Accès rapides</BaseTitle>
      <div class="grid gap-epolia-lg sm:grid-cols-2 xl:grid-cols-4">
        <DashboardSection
          v-if="canVisit(session, project.path)"
          :title="project.title"
          class="sm:col-span-2"
        >
          <QuickAccessCard
            :label="sections.sprints.title"
            :to="sections.sprints.path"
            :icon="IconSprint"
          />
          <QuickAccessCard
            :label="sections.deliveries.title"
            :to="sections.deliveries.path"
            :icon="IconDelivery"
          />
        </DashboardSection>
        <DashboardSection v-if="canVisit(session, marketing.path)" :title="marketing.title">
          <QuickAccessCard
            :label="sections.campaigns.title"
            :to="sections.campaigns.path"
            :icon="IconCalendar"
          />
        </DashboardSection>
        <DashboardSection
          v-if="canVisit(session, administration.path)"
          :title="administration.title"
        >
          <AdministrationLinks :session="session" />
        </DashboardSection>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import IconSprint from '~icons/material-symbols/calendar-view-week-outline'
import IconDelivery from '~icons/material-symbols/deployed-code-outline'
import IconCalendar from '~icons/material-symbols/edit-calendar-outline'
import { computed } from 'vue'
import type { AdminSessionTypes } from '@/domains/auth/adminSession'
import {
  administration,
  canVisit,
  home,
  marketing,
  project,
  sections,
  spaces,
} from '@/domains/navigation/spaces'
import AdministrationLinks from '@/domains/navigation/components/AdministrationLinks.vue'
import { sprint, deliverables } from '@/domains/dashboard/demo'
import SprintOverview from '@/domains/dashboard/components/SprintOverview.vue'
import DeliverableCard from '@/domains/dashboard/components/DeliverableCard.vue'
import DashboardSection from '@/domains/dashboard/components/DashboardSection.vue'
import QuickAccessCard from '@/shared/components/QuickAccessCard.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const { session } = defineProps<{ session: AdminSessionTypes }>()
const { allows } = session
const hasAccess = computed(() =>
  spaces.some((space) => space !== home && canVisit(session, space.path)),
)
const visibleDeliverables = computed(() =>
  deliverables.filter((item) => item.domain !== 'Marketing' || allows('MARKETING')),
)
</script>
