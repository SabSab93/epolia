import { createServerApp } from '../server/dist/runtime.js'

if (process.env.VERCEL_ENV !== 'preview' || process.env.ADMIN_ENV !== 'dev') {
  throw new Error('Expected the Admin DEV preview')
}

export default createServerApp(process.env)
