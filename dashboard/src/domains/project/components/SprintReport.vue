<template>
  <BaseCard>
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-epolia-sm">
        <BaseTitle>{{
          row.complete
            ? 'Respect de l’échéance'
            : row.beforeStart
              ? 'Avant le démarrage'
              : 'Reste à clôturer'
        }}</BaseTitle>
        <a
          v-if="sheet"
          class="inline-flex items-center min-h-epolia-2xl text-epolia-primary underline"
          :href="sheet.url"
          >Ouvrir la fiche du sprint</a
        >
      </div>
      <p v-if="row.complete && row.scope.length">
        <strong
          >{{ row.groups.after.length + row.groups.open.length }} sur {{ row.scope.length }}</strong
        >
        sans clôture dans les délais selon le périmètre actuel.
      </p>
      <p v-else-if="!row.beforeStart && row.scope.length">
        <strong>{{ row.groups.open.length }} sur {{ row.scope.length }}</strong> encore ouverts. Le
        sprint se termine le {{ formatDay(row.end) }}.
      </p>
      <p v-else-if="!row.scope.length">Aucun ticket de travail à analyser.</p>
      <p v-else>Le sprint n’a pas encore commencé.</p>
    </template>
    <template v-if="row.scope.length">
      <div aria-hidden="true" class="flex h-epolia-sm overflow-hidden rounded-epolia">
        <div
          v-for="group in visible"
          :key="group.id"
          :class="group.color"
          :style="{ width: (100 * row.groups[group.id].length) / row.scope.length + '%' }"
        ></div>
      </div>
      <div
        role="group"
        aria-label="Filtrer les tickets par date de clôture"
        class="flex flex-wrap gap-epolia-xs"
      >
        <button
          v-for="group in visible"
          :key="group.id"
          type="button"
          class="admin-action inline-flex items-center gap-epolia-xs text-left"
          :aria-pressed="period === group.id"
          :class="{ 'admin-action-primary': period === group.id }"
          @click="emit('filter', period === group.id ? '' : group.id)"
        >
          <span
            aria-hidden="true"
            class="size-3 rounded-sm border border-current"
            :class="group.color"
          ></span>
          {{ group.label }} · {{ row.groups[group.id].length }}
        </button>
      </div>
      <p class="text-epolia-text-secondary text-sm">
        Sélectionnez une catégorie pour afficher les tickets. Une réouverture peut changer la
        dernière date de clôture.
      </p>
    </template>
    <p v-if="note" class="border-l-4 border-epolia-accent pl-epolia-sm">
      <strong>Bilan d’origine</strong> · {{ note.summary }}
      <a class="text-epolia-primary underline" :href="note.url">Lire le commentaire</a>
    </p>
    <p v-else-if="row.complete">
      Aucun bilan historique intégré pour cette période. La liste actuelle peut avoir changé depuis
      la fin du sprint.
    </p>
    <details
      v-if="!row.beforeStart && row.scope.length"
      class="border-t border-epolia-border"
      @toggle="notice = ''"
    >
      <summary class="cursor-pointer py-epolia-sm font-semibold">
        Préparer le {{ row.complete ? 'bilan de fin de sprint' : 'point provisoire' }} pour GitHub
      </summary>
      <textarea
        ref="draft"
        readonly
        class="admin-field w-full"
        aria-label="Texte pour le commentaire GitHub"
        :value="report"
        rows="8"
      ></textarea>
      <div class="flex flex-wrap items-center gap-epolia-sm">
        <button type="button" class="admin-action" @click="copy">Copier le texte</button>
        <span role="status">{{
          notice || 'Aucun commentaire ne sera publié automatiquement.'
        }}</span>
      </div>
    </details>
  </BaseCard>
</template>
<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
import { formatDay } from '@/domains/project/composables/useProjectBoard'
import { groups, observation, sprintReport } from '@/domains/project/report'
import type { SprintSummary, Timing } from '@/domains/project/metrics'
const { row, asOf, period } = defineProps<{
  row: SprintSummary
  asOf: string
  period: Timing | ''
}>()
const emit = defineEmits<{ filter: [value: Timing | ''] }>()
const sheet = computed(() =>
  row.tickets.find((t) => t.status === 'Sprint' || /^\[Sprint\] |^Sprint \d+ — /.test(t.title)),
)
const note = computed(() => observation(row))

const visible = computed(() => groups.filter((group) => row.complete || group.id !== 'after'))
const notice = ref('')
const draft = useTemplateRef('draft')
const report = computed(() => sprintReport(row, asOf))
watch(report, () => {
  notice.value = ''
})
async function copy() {
  try {
    await globalThis.navigator.clipboard.writeText(report.value)
    notice.value = 'Texte copié. Relisez-le avant de le publier.'
  } catch {
    draft.value?.focus()
    draft.value?.select()
    notice.value = 'Texte sélectionné. Copiez-le au clavier.'
  }
}
</script>
