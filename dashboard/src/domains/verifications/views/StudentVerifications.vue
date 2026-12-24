<template>
  <div class="mx-auto grid max-w-3xl gap-epolia-lg">
    <section
      v-if="!selected"
      class="grid gap-epolia-md"
      aria-labelledby="verification-queue-heading"
    >
      <RouterLink class="admin-action inline-flex w-fit items-center" :to="administration.path"
        >Retour à l’administration</RouterLink
      >
      <header class="flex flex-wrap items-center justify-between gap-epolia-sm">
        <BaseTitle id="verification-queue-heading" level="h1" tabindex="-1">
          Dossiers à traiter
        </BaseTitle>
        <button
          v-if="!queueError && !pendingSetup"
          type="button"
          class="admin-action inline-flex items-center gap-epolia-xs"
          :disabled="loadingQueue"
          @click="loadQueue()"
        >
          <BaseIcon :icon="IconRefresh" :size="20" />
          Actualiser
        </button>
      </header>

      <p class="text-epolia-text-secondary">
        Seuls les justificatifs déposés depuis moins de 30 jours, contrôlés par l’antivirus et en
        attente de décision peuvent apparaître ici.
      </p>
      <div role="status" class="grid gap-epolia-xs">
        <p v-if="notice" class="rounded-epolia bg-epolia-secondary-hover p-epolia-sm">
          {{ notice }}
        </p>
        <p
          v-if="pendingSetup"
          class="rounded-epolia border border-epolia-border bg-epolia-surface p-epolia-md"
        >
          Le traitement des justificatifs n’est pas encore disponible.
        </p>
        <p v-else-if="loadingQueue" class="text-epolia-text-secondary">Chargement des dossiers…</p>
        <p v-else-if="!queueError && !items.length && !cursor" class="text-epolia-text-secondary">
          Aucun dossier à traiter.
        </p>
      </div>
      <div
        v-if="items.length"
        class="min-w-0 overflow-hidden rounded-epolia border border-epolia-border bg-epolia-surface"
      >
        <h2
          class="border-b border-epolia-border bg-epolia-canvas px-epolia-md py-epolia-sm text-epolia-body-small font-semibold text-epolia-text-secondary"
        >
          Justificatifs en attente · Du plus ancien au plus récent
        </h2>
        <ul class="divide-y divide-epolia-border">
          <li v-for="item in items" :key="item.id">
            <button
              :id="'verification-open-' + item.id"
              type="button"
              class="flex min-h-epolia-2xl w-full items-center justify-between gap-epolia-md px-epolia-md py-epolia-sm text-left font-semibold hover:bg-epolia-secondary-hover focus-visible:outline-offset-[-4px]"
              @click="openDetail(item)"
            >
              <span class="grid min-w-0 gap-epolia-2xs wrap-anywhere">
                <span>{{ studentName(item) }}</span>
                <time
                  :datetime="item.createdAt"
                  class="text-epolia-body-small font-normal text-epolia-text-secondary"
                >
                  Déposé le {{ formatSubmission(item.createdAt) }}
                </time>
              </span>
              <BaseIcon :icon="IconNext" :size="20" class="shrink-0 text-epolia-primary" />
            </button>
          </li>
        </ul>
      </div>
      <div v-if="queueError" class="grid gap-epolia-sm">
        <p role="alert" class="admin-error">{{ queueError }}</p>
        <button
          v-if="!accessDenied"
          id="verification-retry"
          type="button"
          class="admin-action w-fit"
          :disabled="loadingQueue"
          @click="loadQueue(retryCursor)"
        >
          Réessayer
        </button>
      </div>
      <button
        v-else-if="cursor"
        type="button"
        class="admin-action w-fit"
        :disabled="loadingQueue"
        @click="loadQueue(cursor)"
      >
        Afficher la suite
      </button>
    </section>

    <section
      v-else
      class="grid min-w-0 gap-epolia-md"
      aria-labelledby="verification-detail-heading"
    >
      <button
        type="button"
        class="inline-flex min-h-epolia-2xl w-fit items-center gap-epolia-xs rounded-epolia font-semibold text-epolia-primary hover:underline"
        :aria-disabled="loadingDetail || !!action"
        @click="closeDetail"
      >
        <BaseIcon :icon="IconBack" :size="20" />
        Retour aux dossiers
      </button>
      <BaseTitle id="verification-detail-heading" level="h1" tabindex="-1" class="wrap-anywhere">
        {{ studentName(detail ?? selected) }}
      </BaseTitle>

      <p v-if="loadingDetail" role="status" class="text-epolia-text-secondary">
        Chargement du dossier…
      </p>
      <p v-if="detailError" role="alert" class="admin-error">{{ detailError }}</p>
      <button
        v-if="retryDetail"
        type="button"
        class="admin-action w-fit"
        @click="openDetail(selected)"
      >
        Vérifier le dossier
      </button>
      <p v-if="actionError" role="alert" class="admin-error">{{ actionError }}</p>
      <div role="status">
        <p v-if="notice" class="rounded-epolia bg-epolia-secondary-hover p-epolia-sm">
          {{ notice }}
        </p>
      </div>

      <div
        v-if="detail && canReview"
        class="grid gap-epolia-lg rounded-epolia border border-epolia-border bg-epolia-surface p-epolia-md sm:p-epolia-lg"
      >
        <div class="grid gap-epolia-sm">
          <time
            :datetime="detail.createdAt"
            class="text-epolia-body-small text-epolia-text-secondary"
          >
            Déposé le {{ formatSubmission(detail.createdAt) }}
          </time>
          <p
            class="inline-flex w-fit items-center gap-epolia-xs rounded-epolia bg-epolia-secondary-hover px-epolia-sm py-epolia-2xs text-epolia-body-small font-semibold text-epolia-primary-active"
          >
            <BaseIcon :icon="IconShield" :size="20" />
            Antivirus · Aucune menace détectée
          </p>
          <button
            type="button"
            class="admin-action inline-flex w-fit items-center gap-epolia-xs"
            :disabled="!!action"
            @click="downloadDocument"
          >
            <BaseIcon :icon="IconDownload" :size="20" />
            {{ action === 'download' ? 'Téléchargement…' : 'Télécharger le justificatif' }}
          </button>
        </div>

        <section
          class="grid gap-epolia-sm border-t border-epolia-border pt-epolia-lg"
          aria-labelledby="verification-validity-heading"
        >
          <BaseTitle id="verification-validity-heading" level="h2">Validité déclarée</BaseTitle>
          <dl class="grid gap-epolia-sm sm:grid-cols-2">
            <div>
              <dt class="text-epolia-body-small text-epolia-text-secondary">Date de début</dt>
              <dd>
                <time v-if="detail.validFrom" :datetime="detail.validFrom">
                  {{ formatVerificationDate(detail.validFrom) }}
                </time>
              </dd>
            </div>
            <div>
              <dt class="text-epolia-body-small text-epolia-text-secondary">Date de fin</dt>
              <dd>
                <time v-if="detail.validUntil" :datetime="detail.validUntil">
                  {{ formatVerificationDate(detail.validUntil) }}
                </time>
                <span v-else>Indisponible</span>
              </dd>
            </div>
          </dl>
        </section>

        <form v-if="!rejecting" class="grid gap-epolia-md" @submit.prevent="approve">
          <p v-if="fieldError" id="verification-field-error" class="admin-error" role="alert">
            {{ fieldError }}
          </p>
          <div class="grid items-start gap-epolia-sm sm:grid-cols-2">
            <div class="grid gap-epolia-xs">
              <label for="verification-valid-from" class="font-semibold"
                >Date de début à retenir</label
              >
              <input
                id="verification-valid-from"
                v-model="validFrom"
                type="date"
                class="admin-field max-w-64"
                :max="validUntil || undefined"
                :aria-describedby="fieldError ? 'verification-field-error' : undefined"
                :disabled="!!action"
                required
              />
            </div>
            <div class="grid gap-epolia-xs">
              <label for="verification-valid-until" class="font-semibold"
                >Date de fin à retenir</label
              >
              <input
                id="verification-valid-until"
                v-model="validUntil"
                type="date"
                class="admin-field max-w-64"
                :min="validFrom || undefined"
                :aria-invalid="datesInverted || !!fieldError || undefined"
                :aria-describedby="
                  datesInverted
                    ? 'verification-valid-until-error'
                    : fieldError
                      ? 'verification-field-error'
                      : undefined
                "
                :disabled="!!action"
                required
              />
              <p
                v-if="datesInverted"
                id="verification-valid-until-error"
                class="admin-error mt-epolia-2xs"
                role="alert"
              >
                La date de fin doit être égale ou postérieure à la date de début.
              </p>
            </div>
          </div>
          <div class="flex flex-wrap gap-epolia-xs border-t border-epolia-border pt-epolia-md">
            <button
              id="verification-refuse"
              type="button"
              class="admin-action"
              :disabled="!!action"
              @click="startRejection"
            >
              Refuser
            </button>
            <button
              type="submit"
              class="admin-action admin-action-primary"
              :disabled="!!action || !canApprove"
            >
              {{ action === 'review' ? 'Enregistrement…' : 'Approuver' }}
            </button>
          </div>
        </form>

        <form
          v-else
          class="grid gap-epolia-md border-t border-epolia-border pt-epolia-md"
          @submit.prevent="reject"
        >
          <div class="grid gap-epolia-xs">
            <label for="verification-reason" class="font-semibold"
              >Motif du refus (obligatoire)</label
            >
            <textarea
              id="verification-reason"
              v-model="reason"
              class="admin-field"
              rows="3"
              :maxlength="rejectionReasonLimit"
              :disabled="!!action"
              :aria-invalid="!!fieldError || undefined"
              :aria-describedby="
                fieldError
                  ? 'verification-reason-help verification-field-error'
                  : 'verification-reason-help'
              "
              required
            />
            <p v-if="fieldError" id="verification-field-error" class="admin-error" role="alert">
              {{ fieldError }}
            </p>
            <p
              id="verification-reason-help"
              class="text-epolia-body-small text-epolia-text-secondary"
            >
              Ce motif sera visible par l’étudiant. {{ reason.length }} /
              {{ rejectionReasonLimit }} caractères
            </p>
          </div>
          <div class="flex flex-wrap gap-epolia-xs">
            <button
              type="button"
              class="admin-action"
              :disabled="!!action"
              @click="cancelRejection"
            >
              Annuler
            </button>
            <button
              type="submit"
              class="admin-action admin-action-primary"
              :disabled="!!action || !canReject"
            >
              {{ action === 'review' ? 'Enregistrement…' : 'Confirmer le refus' }}
            </button>
          </div>
        </form>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { administration } from '@/domains/navigation/spaces'
import IconBack from '~icons/material-symbols/arrow-back'
import IconNext from '~icons/material-symbols/chevron-right'
import IconDownload from '~icons/material-symbols/download'
import IconShield from '~icons/material-symbols/verified-user-outline'
import IconRefresh from '~icons/material-symbols/refresh'
import type { AdminSessionTypes } from '@/domains/auth/adminSession'
import {
  formatVerificationDate,
  formatSubmission,
  rejectionReasonLimit,
  studentName,
  useStudentVerifications,
} from '@/domains/verifications/composables/useStudentVerifications'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const { session } = defineProps<{ session: AdminSessionTypes }>()
const {
  items,
  cursor,
  selected,
  detail,
  loadingQueue,
  loadingDetail,
  action,
  canReview,
  canApprove,
  datesInverted,
  canReject,
  accessDenied,
  pendingSetup,
  retryDetail,
  queueError,
  retryCursor,
  detailError,
  actionError,
  fieldError,
  notice,
  validFrom,
  validUntil,
  rejecting,
  reason,
  loadQueue,
  openDetail,
  closeDetail,
  downloadDocument,
  startRejection,
  cancelRejection,
  approve,
  reject,
} = useStudentVerifications(session)
</script>
