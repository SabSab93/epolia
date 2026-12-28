import { vi } from 'vitest'
import { flushPromises, type VueWrapper } from '@vue/test-utils'

export function mockAdmin(
  handler: (url: string, options: RequestInit) => Response | Promise<Response> | undefined = () =>
    undefined,
  permissions = ['FULL'],
  expiresIn = 3600,
) {
  let authenticated = false
  const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString()
  const api = vi.fn(async (url: string, options: RequestInit) => {
    if (url === '/api/admin/login')
      return Response.json({ challenge: 'test', expiresAt }, { status: 202 })
    if (url === '/api/admin/verify') {
      const input = JSON.parse(String(options.body))
      authenticated = input.code === '123456' && input.challenge === 'test'
      return authenticated ? Response.json({ expiresAt }) : new Response(null, { status: 401 })
    }
    if (url === '/api/admin/session') {
      if (!authenticated || new Headers(options.headers).get('X-Epolia-Admin') !== '1')
        return new Response(null, { status: 401 })
      if (options.method === 'DELETE') {
        authenticated = false
        return new Response(null, { status: 204 })
      }
      return Response.json({ id: 'first', email: 'admin@example.test', permissions, expiresAt })
    }
    return handler(url, options) ?? Response.json([])
  })
  vi.stubGlobal('fetch', api)
  return api
}

export async function submitPassword(page: VueWrapper) {
  await page.get('input[type=email]').setValue('admin@example.test')
  await page.get('input[type=password]').setValue('example-password')
  await page.get('form').trigger('submit')
  await flushPromises()
}

export async function submitCode(page: VueWrapper, code = '123456') {
  await page.get('input[name=code]').setValue(code)
  await page.get('form').trigger('submit')
  await flushPromises()
}

export async function submitLogin(page: VueWrapper) {
  await submitPassword(page)
  await submitCode(page)
}
