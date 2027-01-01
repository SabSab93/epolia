// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { QrcodeSvg } from 'qrcode.vue'
import { createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { createAdminRouter } from '@/router'
import { mockAdmin, submitLogin } from '@/tests/adminFixture'
import { invitationPath } from '@/domains/navigation/spaces'

const endpoint = '/api/admin/team/invitations'
const token = 'i'.repeat(43)
const invite = {
  firstName: 'Anne',
  lastName: 'Test',
  email: 'a@example.invalid',
  permissions: ['MARKETING'],
  id: 'first',
  expiresAt: new Date(Date.now() + 86400000).toISOString(),
}
let app: VueWrapper
afterEach(() => {
  app?.unmount()
  document.body.replaceChildren()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
async function openPage(path: string) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const router = createAdminRouter(createMemoryHistory())
  await router.push(path)
  await router.isReady()
  app = mount(App, { attachTo: document.body, global: { plugins: [router] } })
  await flushPromises()
  return router
}
async function click(label: string) {
  const button = app.findAll('button').find((item) => item.text() === label)
  expect(button, label).toBeDefined()
  await button!.trigger('click')
  await flushPromises()
}

it('previews grants, generates a private link, renews and revokes it', async () => {
  const api = mockAdmin((url, options) => {
    if (url === '/api/admin/team') return Response.json({ accounts: [] })
    if (url === endpoint && options.method === 'GET') return Response.json({ invitations: [] })
    if (url === endpoint) return Response.json({ invitation: invite, token })
    if (url === endpoint + '/first/renew')
      return Response.json({ invitation: { ...invite, id: 'new' }, token: 'j'.repeat(43) })
    if (url === endpoint + '/new' && options.method === 'DELETE')
      return new Response(null, { status: 204 })
  })
  await openPage('/administration/equipe')
  await submitLogin(app)
  await click('Invitations')
  expect(app.get('select').isVisible()).toBe(false)
  await click('Inviter un membre')
  const form = app.get('section[aria-label="Invitations"] form')
  expect(document.activeElement).toBe(form.get('input[name=firstName]').element)
  for (const name of ['firstName', 'lastName', 'email'] as const)
    await form.get('input[name=' + name + ']').setValue(invite[name])
  const checks = form.findAll<HTMLInputElement>('input[type=checkbox]')
  expect(checks.every((c) => !c.element.checked)).toBe(true)
  await checks[1]!.setValue(true)
  await checks[5]!.setValue(true)
  await checks[5]!.setValue(false)
  expect(checks[1]!.element.checked).toBe(true)
  await form.trigger('submit')
  expect(app.text()).toContain('Anne Test')
  expect(app.text()).toContain('Marketing')
  expect(api.mock.calls.filter(([url]) => url === endpoint)).toHaveLength(1)
  await click('Générer le lien')
  const post = api.mock.calls.find(([url, opts]) => url === endpoint && opts.method === 'POST')!
  expect(JSON.parse(String(post[1].body))).toEqual({
    firstName: 'Anne',
    lastName: 'Test',
    email: invite.email,
    permissions: ['MARKETING'],
  })
  const link = () => app.get<HTMLInputElement>('main input[readonly]').element.value
  expect(link()).toBe(location.origin + invitationPath + '#' + token)
  await click('Copier le lien')
  expect(app.text()).toMatch(/Lien copié|Copie automatique indisponible/)
  await click('Fermer')
  expect(app.html()).not.toContain(token)
  await click('Renouveler le lien')
  await click('Générer le lien')
  expect(link()).toContain('#' + 'j'.repeat(43))
  await click('Fermer')
  await click('Révoquer')
  await click('Confirmer la révocation')
  expect(app.text()).toContain('Invitation révoquée')
  expect(app.text()).not.toContain(invite.email)
})

it('strips the fragment, handles an invalid code and submits credentials only', async () => {
  let attempts = 0
  const api = mockAdmin((url) => {
    if (url.endsWith('/preview'))
      return Response.json({ invitation: invite, secret: 'A'.repeat(32), setup: 'opaque' })
    if (url.endsWith('/activate'))
      return ++attempts === 1
        ? new Response(null, { status: 422 })
        : new Response(null, { status: 204 })
  })
  const router = await openPage(invitationPath + '#' + token)
  expect(router.currentRoute.value.hash).toBe('')
  expect(api.mock.calls[0]![0]).toBe('/api/admin/invitations/preview')
  expect(new Headers(api.mock.calls[0]![1].headers).get('Authorization')).toBe('Bearer ' + token)
  expect(app.text()).toContain('Anne Test')
  expect(app.find('input[type=email]').exists()).toBe(false)
  expect(app.find('svg[role=img]').exists()).toBe(true)
  const uri = String(app.getComponent(QrcodeSvg).props('value'))
  expect(uri.startsWith('otpauth://totp/Epolia:')).toBe(true)
  expect(new URL(uri).searchParams.get('issuer')).toBe('Epolia')
  expect(app.find('nav').exists()).toBe(false)
  const password = 'one-time-fixture'
  await app.get('input[name=password]').setValue(password)
  await app.get('input[name=confirm]').setValue('other-fixture')
  await app.get('form').trigger('submit')
  expect(app.text()).toContain('ne correspondent pas')
  expect(attempts).toBe(0)
  await app.get('input[name=confirm]').setValue(password)
  for (const code of ['123456', '654321']) {
    await app.get('input[name=code]').setValue(code)
    await app.get('form').trigger('submit')
    await flushPromises()
    expect(JSON.parse(String(api.mock.calls.at(-1)?.[1].body))).toEqual({
      password,
      code,
      setup: 'opaque',
    })
    if (attempts === 1) {
      expect(app.get('[role=alert]').text()).toBe('Essayez le prochain code de votre application.')
      expect(document.activeElement).toBe(app.get('input[name=code]').element)
    }
  }
  expect(app.text()).toContain('Votre compte est actif')
  expect(app.html()).not.toContain('A'.repeat(32))
  expect(app.get('main a').attributes('href')).toBe('/administration/connexion')
})

it.each([
  ['', 'Rouvrez le lien complet reçu dans votre invitation.'],
  [
    '#' + token,
    'Ce lien ne permet pas de continuer. Demandez une nouvelle invitation si nécessaire.',
  ],
])('denies activation for a missing or expired link %s', async (hash, message) => {
  const api = mockAdmin(() => new Response(null, { status: 410 }))
  await openPage(invitationPath + hash)
  expect(app.text()).toContain(message)
  expect(app.find('input').exists()).toBe(false)
  expect(api).toHaveBeenCalledTimes(hash ? 1 : 0)
})

it('offers a retry without revealing the reason for an invitation delay', async () => {
  mockAdmin(() => new Response('Internal detail', { status: 429 }))
  await openPage(invitationPath + '#' + token)
  expect(app.get('[role=alert]').text()).toBe('Veuillez patienter avant de réessayer.')
  expect(app.text()).toContain('Réessayer')
})

it('offers a list refresh for a team invitation that is no longer available', async () => {
  mockAdmin((url, options) => {
    if (url === '/api/admin/team') return Response.json({ accounts: [] })
    if (url === endpoint && options.method === 'GET')
      return Response.json({ invitations: [invite] })
    if (url === endpoint + '/first/renew') return new Response('Internal detail', { status: 410 })
  })
  await openPage('/administration/equipe')
  await submitLogin(app)
  await click('Invitations')
  await click('Renouveler le lien')
  await click('Générer le lien')
  expect(app.text()).toContain('Cette invitation n’est plus disponible. Actualisez la liste.')
  expect(app.text()).not.toContain('Internal detail')
})

it('hides invitation management from Marketing users', async () => {
  const api = mockAdmin(undefined, ['MARKETING'])
  await openPage('/administration/equipe')
  await submitLogin(app)
  expect(app.text()).not.toContain('Inviter un membre')
  expect(api.mock.calls.some(([url]) => url.startsWith(endpoint))).toBe(false)
})

it('replaces an invitation in the same tab and keeps skip links harmless', async () => {
  let count = 0
  mockAdmin(() =>
    Response.json({
      invitation: { ...invite, firstName: ++count === 1 ? 'Anne' : 'Marie' },
      secret: 'A'.repeat(32),
      setup: 'setup',
    }),
  )
  const router = await openPage(invitationPath + '#' + token)
  expect(app.text()).toContain('Anne Test')
  await app.get('input[name=password]').setValue('private-fixture')
  await router.push(invitationPath + '#contenu')
  expect(count).toBe(1)
  await router.push(invitationPath + '#' + 'b'.repeat(43))
  await flushPromises()
  expect(app.text()).toContain('Marie Test')
  expect(app.text()).not.toContain('Anne Test')
  expect(router.currentRoute.value.hash).toBe('')
  expect(app.get<HTMLInputElement>('input[name=password]').element.value).toBe('')
})
it('refreshes checked permissions without overwriting an unsaved selection', async () => {
  let permissions = ['MARKETING']
  mockAdmin((url) =>
    url === endpoint
      ? Response.json({ invitations: [] })
      : Response.json({ accounts: [{ id: 'one', email: invite.email, permissions }] }),
  )
  await openPage('/administration/equipe')
  await submitLogin(app)
  await app.get('select').setValue('one')
  const checks = app.findAll<HTMLInputElement>('input[type=checkbox]')
  expect(checks[1]!.element.checked).toBe(true)
  permissions = ['PROJECT']
  await click('Invitations')
  await click('Actualiser les invitations')
  await click('Membres et droits')
  expect(checks[0]!.element.checked).toBe(false)
  await click('Actualiser les comptes')
  expect(checks[0]!.element.checked).toBe(true)
  expect(checks[1]!.element.checked).toBe(false)
  expect(app.get('button[type=submit]').attributes('disabled')).toBeDefined()
  await checks[1]!.setValue(true)
  await click('Invitations')
  await click('Actualiser les invitations')
  await click('Membres et droits')
  expect(checks[1]!.element.checked).toBe(true)
  expect(
    app
      .findAll('button')
      .find((b) => b.text() === 'Actualiser les comptes')!
      .attributes('disabled'),
  ).toBeDefined()
})
