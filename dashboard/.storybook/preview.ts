import '@/assets/main.css'
import { setup, type Preview } from '@storybook/vue3-vite'
import { createMemoryHistory } from 'vue-router'
import { createAdminRouter } from '@/router'

setup((app) => {
  app.use(createAdminRouter(createMemoryHistory()))
})

export default { parameters: { layout: 'padded' } } satisfies Preview
