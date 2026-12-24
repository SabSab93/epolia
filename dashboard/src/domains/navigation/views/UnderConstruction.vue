<template>
  <div class="grid grid-cols-1 justify-items-start gap-epolia-lg">
    <RouterLink
      :to="administration.path"
      class="inline-flex min-h-epolia-2xl items-center gap-epolia-xs rounded-epolia text-epolia-body-small font-semibold text-epolia-primary hover:underline"
    >
      <BaseIcon :icon="IconBack" :size="20" />Retour à l’administration
    </RouterLink>
    <BaseTitle level="h1" class="min-w-0 max-w-full">{{ title }}</BaseTitle>
    <BaseCard class="w-full">
      <div class="flex flex-wrap items-center gap-epolia-md py-epolia-lg">
        <span class="rounded-epolia bg-epolia-secondary-hover p-epolia-sm text-epolia-primary"
          ><BaseIcon :icon="icon"
        /></span>
        <p>En cours de construction</p>
      </div>
    </BaseCard>
  </div>
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import { administration } from '@/domains/navigation/spaces'
import { RouterLink } from 'vue-router'
import IconBack from '~icons/material-symbols/arrow-back'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

defineProps<{ title: string; icon: Component }>()
</script>
