import { createServerApp } from '../server/dist/runtime.js'

const { VERCEL_ENV, ADMIN_ENV } = process.env
const dev = VERCEL_ENV === 'preview' && ADMIN_ENV === 'dev'
const prod = VERCEL_ENV === 'production' && ADMIN_ENV === 'prod'
if (!dev && !prod) throw new Error('Unexpected Admin deployment environment')

export default createServerApp(process.env)
