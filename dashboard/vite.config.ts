import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import Icons from 'unplugin-icons/vite'
import { defineConfig } from 'vite'
import { version } from './package.json'
import { releaseLabel } from './src/domains/navigation/release'

const adminApi = process.env.EPOLIA_ADMIN_API_URL || 'http://127.0.0.1:3001'
if (!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(adminApi) || new URL(adminApi).port === '3000')
  throw new Error('Use a local Admin server for EPOLIA_ADMIN_API_URL')

export default defineConfig({
  define: {
    'import.meta.env.ADMIN_RELEASE': JSON.stringify(
      releaseLabel(version, process.env.ADMIN_ENV, process.env.ADMIN_BUILD_TAG),
    ),
    'import.meta.env.VITE_ADMIN_ENV': JSON.stringify(process.env.ADMIN_ENV ?? ''),
  },
  plugins: [vue(), tailwindcss(), Icons({ compiler: 'vue3' })],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
    // Keep the browser's host and port for the Admin API's same-origin check.
    proxy: { '/api': { target: adminApi, changeOrigin: false } },
  },
})
