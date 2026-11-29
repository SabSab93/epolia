<template>
  <div class="grid gap-epolia-lg">
    <BaseTitle level="h1">Connexion administrateur</BaseTitle>
    <BaseCard class="w-full max-w-lg">
      <form class="grid gap-epolia-md" @submit.prevent="signIn">
        <label class="grid gap-epolia-xs font-semibold">
          Adresse e-mail
          <input
            v-model="email"
            class="admin-field"
            type="email"
            name="email"
            autocomplete="username"
            required
            maxlength="254"
          />
        </label>
        <label class="grid gap-epolia-xs font-semibold">
          Mot de passe
          <input
            v-model="password"
            class="admin-field"
            type="password"
            name="password"
            autocomplete="current-password"
            required
            maxlength="128"
          />
        </label>
        <p role="alert" :class="{ 'admin-error': feedback }">{{ feedback }}</p>
        <button
          class="admin-action admin-action-primary w-fit"
          type="submit"
          :disabled="submitting"
        >
          {{ submitting ? 'Connexion en cours…' : 'Se connecter' }}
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
const { email, password, submitting, feedback, signIn } = useAdminLogin(session)
</script>
