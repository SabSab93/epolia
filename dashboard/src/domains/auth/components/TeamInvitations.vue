<template>
  <section
    class="mt-epolia-md grid min-w-0 gap-epolia-md border-t border-epolia-border pt-epolia-md"
    aria-label="Invitations"
  >
    <div class="flex flex-wrap items-center justify-between gap-epolia-sm">
      <BaseTitle level="h3">Invitations</BaseTitle>
      <button
        v-if="!editing && !confirmation && !result"
        ref="focusTarget"
        type="button"
        class="admin-action admin-action-primary"
        :disabled="busy"
        @click="start()"
      >
        Inviter un membre
      </button>
    </div>
    <div v-if="confirmation" class="grid gap-epolia-sm">
      <p ref="focusTarget" tabindex="-1" class="font-semibold">
        {{
          confirmation.action === 'revoke'
            ? 'Révoquer cette invitation ?'
            : confirmation.action === 'renew'
              ? 'Remplacer le lien ?'
              : 'Vérifier l’invitation'
        }}
      </p>
      <p>
        {{ confirmation.member.firstName }} {{ confirmation.member.lastName }} ·
        {{ confirmation.member.email }}
      </p>
      <p>{{ describeGrants(confirmation.member.permissions) }}</p>
      <p v-if="confirmation.action !== 'create'">
        Le lien actuel cessera de fonctionner immédiatement.
      </p>
      <p v-if="confirmation.action !== 'revoke'">
        Le nouveau lien sera valable 24 h. Vous devrez l’envoyer vous-même.
      </p>
      <div class="flex flex-wrap gap-epolia-sm">
        <button
          type="button"
          class="admin-action admin-action-primary"
          :disabled="busy"
          @click="submit()"
        >
          {{ confirmation.action === 'revoke' ? 'Confirmer la révocation' : 'Générer le lien' }}
        </button>
        <button type="button" class="admin-action" :disabled="busy" @click="back()">
          {{ editing ? 'Modifier' : 'Annuler' }}
        </button>
      </div>
    </div>
    <form
      v-else-if="editing"
      class="grid min-w-0 gap-epolia-md"
      @submit.prevent="confirm('create')"
    >
      <p v-if="local" class="admin-error">
        Un lien créé ici fonctionne uniquement sur cet ordinateur. Pour inviter une autre personne,
        ouvrez la DEV hébergée.
      </p>
      <p v-else>En DEV, vérifiez d’abord que la personne peut ouvrir le site protégé par Vercel.</p>
      <div class="grid gap-epolia-sm sm:grid-cols-2">
        <label class="grid min-w-0 gap-epolia-xs font-semibold"
          >Prénom
          <input
            ref="focusTarget"
            v-model.trim="form.firstName"
            class="admin-field"
            name="firstName"
            required
            maxlength="80"
            autocomplete="off"
          />
        </label>
        <label class="grid min-w-0 gap-epolia-xs font-semibold"
          >Nom
          <input
            v-model.trim="form.lastName"
            class="admin-field"
            name="lastName"
            required
            maxlength="80"
            autocomplete="off"
          />
        </label>
      </div>
      <label class="grid min-w-0 gap-epolia-xs font-semibold"
        >Adresse e-mail
        <input
          v-model.trim="form.email"
          type="email"
          name="email"
          pattern="[^@\s]+@[^@\s]+\.[^@\s]+"
          title="Par exemple, prenom@exemple.fr"
          class="admin-field"
          required
          maxlength="254"
          autocomplete="off"
        />
      </label>
      <PermissionFields :grants="grants" :disabled="busy" @toggle="toggle" />
      <div class="flex flex-wrap gap-epolia-sm">
        <button
          class="admin-action admin-action-primary"
          type="submit"
          :disabled="busy || !form.firstName || !form.lastName || !form.email"
        >
          Vérifier l’invitation
        </button>
        <button class="admin-action" type="button" @click="close()">Annuler</button>
      </div>
    </form>
    <div v-else-if="result" class="grid min-w-0 gap-epolia-sm">
      <p ref="focusTarget" tabindex="-1" class="font-semibold">
        Lien à envoyer uniquement à {{ result.invitation.email }}
      </p>
      <p>
        Valable jusqu’au {{ expiration(result.invitation.expiresAt) }}. Copiez ce lien maintenant,
        il ne sera plus affiché après fermeture.
      </p>
      <input
        class="admin-field"
        aria-label="Lien d’invitation"
        :value="result.link"
        readonly
        @focus="($event.target as HTMLInputElement).select()"
      />
      <div class="flex flex-wrap gap-epolia-sm">
        <button class="admin-action admin-action-primary" type="button" @click="copy">
          Copier le lien
        </button>
        <button class="admin-action" type="button" @click="close()">Fermer</button>
      </div>
    </div>
    <p v-if="error" role="alert" class="admin-error">{{ error }}</p>
    <button
      v-if="error && confirmation"
      type="button"
      class="admin-action w-fit"
      @click="returnToList"
    >
      Retour aux invitations
    </button>
    <p v-if="notice" role="status">{{ notice }}</p>
    <template v-if="!editing && !confirmation && !result">
      <div class="flex flex-wrap items-center justify-between gap-epolia-sm">
        <span v-if="busy" role="status">Chargement des invitations…</span>
        <span v-else-if="!error">{{
          pending.length ? 'Invitations non utilisées' : 'Aucune invitation en attente'
        }}</span>
        <button class="admin-action" type="button" :disabled="busy" @click="refresh()">
          Actualiser les comptes et les invitations
        </button>
      </div>
      <ul class="grid gap-epolia-md">
        <li v-for="item in pending" :key="item.id" class="grid min-w-0 gap-epolia-xs">
          <p class="font-semibold">{{ item.firstName }} {{ item.lastName }} · {{ item.email }}</p>
          <p>
            {{ describeGrants(item.permissions) }} ·
            {{ Date.parse(item.expiresAt) <= Date.now() ? 'Expirée le' : 'Expire le' }}
            {{ expiration(item.expiresAt) }}
          </p>
          <div class="flex flex-wrap gap-epolia-sm">
            <button
              type="button"
              :disabled="busy"
              class="admin-action"
              :aria-label="'Renouveler le lien pour ' + item.email"
              @click="confirm('renew', item)"
            >
              Renouveler le lien
            </button>
            <button
              type="button"
              :disabled="busy"
              class="admin-action"
              :aria-label="'Révoquer l’invitation de ' + item.email"
              @click="confirm('revoke', item)"
            >
              Révoquer
            </button>
          </div>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup lang="ts">
import type { AdminSessionTypes } from '@/domains/auth/adminSession'
import PermissionFields from '@/domains/auth/components/PermissionFields.vue'
import { useTeamInvitations } from '@/domains/auth/composables/useTeamInvitations'
import { describeGrants, expiration } from '@/domains/auth/invitations'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const { session } = defineProps<{ session: AdminSessionTypes }>()
const emit = defineEmits<{ refresh: [] }>()
const {
  local,
  pending,
  form,
  grants,
  editing,
  confirmation,
  result,
  busy,
  error,
  notice,
  start,
  back,
  close,
  toggle,
  confirm,
  submit,
  copy,
} = useTeamInvitations(session)

function returnToList() {
  close()
  refresh()
}
function refresh() {
  void submit(true)
  emit('refresh')
}
</script>
