<template>
  <div class="mx-auto grid min-w-0 max-w-lg gap-epolia-md">
    <BaseTitle level="h1">Activer mon compte Epolia Admin</BaseTitle>
    <BaseCard>
      <div v-if="done" ref="success" tabindex="-1" class="grid gap-epolia-sm">
        <BaseTitle level="h2">Votre compte est actif</BaseTitle>
        <p>
          Gardez votre entrée Epolia Admin dans l’application d’authentification. Attendez le
          prochain code avant de vous connecter.
        </p>
      </div>
      <form v-else-if="invitation" class="grid min-w-0 gap-epolia-md" @submit.prevent="activate">
        <div>
          <p class="font-semibold">{{ invitation.firstName }} {{ invitation.lastName }}</p>
          <p>{{ invitation.email }}</p>
          <p>{{ describeGrants(invitation.permissions) }}</p>
          <p class="text-epolia-body-small">
            Lien valable jusqu’au {{ expiration(invitation.expiresAt) }}.
          </p>
        </div>
        <label class="grid min-w-0 gap-epolia-xs font-semibold"
          >Votre mot de passe
          <span class="font-normal">Entre 12 et 128 caractères</span>
          <input
            v-model="password"
            class="admin-field"
            name="password"
            type="password"
            minlength="12"
            maxlength="128"
            autocomplete="new-password"
            required
          />
        </label>
        <label class="grid min-w-0 gap-epolia-xs font-semibold"
          >Confirmer le mot de passe
          <input
            ref="confirmField"
            v-model="confirmation"
            class="admin-field"
            name="confirm"
            :aria-invalid="mismatch"
            :aria-describedby="mismatch ? 'mismatch' : undefined"
            type="password"
            minlength="12"
            maxlength="128"
            autocomplete="new-password"
            required
          />
        </label>
        <p v-if="mismatch" id="mismatch" class="admin-error" role="alert">
          Les mots de passe ne correspondent pas.
        </p>
        <BaseTitle level="h2">Associer votre téléphone</BaseTitle>
        <p>
          Scannez ce QR code avec votre application d’authentification. Gardez cette page ouverte
          jusqu’à la confirmation. Si vous rouvrez le lien, scannez le nouveau QR code.
        </p>
        <QrcodeSvg
          :value="uri"
          :size="240"
          level="M"
          :margin="4"
          class="mx-auto h-auto max-w-full"
          role="img"
          aria-label="QR code Epolia Admin, clé de saisie disponible ci-dessous"
        />
        <details>
          <summary class="cursor-pointer font-semibold">Afficher la clé de saisie manuelle</summary>
          <p>Choisissez une clé basée sur l’heure et gardez-la privée.</p>
          <code class="select-all break-all">{{ secret }}</code>
        </details>
        <label class="grid min-w-0 gap-epolia-xs font-semibold"
          >Code à 6 chiffres
          <input
            ref="codeField"
            v-model="code"
            class="admin-field max-w-48"
            name="code"
            :aria-invalid="invalidCode"
            :aria-describedby="invalidCode ? 'invalid-code' : undefined"
            type="text"
            inputmode="numeric"
            pattern="[0-9]{6}"
            maxlength="6"
            autocomplete="one-time-code"
            required
            @input="invalidCode = false"
          />
        </label>
        <p v-if="invalidCode" id="invalid-code" role="alert" class="admin-error">
          Code incorrect. Essayez le prochain code de cette entrée.
        </p>
        <p v-if="feedback" role="alert" class="admin-error">{{ feedback }}</p>
        <button type="submit" class="admin-action admin-action-primary w-fit" :disabled="busy">
          {{ busy ? 'Activation…' : 'Activer mon compte' }}
        </button>
      </form>
      <div v-else>
        <p v-if="busy" role="status">Vérification de l’invitation…</p>
        <p v-else-if="feedback" class="admin-error" role="alert">{{ feedback }}</p>
        <button v-if="!busy && canRetry()" type="button" class="admin-action" @click="load">
          Réessayer
        </button>
      </div>
      <RouterLink
        v-if="done || !invitation"
        :to="adminLoginPath"
        class="admin-action mt-epolia-sm w-fit"
        >{{ done ? 'Se connecter' : 'Retour à la connexion' }}</RouterLink
      >
    </BaseCard>
  </div>
</template>
<script setup lang="ts">
import { QrcodeSvg } from 'qrcode.vue'
import { RouterLink } from 'vue-router'
import { useInvitationActivation } from '@/domains/auth/composables/useInvitationActivation'
import { describeGrants, expiration } from '@/domains/auth/invitations'
import { adminLoginPath } from '@/domains/navigation/spaces'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
const {
  invitation,
  password,
  confirmation,
  secret,
  code,
  mismatch,
  invalidCode,
  feedback,
  busy,
  done,
  uri,
  activate,
  load,
  canRetry,
} = useInvitationActivation()
</script>
