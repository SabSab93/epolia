<template>
  <div class="grid min-w-0 grid-cols-1 gap-epolia-lg">
    <header class="flex flex-wrap items-center justify-between gap-epolia-md">
      <BaseTitle level="h1">{{
        deliveries ? sections.deliveries.title : sections.sprints.title
      }}</BaseTitle>
      <RouterLink class="admin-action inline-flex items-center" :to="other.path">{{
        other.title
      }}</RouterLink>
    </header>
    <div class="flex flex-wrap items-end gap-epolia-md">
      <label v-if="board" class="grid min-w-0 flex-[1_1_12rem] gap-epolia-xs font-semibold"
        >Sprint d’engagement
        <select v-model="choice" class="admin-field">
          <option v-for="s in board.sprints" :key="s.title" :value="s.title">{{ s.title }}</option>
        </select>
      </label>
      <div v-if="board && active" class="flex-[3_1_16rem]">
        <strong>Du {{ formatDay(active.sprint.startDate) }} au {{ formatDay(active.end) }}</strong>
        <p class="text-epolia-text-secondary">
          {{
            board.stale
              ? 'Relevé de secours'
              : board.source === 'github'
                ? 'GitHub'
                : 'Relevé GitHub manuel'
          }}
          · <time :datetime="board.asOf">{{ formatStamp(board.asOf) }}</time> (Paris)
        </p>
        <p
          v-if="board.source === 'github' || board.stale"
          class="text-sm text-epolia-text-secondary"
        >
          Vérification automatique toutes les 5 minutes lorsque cet onglet est visible.
        </p>
      </div>
      <button class="admin-action" :disabled="loading" @click="refresh">
        {{ loading ? 'Chargement…' : error ? 'Réessayer' : 'Actualiser' }}
      </button>
    </div>
    <p v-if="error || board?.stale" role="alert" class="admin-error">
      {{ error || 'Lecture GitHub impossible. Le dernier relevé disponible reste affiché.' }}
    </p>
    <p v-if="board && sprintNotice" role="status">{{ sprintNotice }}</p>
    <template v-if="active && board">
      <DeliveryMetrics v-if="deliveries" :as-of="board.asOf" :sprint="active.sprint" />
      <template v-else>
        <div class="grid grid-cols-1 gap-epolia-md xl:grid-cols-2">
          <BaseCard>
            <template #header>
              <BaseTitle>Avancement · {{ choice }}</BaseTitle>
              <p>État au moment du relevé</p>
            </template>
            <p class="text-epolia-title-lg font-bold tabular-nums text-epolia-primary">
              {{ active.done.length }}
              <span class="text-epolia-text-secondary">/ {{ active.scope.length }}</span>
            </p>
            <p>Tickets de travail au statut Done</p>
            <div
              aria-hidden="true"
              class="my-epolia-xs h-epolia-sm overflow-hidden rounded-epolia bg-epolia-secondary-active"
            >
              <div
                class="h-full rounded-epolia bg-epolia-primary"
                :style="{ width: (100 * active.done.length) / (active.scope.length || 1) + '%' }"
              ></div>
            </div>
            <p>
              {{ active.tickets.length }} cartes au total. Les fiches de sprint et les parents sont
              exclus du calcul.
            </p>
            <p v-if="active.sprint.commitment">
              Ajouts hors engagement initial · {{ active.added.length }}
            </p>
            <p v-else>Créés après le premier jour du sprint · {{ active.added.length }}</p>
          </BaseCard>
          <BaseCard>
            <template #header>
              <BaseTitle>Clôtures par période</BaseTitle>
              <p>Tous sprints d’origine confondus</p>
            </template>
            <ol class="grid gap-epolia-xs">
              <li
                v-for="row in history"
                :key="row.sprint.title"
                :aria-current="row.sprint.title === choice ? 'true' : undefined"
                class="flex min-w-0 flex-wrap items-center gap-epolia-xs tabular-nums"
                :class="{ 'font-bold': row.sprint.title === choice }"
              >
                <span
                  >{{ row.sprint.title
                  }}{{ row.complete || row.beforeStart ? '' : ' · en cours' }}</span
                >
                <div
                  class="min-w-0 flex-1 rounded-epolia bg-epolia-secondary-active"
                  aria-hidden="true"
                >
                  <div
                    class="h-epolia-sm rounded-epolia"
                    :class="row.sprint.title === choice ? 'bg-epolia-primary' : 'bg-epolia-rail'"
                    :style="{ width: (100 * row.closed.length) / maximum + '%' }"
                  ></div>
                </div>
                <span>{{ row.beforeStart ? 'À venir' : row.closed.length }}</span>
              </li>
            </ol>
            <p class="mt-epolia-xs text-epolia-text-secondary">
              Dernière clôture GitHub des tickets Done.
              <span v-if="active.late.length"
                >Dont {{ active.late.length }} de sprints précédents sur la période choisie.</span
              >
            </p>
          </BaseCard>
        </div>
        <details class="rounded-epolia border border-epolia-border bg-epolia-surface px-epolia-md">
          <summary class="cursor-pointer py-epolia-md font-semibold">
            Débit, engagement et vélocité de l’équipe
          </summary>
          <dl class="grid gap-epolia-md pb-epolia-md lg:grid-cols-3">
            <div>
              <dt>Tickets acceptés sur la période</dt>
              <dd class="font-bold">{{ active.throughput ?? 'Indisponible' }}</dd>
              <dd v-if="active.throughput === null">Dates d’acceptation manquantes.</dd>
            </div>
            <div>
              <dt>Engagement initial tenu</dt>
              <dd class="font-bold">
                {{ active.commitment === null ? 'Indisponible' : active.commitment + ' %' }}
              </dd>
              <dd v-if="active.commitment === null">Liste initiale ou validations manquantes.</dd>
            </div>
            <div>
              <dt>Vélocité en points acceptés</dt>
              <dd class="font-bold">{{ active.velocity ?? 'Indisponible' }}</dd>
              <dd v-if="active.velocity === null">Points ou validations manquants.</dd>
            </div>
          </dl>
          <p class="pb-epolia-md">
            Le débit et les points incluent les tickets acceptés pendant la période, même engagés
            auparavant. L’engagement compare les tickets acceptés à la liste prévue au départ.
          </p>
        </details>
        <BaseCard>
          <template #header>
            <BaseTitle>Tickets · {{ choice }}</BaseTitle>
            <div v-if="active.tickets.length" class="grid grid-cols-1 gap-epolia-sm md:grid-cols-3">
              <label class="grid min-w-0 gap-epolia-xs font-semibold md:col-span-2"
                >Rechercher
                <input
                  v-model="query"
                  type="search"
                  class="admin-field"
                  placeholder="Titre, dépôt ou numéro"
                />
              </label>
              <label class="grid min-w-0 gap-epolia-xs font-semibold"
                >Statut
                <select v-model="status" class="admin-field">
                  <option value="">Tous les statuts</option>
                  <option v-for="name in statuses" :key="name">{{ name }}</option>
                </select>
              </label>
            </div>
            <p role="status">
              <span class="sr-only">{{ choice }} · </span>
              {{
                !active.tickets.length
                  ? 'Aucun ticket dans ce sprint.'
                  : !filtered.length
                    ? 'Aucun résultat pour ces filtres.'
                    : filtered.length + ' sur ' + active.tickets.length
              }}
            </p>
          </template>
          <ul class="grid min-w-0 grid-cols-1 divide-y divide-epolia-border">
            <li v-for="ticket in filtered" :key="ticket.id">
              <a
                :href="ticket.url"
                class="flex min-h-epolia-2xl flex-wrap items-center justify-between gap-epolia-sm py-epolia-sm hover:underline"
              >
                <span class="grid min-w-0 flex-[1_1_23rem] gap-epolia-2xs">
                  <span class="text-sm text-epolia-text-secondary"
                    >{{ reference(ticket) }} · {{ ticket.sprint
                    }}{{ ticket.parent ? ' · Parent' : '' }}</span
                  >
                  <strong class="text-epolia-primary underline underline-offset-2">{{
                    ticket.title
                  }}</strong>
                </span>
                <span
                  class="rounded-epolia px-epolia-xs py-epolia-2xs text-sm font-semibold"
                  :class="
                    ticket.status === 'Done' ? 'bg-epolia-secondary-active' : 'bg-epolia-apricot'
                  "
                  >{{ ticket.status || 'Indisponible' }}</span
                >
              </a>
            </li>
          </ul>
        </BaseCard>
      </template>
      <p v-if="board.source === 'snapshot' && !board.stale" class="text-epolia-text-secondary">
        Actualiser recharge le dernier relevé publié. La synchronisation automatique avec GitHub est
        en attente.
      </p>
    </template>
    <RouterLink to="/" class="admin-action inline-flex w-fit items-center"
      >Retour au tableau de bord</RouterLink
    >
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { AdminSessionTypes } from '@/domains/auth/adminSession'
import { sections } from '@/domains/navigation/spaces'
import {
  useProjectBoard,
  formatDay,
  formatStamp,
} from '@/domains/project/composables/useProjectBoard'
import { reference } from '@/domains/project/metrics'
import DeliveryMetrics from '@/domains/project/components/DeliveryMetrics.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
const props = defineProps<{ session: AdminSessionTypes; deliveries: boolean }>()
const other = computed(() => (props.deliveries ? sections.sprints : sections.deliveries))
const {
  board,
  history,
  choice,
  status,
  statuses,
  query,
  filtered,
  maximum,
  active,
  loading,
  error,
  sprintNotice,
  refresh,
} = useProjectBoard(props.session)
</script>
