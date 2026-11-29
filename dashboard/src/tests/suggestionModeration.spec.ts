// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { createAdminRouter } from '@/router'
import type { ISuggestionDto } from '@/domains/moderation/models/suggestion.dto'

const queuePath = '/api/admin/student-specialty-suggestions'
const pagePath = '/administration/demandes-prestations'
const loginPath = '/administration/connexion'
const domainId = 'catalogue:beaute-maquillage'
const date = '2026-11-29T13:00:00.000Z'
const request: ISuggestionDto = {
  id: 'f16305a7-d383-4ef4-9c65-cac9992d6469',
  domainId,
  name: 'Préparer un maquillage',
  description: 'Demande de démonstration',
  status: 'PENDING',
  createdAt: date,
  reviewedAt: null,
  serviceId: null,
  rejectionReason: null,
}

let app: VueWrapper | undefined

afterEach(() => {
  app?.unmount()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

async function openPage(path = pagePath) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const router = createAdminRouter(createMemoryHistory())
  await router.push(path)
  await router.isReady()
  app = mount(App, { attachTo: document.body, global: { plugins: [router] } })
  return app
}

async function submitLogin(page: VueWrapper) {
  await page.get('input[type="email"]').setValue('admin@example.test')
  await page.get('input[type="password"]').setValue('example-password')
  await page.get('form').trigger('submit')
  await flushPromises()
}

async function logInToModeration(page: VueWrapper) {
  await submitLogin(page)
  await vi.waitFor(() => expect(page.get('h1').text()).toBe('Demandes de prestations'))
  await flushPromises()
}

function mockApi(
  handler: (url: string, options: RequestInit) => Response | undefined,
  roles = ['ADMIN'],
  expiresIn = 3600,
) {
  const exp = Math.floor(Date.now() / 1000) + expiresIn
  const accessToken = `test.${btoa(JSON.stringify({ exp }))}.signature`
  const fetchStub = vi.fn(async (url: string, options: RequestInit) => {
    if (url === '/api/auth/login') return Response.json({ user: { roles }, accessToken })
    return handler(url, options) ?? Response.json([], { status: 200 })
  })
  vi.stubGlobal('fetch', fetchStub)
  return Object.assign(fetchStub, { accessToken })
}

describe('Modération des demandes de prestations', () => {
  it('ouvre la modération depuis Administration et protège la liste par le rôle ADMIN', async () => {
    const fetchStub = mockApi(() => undefined, ['STUDENT'])
    const page = await openPage('/administration')
    await page.get(`main a[href="${pagePath}"]`).trigger('click')
    await vi.waitFor(() => expect(page.get('h1').text()).toBe('Connexion administrateur'))
    expect(page.get('nav a[aria-current="location"]').text()).toBe('Administration Epolia')
    expect(fetchStub).not.toHaveBeenCalled()

    await submitLogin(page)
    expect(page.get('[role="alert"]').text()).toContain('compte administrateur')
    expect(fetchStub).toHaveBeenCalledTimes(1)
    expect(page.find('#moderation-queue-heading').exists()).toBe(false)
  })

  it('approuve uniquement la prestation du même domaine et traite séparément la remise de l’e-mail', async () => {
    const fetchStub = mockApi((url) => {
      if (url === queuePath) return Response.json([request])
      if (url === '/api/education-catalog/candidates') {
        return Response.json([
          {
            id: 'hors-cesu-110',
            domainId,
            family: 'Beauté et maquillage',
            label: 'PRÉPARER UN MAQUILLAGE',
          },
          { id: 'hors-cesu-111', domainId, family: 'Beauté et maquillage', label: 'Coiffure' },
          {
            id: 'hors-cesu-112',
            domainId: 'catalogue:autre',
            family: 'Autre',
            label: request.name,
          },
        ])
      }
      if (url.endsWith('/decision')) {
        return Response.json({ id: request.id, status: 'APPROVED', emailStatus: 'PENDING' })
      }
    })
    const page = await openPage()
    await logInToModeration(page)
    expect(page.text()).toContain('Beauté et maquillage')
    await page.get('button[aria-label^="Approuver"]').trigger('click')
    expect(document.activeElement?.textContent).toBe('Approuver la demande')
    expect(page.findAll('option').map((option) => option.attributes('value'))).toEqual([
      '',
      'hors-cesu-110',
    ])

    await page.get('form').trigger('submit')
    await flushPromises()
    const call = fetchStub.mock.calls.find(([url]) => url.endsWith('/decision'))
    expect(call?.[0]).toBe(`${queuePath}/${request.id}/decision`)
    expect(new Headers(call?.[1].headers).get('Authorization')).toBe(
      `Bearer ${fetchStub.accessToken}`,
    )
    expect(JSON.parse(String(call?.[1].body))).toEqual({
      status: 'APPROVED',
      serviceId: 'hors-cesu-110',
    })
    expect(page.get('[role="status"]').text()).toContain('Décision enregistrée. E-mail en attente.')
    expect(page.find('h3').exists()).toBe(false)
  })

  it('exige un motif, conserve la saisie après un échec et relance l’e-mail avec la décision enregistrée', async () => {
    const rejected = {
      ...request,
      status: 'REJECTED',
      reviewedAt: date,
      rejectionReason: 'Motif visible par l’étudiant',
    }
    let attempts = 0
    const fetchStub = mockApi((url) => {
      if (url === queuePath) return Response.json([request])
      if (url === `${queuePath}?email=pending`) return Response.json([rejected])
      if (url.endsWith('/decision')) {
        attempts++
        if (attempts === 1) return Response.json({ code: 'NETWORK' }, { status: 503 })
        return Response.json({
          id: request.id,
          status: 'REJECTED',
          emailStatus: attempts === 2 ? 'AWAITING_VERIFIED_EMAIL' : 'SENT',
        })
      }
    })
    const page = await openPage()
    await logInToModeration(page)
    await page.get('button[aria-label^="Refuser"]').trigger('click')
    expect(page.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    await page.get('textarea').setValue(`  ${rejected.rejectionReason}  `)
    await page.get('form').trigger('submit')
    await flushPromises()
    expect(page.get('[role="alert"]').text()).toContain('n’a pas pu être confirmée')
    expect(page.get<HTMLTextAreaElement>('textarea').element.value).toContain(
      rejected.rejectionReason,
    )
    await page.get('form').trigger('submit')
    await flushPromises()
    expect(page.get('[role="status"]').text()).toContain('vérification de l’adresse')
    await page
      .findAll('button')
      .find((button) => button.text() === 'E-mails en attente')!
      .trigger('click')
    await flushPromises()
    expect(page.text()).toContain(rejected.rejectionReason)
    await page.get('button[aria-label^="Relancer"]').trigger('click')
    await flushPromises()
    const retries = fetchStub.mock.calls.filter(([url]) => url.endsWith('/decision'))
    expect(retries).toHaveLength(3)
    expect(retries.map(([, options]) => JSON.parse(String(options.body)))).toEqual(
      Array.from({ length: 3 }, () => ({ status: 'REJECTED', reason: rejected.rejectionReason })),
    )
    expect(page.get('[role="status"]').text()).toContain(
      'E-mail accepté par le service de messagerie.',
    )
    expect(page.text()).toContain('Aucun e-mail en attente.')
  })

  it('suit la pagination et efface les demandes quand la session est refusée', async () => {
    const batch = Array.from({ length: 50 }, (_, index) => ({ ...request, id: `request-${index}` }))
    mockApi((url) => {
      if (url === queuePath) return Response.json(batch)
      if (url === `${queuePath}?after=request-49`)
        return Response.json({ code: 'UNAUTHORIZED' }, { status: 401 })
    })
    const page = await openPage()
    await logInToModeration(page)
    await page
      .findAll('button')
      .find((button) => button.text() === 'Afficher la suite')!
      .trigger('click')
    await vi.waitFor(() => expect(page.get('[role="alert"]').text()).toContain('Session expirée'))
    expect(page.text()).not.toContain(request.name)
    expect(page.get('h1').text()).toBe('Connexion administrateur')
  })

  it('retire les demandes dès l’expiration du jeton sans attendre une nouvelle requête', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date(date))
    const fetchStub = mockApi(
      (url) => (url === queuePath ? Response.json([request]) : undefined),
      ['ADMIN'],
      60,
    )
    const page = await openPage()
    await logInToModeration(page)
    expect(page.text()).toContain(request.name)
    const requestCount = fetchStub.mock.calls.length

    await vi.advanceTimersByTimeAsync(60_000)
    await flushPromises()
    expect(page.text()).not.toContain(request.name)
    expect(page.get('h1').text()).toBe('Connexion administrateur')
    expect(page.get('[role="alert"]').text()).toContain('Session expirée')
    expect(fetchStub.mock.calls).toHaveLength(requestCount)
  })

  it('annonce l’échec de la décision sur sa carte même après une erreur de chargement', async () => {
    let lists = 0
    mockApi((url) => {
      if (url === queuePath) {
        lists++
        return lists === 1 ? Response.json([request]) : Response.json({}, { status: 503 })
      }
      if (url.endsWith('/decision')) {
        return Response.json({ code: 'SPECIALTY_SUGGESTION_ALREADY_REVIEWED' }, { status: 409 })
      }
    })
    const page = await openPage()
    await logInToModeration(page)
    await page
      .findAll('button')
      .find((button) => button.text() === 'Actualiser les demandes')!
      .trigger('click')
    await flushPromises()
    await page.get('button[aria-label^="Refuser"]').trigger('click')
    await page.get('textarea').setValue('Motif fictif')
    await page.get('form').trigger('submit')
    await flushPromises()

    expect(page.get('[role="alert"]').text()).toContain('Les demandes n’ont pas pu être chargées')
    expect(page.get('li [role="alert"]').text()).toContain('La demande a changé')
    expect(page.get<HTMLTextAreaElement>('textarea').element.value).toBe('Motif fictif')
  })

  it('conserve la session pendant la navigation et protège l’accès après déconnexion', async () => {
    const fetchStub = mockApi((url) => (url === queuePath ? Response.json([request]) : undefined))
    const page = await openPage(`${loginPath}?redirect=//example.test`)
    await submitLogin(page)
    await vi.waitFor(() => expect(page.get('h1').text()).toBe('Administration Epolia'))
    await page.get(`main a[href="${pagePath}"]`).trigger('click')
    await vi.waitFor(() => expect(page.text()).toContain(request.name))
    expect(fetchStub.mock.calls.filter(([url]) => url === '/api/auth/login')).toHaveLength(1)

    await page
      .findAll('button')
      .find((button) => button.text() === 'Se déconnecter')!
      .trigger('click')
    await vi.waitFor(() => expect(page.get('h1').text()).toBe('Connexion administrateur'))
    expect(page.text()).not.toContain(request.name)
  })
})
