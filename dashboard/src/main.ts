import '@/assets/main.css'
import { createApp } from 'vue'
import App from '@/App.vue'
import { createAdminRouter } from '@/router'

const router = createAdminRouter()
const app = createApp(App).use(router)
router.isReady().then(() => app.mount('#app'))
