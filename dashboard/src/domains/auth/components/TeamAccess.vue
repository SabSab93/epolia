<template>
  <div class="mx-auto grid w-full min-w-0 max-w-3xl gap-epolia-lg">
    <BaseTitle id="equipe" level="h1" tabindex="-1">Accès de l’équipe</BaseTitle>
    <div role="group" aria-label="Gestion de l’équipe" class="flex flex-wrap gap-epolia-xs">
      <button
        type="button"
        class="admin-action"
        :class="{ 'admin-action-primary': !invitations }"
        :aria-pressed="!invitations"
        @click="invitations = false"
      >
        Membres et droits
      </button>
      <button
        type="button"
        class="admin-action"
        :class="{ 'admin-action-primary': invitations }"
        :aria-pressed="invitations"
        @click="invitations = true"
      >
        Invitations
      </button>
    </div>
    <BaseCard v-show="!invitations">
      <template #header>
        <BaseTitle>Habilitations</BaseTitle>
        <p class="text-epolia-text-secondary">
          Choisissez les rubriques visibles et accessibles pour chaque membre.
        </p>
      </template>
      <form class="grid gap-epolia-md" @submit.prevent="update(true)">
        <label class="grid gap-epolia-xs font-semibold">
          Compte de l’équipe
          <select
            ref="member"
            class="admin-field w-full min-w-0"
            :value="selected"
            :disabled="busy || !accounts.length || changed"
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
        <p v-if="current" class="wrap-anywhere font-semibold">Droits de {{ current.email }}</p>
        <PermissionFields v-if="current" :disabled="busy" :grants="grants" @toggle="toggle" />
        <p v-if="error" class="admin-error" role="alert">{{ error }}</p>
        <p v-if="notice" role="status">{{ notice }}</p>
        <p v-if="changed" class="text-epolia-text-secondary">
          Enregistrez ou annulez les modifications avant de changer de membre.
        </p>
        <div v-if="current" class="flex flex-wrap gap-epolia-sm">
          <button
            type="submit"
            class="admin-action admin-action-primary w-fit"
            :disabled="busy || !changed"
          >
            {{ busy ? 'Enregistrement…' : 'Enregistrer les accès' }}
          </button>
          <button
            v-if="changed"
            class="admin-action"
            type="button"
            :disabled="busy"
            @click="cancel"
          >
            Annuler les modifications
          </button>
        </div>
        <button
          v-if="accounts.length || error"
          :disabled="busy || !!changed"
          type="button"
          class="admin-action w-fit"
          @click="update(false)"
        >
          {{ accounts.length ? 'Actualiser les comptes' : 'Réessayer' }}
        </button>
      </form>
    </BaseCard>
    <BaseCard v-show="invitations">
      <TeamInvitations :session="session" />
    </BaseCard>
  </div>
</template>
<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue'
import PermissionFields from '@/domains/auth/components/PermissionFields.vue'
import TeamInvitations from '@/domains/auth/components/TeamInvitations.vue'
import type { AdminSessionTypes } from '@/domains/auth/adminSession'
import { useTeamAccess } from '@/domains/auth/composables/useTeamAccess'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const { session } = defineProps<{ session: AdminSessionTypes }>()
const {
  invitations,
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
const member = useTemplateRef('member')
async function cancel() {
  select(selected.value)
  await nextTick()
  member.value?.focus()
}
</script>
