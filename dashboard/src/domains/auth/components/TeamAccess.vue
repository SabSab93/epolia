<template>
  <BaseCard>
    <template #header>
      <BaseTitle>Accès de l’équipe</BaseTitle>
      <p class="text-epolia-text-secondary">
        Choisissez les rubriques visibles et accessibles pour chaque membre.
      </p>
    </template>
    <form class="grid gap-epolia-md" @submit.prevent="update(true)">
      <label class="grid gap-epolia-xs font-semibold">
        Compte de l’équipe
        <select
          class="admin-field w-full min-w-0"
          :value="selected"
          :disabled="busy || !accounts.length"
          @change="select(($event.target as HTMLSelectElement).value)"
        >
          <option value="">
            {{ busy && !accounts.length ? 'Chargement…' : 'Choisir un compte' }}
          </option>
          <option v-for="account in accounts" :key="account.id" :value="account.id">
            {{ [account.firstName, account.lastName, account.email].filter(Boolean).join(' ') }}
          </option>
        </select>
      </label>
      <PermissionFields v-if="current" :disabled="busy" :grants="grants" @toggle="toggle" />
      <p v-if="error" class="admin-error" role="alert">{{ error }}</p>
      <p v-if="notice" role="status">{{ notice }}</p>
      <button
        v-if="current"
        type="submit"
        class="admin-action admin-action-primary w-fit"
        :disabled="busy || !changed"
      >
        {{ busy ? 'Enregistrement…' : 'Enregistrer les accès' }}
      </button>
      <button v-else-if="error" type="button" class="admin-action w-fit" @click="update(false)">
        Réessayer
      </button>
    </form>
    <TeamInvitations :session="session" @refresh="update(false)" />
  </BaseCard>
</template>
<script setup lang="ts">
import PermissionFields from '@/domains/auth/components/PermissionFields.vue'
import TeamInvitations from '@/domains/auth/components/TeamInvitations.vue'
import type { AdminSessionTypes } from '@/domains/auth/adminSession'
import { useTeamAccess } from '@/domains/auth/composables/useTeamAccess'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const { session } = defineProps<{ session: AdminSessionTypes }>()
const {
  accounts,
  selected,
  current,
  grants,
  busy,
  error,
  notice,
  changed,
  select,
  toggle,
  update,
} = useTeamAccess(session)
</script>
