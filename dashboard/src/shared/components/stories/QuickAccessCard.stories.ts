import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { markRaw } from 'vue'
import IconCatalog from '~icons/material-symbols/category-outline'
import QuickAccessCard from '@/shared/components/QuickAccessCard.vue'

const meta = {
  title: 'Shared/QuickAccessCard',
  component: QuickAccessCard,
  tags: ['autodocs'],
  args: {
    to: '/administration/prestations',
    icon: markRaw(IconCatalog),
    label: 'Mettre à jour les prestations',
  },
  argTypes: { icon: { control: false } },
  decorators: [() => ({ template: '<div class="max-w-xs"><story /></div>' })],
} satisfies Meta<typeof QuickAccessCard>
export default meta
type Story = StoryObj<typeof meta>

export const Standard: Story = {}
export const LibelleLong: Story = {
  args: { label: 'Consulter les livraisons de développement du sprint d’engagement' },
}
export const NavigationClavier: Story = {
  parameters: {
    docs: {
      description: { story: 'Atteindre la carte avec Tab, puis ouvrir la rubrique avec Entrée.' },
    },
  },
  render: (args) => ({
    components: { QuickAccessCard },
    setup: () => ({ args }),
    template: `<QuickAccessCard v-bind="args" /><RouterView v-if="$route.path !== '/'" />`,
  }),
}
