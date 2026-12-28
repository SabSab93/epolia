<template>
  <div class="grid gap-epolia-lg">
    <RouterLink
      to="/administration"
      class="inline-flex min-h-epolia-2xl w-fit items-center gap-epolia-xs rounded-epolia font-semibold text-epolia-primary hover:underline"
    >
      <BaseIcon :icon="IconBack" :size="20" />Retour à l’administration
    </RouterLink>
    <header class="flex flex-wrap items-center justify-between gap-epolia-md">
      <BaseTitle level="h1">{{ sections.suggestions.title }}</BaseTitle>
    </header>

    <section class="grid gap-epolia-md" aria-labelledby="moderation-queue-heading">
      <div class="flex flex-wrap gap-epolia-xs" role="group" aria-label="File de modération">
        <button
          type="button"
          class="admin-action"
          :aria-pressed="queue === 'review'"
          :disabled="loading || !!savingId"
          @click="switchQueue('review')"
        >
          À examiner
        </button>
        <button
          type="button"
          class="admin-action"
          :aria-pressed="queue === 'email'"
          :disabled="loading || !!savingId"
          @click="switchQueue('email')"
        >
          E-mails en attente
        </button>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-epolia-xs">
        <h2
          id="moderation-queue-heading"
          ref="queue-heading"
          tabindex="-1"
          class="font-epolia-heading text-epolia-title-md font-bold"
        >
          {{ queue === 'review' ? 'Demandes à examiner' : 'E-mails en attente' }}
        </h2>
        <div class="flex flex-wrap gap-epolia-xs">
          <button
            type="button"
            class="admin-action"
            :disabled="loading || !!savingId"
            @click="loadQueue()"
          >
            Actualiser les demandes
          </button>
          <button
            v-if="queue === 'review'"
            type="button"
            class="admin-action"
            :disabled="loadingCatalog || !!savingId"
            @click="refreshCatalog"
          >
            Actualiser le catalogue
          </button>
        </div>
      </div>

      <div
        role="status"
        class="grid gap-epolia-xs"
        :class="{ 'rounded-epolia bg-epolia-secondary-hover p-epolia-md': notice }"
      >
        <p v-if="loading">Chargement des demandes…</p>
        <p v-if="loadingCatalog && queue === 'review'">Chargement du catalogue…</p>
        <p v-if="notice">{{ notice }}</p>
        <p v-if="!loading && !queueError && !suggestions.length && !cursor">
          {{ queue === 'review' ? 'Aucune demande à examiner.' : 'Aucun e-mail en attente.' }}
        </p>
      </div>
      <p v-if="queueError" role="alert" class="admin-error">{{ queueError }}</p>
      <p
        v-if="queue === 'review' && catalogError && (!queueError || suggestions.length)"
        role="alert"
        class="admin-error"
      >
        {{ catalogError }}
      </p>

      <ul v-if="suggestions.length" class="grid gap-epolia-md">
        <li v-for="suggestion in suggestions" :key="suggestion.id" class="min-w-0">
          <BaseCard>
            <template #header>
              <BaseTitle level="h3">{{ suggestion.name }}</BaseTitle>
              <p class="text-epolia-body-small text-epolia-text-secondary">
                {{ domainLabel(suggestion.domainId) }} · Reçue le
                <time :datetime="suggestion.createdAt">{{ formatDate(suggestion.createdAt) }}</time>
              </p>
            </template>
            <p class="whitespace-pre-wrap">{{ suggestion.description }}</p>
            <p v-if="decisionError?.id === suggestion.id" role="alert" class="admin-error">
              {{ decisionError.message }}
            </p>
            <template v-if="queue === 'email'">
              <p
                v-if="suggestion.reviewedAt"
                class="text-epolia-body-small text-epolia-text-secondary"
              >
                {{ suggestion.status === 'APPROVED' ? 'Approuvée' : 'Refusée' }} le
                <time :datetime="suggestion.reviewedAt">{{
                  formatDate(suggestion.reviewedAt)
                }}</time>
              </p>
              <p v-if="suggestion.rejectionReason" class="whitespace-pre-wrap">
                {{ suggestion.rejectionReason }}
              </p>
              <p v-if="emailStatuses[suggestion.id]">{{ emailStatuses[suggestion.id] }}</p>
              <button
                type="button"
                class="admin-action mt-epolia-xs w-fit"
                :disabled="loading || !!savingId"
                :aria-label="`Relancer l’e-mail pour ${suggestion.name}`"
                @click="retryEmail(suggestion)"
              >
                {{ savingId === suggestion.id ? 'Relance en cours…' : 'Relancer l’e-mail' }}
              </button>
            </template>
            <template v-else-if="editor?.id === suggestion.id">
              <form
                class="mt-epolia-xs grid gap-epolia-md"
                @submit.prevent="confirmDecision(suggestion)"
              >
                <BaseTitle :id="`decision-${suggestion.id}`" level="h4" tabindex="-1">
                  {{ editor.status === 'APPROVED' ? 'Approuver la demande' : 'Refuser la demande' }}
                </BaseTitle>
                <template v-if="editor.status === 'APPROVED'">
                  <label v-if="matchingServices.length" class="grid gap-epolia-xs font-semibold">
                    Prestation correspondante au catalogue
                    <select
                      v-model="serviceId"
                      class="admin-field"
                      required
                      :disabled="!!savingId || loadingCatalog"
                    >
                      <option disabled value="">Choisir une prestation</option>
                      <option v-for="item in matchingServices" :key="item.id" :value="item.id">
                        {{ item.label }}
                      </option>
                    </select>
                  </label>
                  <p v-else-if="!loadingCatalog && !catalogError">
                    Aucune prestation du même nom dans ce domaine. Une fois la prestation ajoutée au
                    catalogue, actualisez-le pour approuver la demande.
                  </p>
                </template>
                <div v-else class="grid gap-epolia-xs">
                  <label for="rejection-reason" class="font-semibold"
                    >Motif du refus (obligatoire)</label
                  >
                  <textarea
                    id="rejection-reason"
                    v-model="reason"
                    class="admin-field"
                    rows="4"
                    :maxlength="rejectionReasonLimit"
                    aria-describedby="rejection-help"
                    :disabled="!!savingId"
                    required
                  />
                  <span
                    id="rejection-help"
                    class="text-epolia-body-small font-normal text-epolia-text-secondary"
                    >Ce motif sera communiqué à l’étudiant par e-mail.</span
                  >
                </div>
                <div class="flex flex-wrap gap-epolia-xs">
                  <button
                    type="submit"
                    class="admin-action admin-action-primary"
                    :disabled="!canConfirm"
                  >
                    {{
                      savingId === suggestion.id
                        ? 'Enregistrement…'
                        : editor.status === 'APPROVED'
                          ? 'Confirmer l’approbation'
                          : 'Confirmer le refus'
                    }}
                  </button>
                  <button
                    type="button"
                    class="admin-action"
                    :disabled="!!savingId"
                    @click="cancelDecision"
                  >
                    Annuler
                  </button>
                </div>
              </form>
            </template>
            <div v-else class="mt-epolia-xs flex flex-wrap gap-epolia-xs">
              <button
                :id="`APPROVED-${suggestion.id}`"
                type="button"
                class="admin-action"
                :disabled="loading || !!savingId"
                :aria-label="`Approuver ${suggestion.name}`"
                @click="editDecision(suggestion, 'APPROVED')"
              >
                Approuver
              </button>
              <button
                :id="`REJECTED-${suggestion.id}`"
                type="button"
                class="admin-action"
                :disabled="loading || !!savingId"
                :aria-label="`Refuser ${suggestion.name}`"
                @click="editDecision(suggestion, 'REJECTED')"
              >
                Refuser
              </button>
            </div>
          </BaseCard>
        </li>
      </ul>
      <button
        v-if="cursor"
        type="button"
        class="admin-action w-fit"
        :disabled="loading || !!savingId"
        @click="loadQueue(cursor)"
      >
        Afficher la suite
      </button>
    </section>
  </div>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
import IconBack from '~icons/material-symbols/arrow-back'
import type { AdminSessionTypes } from '@/domains/auth/adminSession'
import { sections } from '@/domains/navigation/spaces'
import {
  rejectionReasonLimit,
  useSuggestionModeration,
} from '@/domains/moderation/composables/useSuggestionModeration'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const { session } = defineProps<{ session: AdminSessionTypes }>()
const {
  queue,
  suggestions,
  cursor,
  loading,
  loadingCatalog,
  catalogError,
  queueError,
  loadQueue,
  refreshCatalog,
  switchQueue,
  matchingServices,
  canConfirm,
  domainLabel,
  savingId,
  decisionError,
  notice,
  emailStatuses,
  editor,
  reason,
  serviceId,
  editDecision,
  cancelDecision,
  confirmDecision,
  retryEmail,
  formatDate,
} = useSuggestionModeration(session)
</script>
