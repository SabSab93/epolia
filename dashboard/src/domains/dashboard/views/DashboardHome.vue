<template>
  <div class="flex flex-col gap-epolia-xl">
    <header class="flex flex-wrap items-center justify-between gap-epolia-sm">
      <BaseTitle level="h1">Tableau de bord</BaseTitle>
      <a
        v-if="allows('PROJECT')"
        class="admin-action inline-flex items-center gap-epolia-xs"
        href="https://github.com/users/SabSab93/projects/7/views/2"
      >
        Ouvrir le tableau GitHub <BaseIcon :icon="IconOutward" :size="20" />
      </a>
    </header>
    <p v-if="!hasAccess" role="status">
      Aucune rubrique attribuée. Contactez un administrateur de l’équipe pour obtenir un accès.
    </p>
    <section
      v-else
      aria-labelledby="access-heading"
      class="grid grid-cols-1 gap-epolia-md border-t border-epolia-border pt-epolia-lg"
    >
      <BaseTitle id="access-heading">Accès rapides</BaseTitle>
      <div
        class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,33rem),1fr))] items-start gap-epolia-lg"
      >
        <DashboardSection v-if="canVisit(session, project.path)" :title="project.title">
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
            label="Visites depuis Instagram"
            :to="marketing.path"
            :icon="IconVisits"
          />
          <QuickAccessCard
            :label="sections.campaigns.title"
            :to="sections.campaigns.path"
            :icon="IconCalendar"
          />
        </DashboardSection>
        <DashboardSection
          v-if="allows('STUDENT_RECORDS') || allows('SERVICES')"
          :title="administration.title"
        >
          <AdministrationLinks :session="session" />
        </DashboardSection>
        <DashboardSection v-if="canVisit(session, team.path)" title="Équipe">
          <QuickAccessCard :label="team.title" :to="team.path" :icon="team.icon" />
        </DashboardSection>
        <DashboardSection
          v-if="allows('SERVICES') || allows('REPORTS')"
          class="col-span-full"
          title="À venir"
        >
          <AdministrationLinks :session="session" upcoming />
        </DashboardSection>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import IconSprint from '~icons/material-symbols/calendar-view-week-outline'
import IconDelivery from '~icons/material-symbols/deployed-code-outline'
import IconCalendar from '~icons/material-symbols/edit-calendar-outline'
import IconOutward from '~icons/material-symbols/arrow-outward'
import IconVisits from '~icons/material-symbols/monitoring'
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
  team,
} from '@/domains/navigation/spaces'
import AdministrationLinks from '@/domains/navigation/components/AdministrationLinks.vue'
import DashboardSection from '@/domains/dashboard/components/DashboardSection.vue'
import QuickAccessCard from '@/shared/components/QuickAccessCard.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'

const { session } = defineProps<{ session: AdminSessionTypes }>()
const { allows } = session
const hasAccess = computed(() =>
  spaces.some((space) => space !== home && canVisit(session, space.path)),
)
</script>
