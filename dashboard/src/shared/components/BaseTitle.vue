<template>
  <component :is="level" class="base-title">
    <slot />
  </component>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    level?: 'h1' | 'h2' | 'h3' | 'h4'
  }>(),
  { level: 'h2' },
)
</script>

<style scoped>
.base-title {
  font-family: var(--font-epolia-heading);
  font-stretch: 100%;
  line-height: var(--leading-epolia-title);
  overflow-wrap: break-word;
}

h1.base-title {
  font-size: var(--text-epolia-title-lg);
  font-weight: var(--font-weight-epolia-h1);
}

h2.base-title {
  font-size: var(--text-epolia-title-md);
  font-weight: var(--font-weight-epolia-h2);
  font-stretch: 75%;
}

h3.base-title {
  font-size: var(--text-epolia-title-sm);
  font-weight: var(--font-weight-epolia-h3);
}

h4.base-title {
  font-size: var(--text-epolia-title-xs);
  font-weight: var(--font-weight-epolia-h4);
}
</style>
