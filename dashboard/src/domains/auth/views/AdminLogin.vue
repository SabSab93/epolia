<template>
  <div class="grid gap-epolia-lg">
    <BaseTitle level="h1">Connexion administrateur</BaseTitle>
    <BaseCard class="w-full max-w-lg">
      <form class="grid gap-epolia-md" @submit.prevent="signIn">
        <template v-if="!challenge">
          <label class="grid gap-epolia-xs font-semibold">
            Adresse e-mail
            <input
              v-model="email"
              class="admin-field"
              type="email"
              name="email"
              aria-describedby="login-error"
              autocomplete="username"
              required
              maxlength="254"
            />
          </label>
          <label class="grid gap-epolia-xs font-semibold">
            Mot de passe
            <input
              ref="passwordField"
              v-model="password"
              class="admin-field"
              type="password"
              name="password"
              aria-describedby="login-error"
              autocomplete="current-password"
              required
              maxlength="128"
            />
          </label>
        </template>
        <template v-else>
          <p id="otp-instructions">Saisissez le code de votre application d’authentification.</p>
          <label class="grid gap-epolia-xs font-semibold">
            Code à 6 chiffres
            <input
              ref="codeField"
              v-model="code"
              class="admin-field max-w-48"
              name="code"
              type="text"
              inputmode="numeric"
              pattern="[0-9]{6}"
              maxlength="6"
              required
              autocomplete="one-time-code"
              aria-describedby="otp-instructions login-error"
            />
          </label>
        </template>
        <p id="login-error" role="alert" :class="{ 'admin-error': feedback }">{{ feedback }}</p>
        <button
          class="admin-action admin-action-primary w-fit"
          type="submit"
          :disabled="submitting"
        >
          {{ submitting ? 'Vérification…' : challenge ? 'Vérifier' : 'Se connecter' }}
        </button>
        <button
          v-if="challenge"
          type="button"
          class="admin-action w-fit"
          :disabled="submitting"
          @click="restart()"
        >
          Revenir à la connexion
        </button>
        <p class="text-epolia-body-small text-epolia-text-secondary">
          Pour obtenir un accès, contactez l’équipe Epolia.
        </p>
      </form>
    </BaseCard>
  </div>
</template>

<script setup lang="ts">
import type { AdminSessionTypes } from '@/domains/auth/adminSession'
import { useAdminLogin } from '@/domains/auth/composables/useAdminLogin'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const { session } = defineProps<{ session: AdminSessionTypes }>()
const { email, password, code, challenge, submitting, feedback, signIn, restart } =
  useAdminLogin(session)
</script>
