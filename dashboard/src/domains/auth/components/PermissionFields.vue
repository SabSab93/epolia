<template>
  <fieldset :disabled="disabled" class="grid gap-epolia-xs sm:grid-cols-2">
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
        @change="$emit('toggle', permission)"
      />
      {{ permissionLabels[permission] }}
    </label>
  </fieldset>
  <p class="text-epolia-text-secondary">
    {{
      grants.includes('FULL')
        ? 'L’accès complet inclut toutes les rubriques et la gestion des accès de l’équipe.'
        : grants.length
          ? 'Les changements s’appliquent au prochain accès à une rubrique.'
          : 'Ce compte pourra se connecter mais ne verra aucune rubrique.'
    }}
  </p>
</template>
<script setup lang="ts">
import { permissions, permissionLabels, type PermissionTypes } from '@/domains/auth/adminSession'
defineProps<{ grants: PermissionTypes[]; disabled: boolean }>()
defineEmits<{ toggle: [permission: PermissionTypes] }>()
</script>
