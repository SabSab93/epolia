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
            {{ account.email }}
          </option>
        </select>
      </label>
      <fieldset v-if="current" :disabled="busy" class="grid gap-epolia-xs sm:grid-cols-2">
        <legend class="font-semibold">Rubriques autorisées</legend>
        <label
          v-for="permission in permissions"
          :key="permission"
          class="flex min-h-epolia-2xl items-center gap-epolia-sm"
        >
          <input
            type="checkbox"
            class="size-5"
            :checked="grants.includes(permission) || grants.includes('FULL')"
            :disabled="permission !== 'FULL' && grants.includes('FULL')"
            @change="toggle(permission)"
          />
          {{ permissionLabels[permission] }}
        </label>
      </fieldset>
      <p v-if="current" class="text-epolia-text-secondary">
        {{
          grants.includes('FULL')
            ? 'L’accès complet inclut toutes les rubriques et la gestion des accès de l’équipe.'
            : grants.length
              ? 'Les changements s’appliquent au prochain accès à une rubrique.'
              : 'Ce compte pourra se connecter mais ne verra aucune rubrique.'
        }}
      </p>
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
  </BaseCard>
</template>
<script setup lang="ts">
import { permissions, permissionLabels, type AdminSessionTypes } from '@/domains/auth/adminSession'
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
