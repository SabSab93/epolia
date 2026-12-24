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
        <p v-if="link?.test" class="rounded-epolia bg-epolia-apricot p-epolia-sm">
          Essai DEV · Ce lien ouvre le site de test. Ne le publiez pas sur Instagram.
        </p>
        <p v-else-if="link" class="text-epolia-text-secondary">
          PROD · Ce lien ouvre l’accueil public.
        </p>
        <p v-else role="status">
          L’adresse de l’accueil public n’est pas configurée ou n’est pas valide. La copie et
          l’ouverture du lien sont désactivées.
        </p>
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
      <template v-if="link">
        <label class="mt-epolia-sm grid min-w-0 gap-epolia-xs font-semibold"
          >{{ link.test ? 'Lien de test' : 'Lien de campagne' }}
          <textarea
            ref="input"
            class="admin-field break-all"
            rows="4"
            readonly
            :value="link.url"
            spellcheck="false"
          ></textarea>
        </label>
        <div class="flex flex-wrap gap-epolia-xs">
          <button class="admin-action admin-action-primary" @click="copy">
            {{ link.test ? 'Copier le lien de test' : 'Copier le lien de campagne' }}
          </button>
          <a
            :href="link.url"
            class="admin-action inline-flex items-center"
            target="_blank"
            rel="noopener noreferrer"
            >{{ link.test ? 'Tester l’accueil DEV' : 'Ouvrir l’accueil PROD' }} (nouvel onglet)</a
          >
        </div>
        <p role="status">{{ notice }}</p>
        <p class="text-epolia-text-secondary">
          Les paramètres UTM indiquent l’origine de la visite. Le lien seul ne déclenche aucune
          collecte.
        </p>
      </template>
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
import { useInstagramCampaign } from '@/domains/marketing/composables/useInstagramCampaign'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
const { notice, input, copy, link } = useInstagramCampaign()
</script>
