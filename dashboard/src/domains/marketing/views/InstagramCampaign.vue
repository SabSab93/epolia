<template>
  <div class="grid min-w-0 grid-cols-1 gap-epolia-lg">
    <header class="flex flex-wrap items-center justify-between gap-epolia-md">
      <BaseTitle level="h1">{{ sections.campaigns.title }}</BaseTitle>
      <RouterLink class="admin-action inline-flex items-center" :to="marketing.path"
        >Voir les visites</RouterLink
      >
    </header>
    <BaseCard>
      <template #header>
        <BaseTitle>Lien Instagram</BaseTitle>
        <p class="admin-error">Lien réservé aux essais DEV. Ne pas publier sur Instagram.</p>
      </template>
      <dl class="grid grid-cols-1 gap-epolia-md md:grid-cols-3">
        <div>
          <dt>Source</dt>
          <dd class="font-bold">instagram</dd>
        </div>
        <div>
          <dt>Canal</dt>
          <dd class="font-bold">social</dd>
        </div>
        <div>
          <dt>Campagne</dt>
          <dd class="font-bold">{{ campaign }}</dd>
        </div>
      </dl>
      <label class="mt-epolia-sm grid min-w-0 gap-epolia-xs font-semibold"
        >Lien de test
        <textarea
          ref="input"
          class="admin-field break-all"
          rows="4"
          readonly
          :value="instagramUrl"
          spellcheck="false"
        ></textarea>
      </label>
      <div class="flex flex-wrap gap-epolia-xs">
        <button class="admin-action admin-action-primary" @click="copy">
          Copier le lien de test
        </button>
        <a
          :href="instagramUrl"
          class="admin-action inline-flex items-center"
          target="_blank"
          rel="noopener noreferrer"
          >Tester l’accueil DEV (nouvel onglet)</a
        >
      </div>
      <p role="status">{{ notice }}</p>
      <p class="text-epolia-text-secondary">
        Les paramètres UTM indiquent l’origine de la visite. La mesure des sessions est désactivée
        sur cette page de test.
      </p>
    </BaseCard>
    <RouterLink to="/" class="admin-action inline-flex w-fit items-center"
      >Retour au tableau de bord</RouterLink
    >
  </div>
</template>
<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { marketing, sections } from '@/domains/navigation/spaces'
import { campaign } from '@/domains/marketing/composables/useInstagramReport'
import {
  instagramUrl,
  useInstagramCampaign,
} from '@/domains/marketing/composables/useInstagramCampaign'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
const { notice, input, copy } = useInstagramCampaign()
</script>
