// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { createAdminRouter } from '@/router'
import { mockAdmin, submitPassword, submitCode, submitLogin } from '@/tests/adminFixture'

let app: VueWrapper
afterEach(() => {
  app?.unmount()
  document.body.replaceChildren()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function openPage(path = '/') {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const router = createAdminRouter(createMemoryHistory())
  await router.push(path)
  await router.isReady()
  app = mount(App, { attachTo: document.body, global: { plugins: [router] } })
  return router
}

const links = () => app.findAll('nav a').map((item) => item.text())
const checks = () => app.findAll<HTMLInputElement>('input[type=checkbox]')

it('requires both steps and keeps only marketing links until logout', async () => {
  const api = mockAdmin(undefined, ['MARKETING'])
  const router = await openPage()
  expect(app.find('nav').exists()).toBe(false)
  await submitPassword(app)
  expect(document.activeElement).toBe(app.get('input[name=code]').element)
  expect(app.find('input[type=password]').exists()).toBe(false)
  await submitCode(app, '000000')
  expect(app.get('[role=alert]').text()).toContain('Essayez le prochain code de votre application.')
  expect(app.find('nav').exists()).toBe(false)
  await submitCode(app)
  expect(links()).toEqual(['Accueil', 'Marketing'])
  expect(app.text()).not.toContain('Sprint 03')
  expect(app.get('main a[href="/marketing"]').text()).toBe('Visites depuis Instagram')
  expect(app.text()).not.toContain('Ouvrir le tableau GitHub')
  expect(app.find('main a[href^="/administration"]').exists()).toBe(false)
  await router.push('/administration')
  await flushPromises()
  expect(router.currentRoute.value.path).toBe('/')
  expect(app.text()).toContain('pas accès')
  expect(api.mock.calls.some(([url]) => url === '/api/admin/team')).toBe(false)
  await router.push('/marketing')
  await flushPromises()
  expect(app.text()).not.toContain('pas accès')
  await app.get('nav button').trigger('click')
  await flushPromises()
  expect(app.find('nav').exists()).toBe(false)
  expect(api.mock.calls.at(-1)).toMatchObject([
    '/api/admin/session',
    { method: 'DELETE', mode: 'same-origin', credentials: 'same-origin' },
  ])
  expect(api.mock.calls.every(([url]) => url.startsWith('/api/admin/'))).toBe(true)
  app.unmount()
  await openPage()
  expect(app.get('h1').text()).toBe('Connexion administrateur')
})

it.each([
  [401, 'Vérifiez votre adresse e-mail et votre mot de passe.'],
  [429, 'Veuillez patienter avant de réessayer.'],
] as const)(
  'guides sign-in after %s and keeps the password field focused',
  async (status, message) => {
    const api = mockAdmin()
    await openPage()
    api.mockResolvedValueOnce(Response.json({ message: 'Internal detail' }, { status }))
    await submitPassword(app)
    expect(app.get('[role=alert]').text()).toBe(message)
    expect(document.activeElement).toBe(app.get('input[type=password]').element)
    await submitPassword(app)
    expect(app.find('input[name=code]').exists()).toBe(true)
  },
)

it('keeps the session warning during navigation until the next successful read', async () => {
  const api = mockAdmin(undefined, ['MARKETING'])
  const router = await openPage()
  await submitLogin(app)
  api.mockResolvedValueOnce(new Response('Internal detail', { status: 503 }))
  await router.push('/marketing')
  await flushPromises()
  const message = 'Impossible de reprendre votre session. Actualisez la page.'
  expect(app.get('main [aria-live="polite"]').text()).toBe(message)
  expect(app.text().split(message)).toHaveLength(2)
  await router.push('/')
  await flushPromises()
  expect(app.text()).not.toContain(message)
})

it('preserves the logout warning after returning to an invitation through browser history', async () => {
  const api = mockAdmin(undefined, ['MARKETING'])
  const router = await openPage('/administration/invitation')
  await router.push('/administration/connexion')
  await submitLogin(app)
  router.back()
  await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/administration/invitation'))
  api.mockRejectedValueOnce(new Error('Internal detail'))
  await app.get('nav button').trigger('click')
  await flushPromises()
  const warning = 'Déconnexion non confirmée. Ne laissez pas cet appareil sans surveillance.'
  expect(app.get('main [aria-live="polite"]').text()).toBe(warning)
  expect(app.text().split(warning)).toHaveLength(2)
  expect(app.find('nav').exists()).toBe(false)
})

it('offers a refresh if the previous session cannot be loaded', async () => {
  mockAdmin().mockResolvedValueOnce(new Response('Internal detail', { status: 503 }))
  await openPage()
  expect(app.get('[role=alert]').text()).toBe(
    'Impossible de reprendre votre session. Actualisez la page.',
  )
  expect(app.find('nav').exists()).toBe(false)
})

it.each([503, 200])(
  'warns when logout is not confirmed by the expected response (%s)',
  async (status) => {
    const api = mockAdmin()
    await openPage()
    await submitLogin(app)
    api.mockResolvedValueOnce(new Response('Internal detail', { status }))
    await app.get('nav button').trigger('click')
    await flushPromises()
    expect(app.find('nav').exists()).toBe(false)
    expect(app.get('[role=alert]').text()).toBe(
      'Déconnexion non confirmée. Ne laissez pas cet appareil sans surveillance.',
    )
  },
)

it('prioritizes an unconfirmed revocation if profile loading and cleanup both fail', async () => {
  const api = mockAdmin()
  await openPage()
  await submitPassword(app)
  api
    .mockResolvedValueOnce(Response.json({}))
    .mockRejectedValueOnce(new Error('Profile'))
    .mockRejectedValueOnce(new Error('Logout'))
  await submitCode(app)
  expect(app.get('[role=alert]').text()).toBe(
    'Déconnexion non confirmée. Ne laissez pas cet appareil sans surveillance.',
  )
  expect(app.find('nav').exists()).toBe(false)
})

it('returns to password entry and revokes an unusable session after verification', async () => {
  const api = mockAdmin(undefined, ['UNKNOWN'])
  await openPage()
  await submitLogin(app)
  expect(app.get('[role=alert]').text()).toContain('Connexion indisponible')
  expect(document.activeElement).toBe(app.get('input[type=password]').element)
  expect(api.mock.calls.at(-1)?.[1].method).toBe('DELETE')
})

it('combines selected links and removes them on a visibility change and reload', async () => {
  const rights = ['MARKETING', 'STUDENT_RECORDS', 'REPORTS']
  const api = mockAdmin(undefined, rights)
  const router = await openPage('/administration')
  await submitLogin(app)
  expect(links()).toEqual(['Accueil', 'Marketing', 'Administration Epolia'])
  expect(app.findAll('main a').map((item) => item.text())).toEqual([
    'Dossiers étudiants',
    'SignalementsÀ venir',
  ])
  expect(app.text()).not.toContain('Accès de l’équipe')
  await router.push('/administration/signalements')
  expect(app.get('h1').text()).toBe('Signalements')
  rights.splice(1)
  document.dispatchEvent(new Event('visibilitychange'))
  await flushPromises()
  expect(links()).toEqual(['Accueil', 'Marketing'])
  expect(router.currentRoute.value.path).toBe('/')
  expect(api.mock.calls.some(([, options]) => options.method === 'DELETE')).toBe(false)
  app.unmount()
  await openPage('/marketing')
  expect(links()).toEqual(['Accueil', 'Marketing'])
  expect(api.mock.calls.filter(([url]) => url.endsWith('/verify'))).toHaveLength(1)
  expect(
    api.mock.calls.every(([, options]) => !new Headers(options.headers).has('Authorization')),
  ).toBe(true)
  expect(localStorage.length + sessionStorage.length).toBe(0)
})

it('gives a new account no sections until access is granted', async () => {
  mockAdmin(undefined, [])
  await openPage()
  await submitLogin(app)
  expect(links()).toEqual(['Accueil'])
  expect(app.text()).toContain('Aucune rubrique attribuée')
  expect(app.find('main a').exists()).toBe(false)
})

it('edits grants, restores unsaved choices and explains the last-admin protection', async () => {
  const api = mockAdmin((url, options) => {
    if (url === '/api/admin/team')
      return Response.json({
        accounts: [
          { id: 'first', email: 'admin@example.test', permissions: ['FULL'] },
          { id: 'member', email: 'member@example.test', permissions: ['MARKETING'] },
        ],
      })
    if (options.method === 'PUT')
      return url.includes('/first/')
        ? Response.json({ code: 'LAST_FULL_ACCESS' }, { status: 409 })
        : new Response(null, { status: 204 })
  })
  await openPage('/administration/equipe')
  await submitLogin(app)
  expect(app.text()).toContain('Accès de l’équipe')
  await app.get('select').setValue('member')
  const save = app.get('button[type=submit]')
  await checks()[5]!.setValue(true)
  expect(checks()[1]!.element.disabled).toBe(true)
  await checks()[5]!.setValue(false)
  expect(checks()[1]!.element.checked).toBe(true)
  expect(save.attributes('disabled')).toBeDefined()
  await checks()[2]!.setValue(true)
  expect(app.get<HTMLSelectElement>('select').element.disabled).toBe(true)
  await app
    .findAll('button')
    .find((b) => b.text() === 'Annuler les modifications')!
    .trigger('click')
  expect(app.get<HTMLSelectElement>('select').element.disabled).toBe(false)
  expect(document.activeElement).toBe(app.get('select').element)
  expect(checks()[2]!.element.checked).toBe(false)
  await checks()[2]!.setValue(true)
  await checks()[4]!.setValue(true)
  await app.get('form').trigger('submit')
  await flushPromises()
  const call = api.mock.calls.find(([, options]) => options.method === 'PUT')
  expect(call?.[0]).toBe('/api/admin/team/member/permissions')
  expect(JSON.parse(String(call?.[1].body))).toEqual({
    permissions: ['MARKETING', 'STUDENT_RECORDS', 'REPORTS'],
    expectedPermissions: ['MARKETING'],
  })
  expect(app.text()).toContain('Accès enregistrés')
  await app.get('select').setValue('first')
  await checks()[5]!.setValue(false)
  await app.get('form').trigger('submit')
  await flushPromises()
  expect(app.get('[role=alert]').text()).toContain('autre membre')
})

it('preserves marketing when a direct records request is denied', async () => {
  const rights = ['MARKETING', 'STUDENT_RECORDS']
  const api = mockAdmin(() => {
    rights.pop()
    return new Response(null, { status: 403 })
  }, rights)
  const router = await openPage('/administration/justificatifs-etudiants')
  await submitLogin(app)
  await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/'))
  expect(links()).toEqual(['Accueil', 'Marketing'])
  expect(api.mock.calls.some(([, options]) => options.method === 'DELETE')).toBe(false)
})

it('guards the team page and old shortcut even for a student reviewer', async () => {
  const api = mockAdmin(undefined, ['STUDENT_RECORDS'])
  const router = await openPage()
  await submitLogin(app)
  for (const path of ['/administration/equipe', '/administration#equipe']) {
    await router.push(path)
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/')
    expect(app.find('#equipe').exists()).toBe(false)
  }
  expect(api.mock.calls.some(([url]) => url.startsWith('/api/admin/team'))).toBe(false)
})

it('removes team data when full access is revoked and reports a stale edit', async () => {
  const rights = ['FULL']
  mockAdmin((url, options) => {
    if (url.endsWith('/permissions') && options.method === 'PUT')
      return Response.json({ code: 'PERMISSIONS_CHANGED' }, { status: 409 })
    if (url.endsWith('/team'))
      return Response.json({
        accounts: [{ id: 'one', email: 'editor@example.test', permissions: ['PROJECT'] }],
      })
    return Response.json({ invitations: [] })
  }, rights)
  const router = await openPage('/administration/equipe')
  await submitLogin(app)
  await app.get('select').setValue('one')
  await checks()[1]!.setValue(true)
  await app.get('form').trigger('submit')
  await flushPromises()
  expect(app.text()).toContain('ont changé entre-temps')
  expect(app.find('button[type=submit]').exists()).toBe(false)
  rights.splice(0, 1, 'STUDENT_RECORDS')
  document.dispatchEvent(new Event('visibilitychange'))
  await flushPromises()
  expect(router.currentRoute.value.path).toBe('/')
  expect(app.find('#equipe').exists()).toBe(false)
})

it('keeps the session during a temporary outage and drops it on server revocation', async () => {
  const api = mockAdmin(undefined, ['MARKETING'])
  await openPage()
  await submitLogin(app)
  api.mockResolvedValueOnce(new Response(null, { status: 503 }))
  document.dispatchEvent(new Event('visibilitychange'))
  await flushPromises()
  expect(links()).toEqual(['Accueil', 'Marketing'])
  expect(api.mock.calls.some(([, options]) => options.method === 'DELETE')).toBe(false)
  api.mockResolvedValueOnce(new Response(null, { status: 401 }))
  document.dispatchEvent(new Event('visibilitychange'))
  await flushPromises()
  expect(app.find('nav').exists()).toBe(false)
  expect(app.text()).toContain('Session expirée')
})
