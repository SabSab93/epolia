import type { StorybookConfig } from '@storybook/vue3-vite'

export default {
  stories: ['../src/shared/components/stories/*.stories.ts'],
  addons: ['@storybook/addon-docs'],
  framework: { name: '@storybook/vue3-vite', options: { docgen: 'vue-component-meta' } },
} satisfies StorybookConfig
