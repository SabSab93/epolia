import type { Meta, StoryObj } from '@storybook/vue3-vite'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const meta = {
  title: 'Shared/BaseCard',
  component: BaseCard,
  tags: ['autodocs'],
  decorators: [() => ({ template: '<div class="max-w-md"><story /></div>' })],
} satisfies Meta<typeof BaseCard>
export default meta
type Story = StoryObj<typeof meta>

export const Simple: Story = {
  render: () => ({ components: { BaseCard }, template: '<BaseCard>Un contenu court</BaseCard>' }),
}
export const AvecSource: Story = {
  render: () => ({
    components: { BaseCard, BaseTitle },
    template: `<BaseCard>
      <template #header><BaseTitle>Livrable du sprint</BaseTitle></template>
      <p>Un intitulé suffisamment long pour vérifier le retour à la ligne sur un écran étroit.</p>
      <template #actions><a href="https://github.com/SabSab93/epolia/issues/8" class="inline-flex min-h-epolia-2xl items-center text-epolia-primary underline">GitHub · Epolia #8</a></template>
    </BaseCard>`,
  }),
}
