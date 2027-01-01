// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { mockAdmin, submitLogin } from '@/tests/adminFixture'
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

async function logInToModeration(page: VueWrapper) {
  await submitLogin(page)
  await vi.waitFor(() => expect(page.get('h1').text()).toBe('Demandes de prestations'))
  await flushPromises()
}

describe('Modération des demandes de prestations', () => {
  it.each(['/', '/administration'])('offers the queue to SERVICES alone at %s', async (path) => {
    mockAdmin(undefined, ['SERVICES'])
    const page = await openPage(path)
    await submitLogin(page)
    await vi.waitFor(() =>
      expect(page.get('main a[href="' + pagePath + '"]').text()).toBe('Demandes de prestations'),
    )
    expect(page.get('main a[href="/administration/prestations"]').text()).toContain('À venir')
    expect(page.get('main').text()).not.toContain('Dossiers étudiants')
  })

  it('discards a late queue after catalog access is revoked', async () => {
    let finish!: (response: Response) => void
    const late = new Promise<Response>((resolve) => {
      finish = resolve
    })
    mockAdmin((url) => {
      if (url === queuePath) return late
      if (url.endsWith('/catalog')) return new Response(null, { status: 403 })
    })
    const page = await openPage()
    await logInToModeration(page)
    finish(Response.json([request]))
    await flushPromises()
    expect(page.text()).toContain('Accès aux demandes refusé')
    expect(page.text()).not.toContain(request.name)
    expect(page.text()).not.toContain('Chargement')
  })

  it.each([401, 403])('clears private text on catalog failure %i', async (status) => {
    let calls = 0
    mockAdmin((url) => {
      if (url === queuePath) return Response.json([request])
      if (url.endsWith('/catalog') && calls++ > 0) return new Response(null, { status })
    })
    const page = await openPage()
    await logInToModeration(page)
    await page.get('button[aria-label^="Refuser"]').trigger('click')
    await page.get('textarea').setValue('Private draft')
    await page
      .findAll('button')
      .find((button) => button.text() === 'Actualiser le catalogue')!
      .trigger('click')
    await flushPromises()
    expect(page.text()).not.toContain(request.name)
    expect(page.find('textarea').exists()).toBe(false)
    expect(page.text()).not.toContain('Catalogue indisponible')
  })

  it('allows selection when the matching service appears after refresh', async () => {
    const item = {
      id: 'hors-cesu-123',
      domainId,
      family: 'Beauté et maquillage',
      label: request.name,
    }
    let catalog: (typeof item)[] = []
    mockAdmin((url) => {
      if (url === queuePath) return Response.json([request])
      if (url.endsWith('/catalog')) return Response.json(catalog)
    })
    const page = await openPage()
    await logInToModeration(page)
    await page.get('button[aria-label^="Approuver"]').trigger('click')
    expect(page.text()).toContain('Aucune prestation du même nom')
    expect(page.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    catalog = [item]
    await page
      .findAll('button')
      .find((button) => button.text() === 'Actualiser le catalogue')!
      .trigger('click')
    await flushPromises()
    await page.get('select').setValue(item.id)
    expect(page.get('button[type="submit"]').attributes('disabled')).toBeUndefined()
    await page
      .findAll('button')
      .find((button) => button.text() === 'Annuler')!
      .trigger('click')
    expect(document.activeElement).toBe(page.get('button[aria-label^="Approuver"]').element)
  })

  it('reloads a saved refusal from the email queue after signing back in', async () => {
    const rejectionReason = 'Sample rejection'
    mockAdmin(
      (url) => {
        if (url === queuePath + '?email=pending')
          return Response.json([
            { ...request, status: 'REJECTED', reviewedAt: date, rejectionReason },
          ])
      },
      ['SERVICES'],
    )
    const page = await openPage()
    await logInToModeration(page)
    async function readQueue() {
      await page
        .findAll('button')
        .find((button) => button.text() === 'E-mails en attente')!
        .trigger('click')
      await flushPromises()
      expect(page.text()).toContain(rejectionReason)
    }
    await readQueue()
    await page
      .findAll('button')
      .find((button) => button.text() === 'Se déconnecter')!
      .trigger('click')
    await vi.waitFor(() => expect(page.get('h1').text()).toBe('Connexion administrateur'))
    expect(page.text()).not.toContain(rejectionReason)
    await submitLogin(page)
    await flushPromises()
    if (page.find('main a[href="' + pagePath + '"]').exists())
      await page.get('main a[href="' + pagePath + '"]').trigger('click')
    await vi.waitFor(() => expect(page.get('h1').text()).toBe('Demandes de prestations'))
    await readQueue()
  })

  it('offers the same guidance for an unavailable queue without displaying the response', async () => {
    mockAdmin((url) => {
      if (url === queuePath)
        return Response.json(
          { code: 'BUSINESS_API_PENDING', message: 'Internal detail' },
          { status: 503 },
        )
    })
    const page = await openPage()
    await logInToModeration(page)
    expect(page.get('[role=alert]').text()).toBe(
      'Les demandes ne sont pas disponibles pour le moment.',
    )
    expect(page.text()).not.toContain('Internal detail')
  })

  it('distinguishes an unavailable catalog from a missing match', async () => {
    mockAdmin((url) => {
      if (url === queuePath) return Response.json([request])
      if (url.endsWith('/catalog'))
        return Response.json({ code: 'BUSINESS_API_PENDING' }, { status: 503 })
    })
    const page = await openPage()
    await logInToModeration(page)
    await page.get('button[aria-label^="Approuver"]').trigger('click')
    expect(page.text()).toContain('Catalogue indisponible')
    expect(page.text()).not.toContain('Aucune prestation du même nom')
    expect(page.get('button[type="submit"]').attributes('disabled')).toBeDefined()
  })

  it('rejects direct moderation access without the services grant', async () => {
    const fetchStub = mockAdmin(undefined, ['MARKETING'])
    const page = await openPage()
    expect(page.find('nav').exists()).toBe(false)
    expect(fetchStub.mock.calls.map(([url]) => url)).toEqual(['/api/admin/session'])
    await submitLogin(page)
    expect(page.get('[aria-live="polite"]').text()).toContain('pas accès')
    expect(fetchStub.mock.calls.some(([url]) => url.startsWith(queuePath))).toBe(false)
    expect(page.find('#moderation-queue-heading').exists()).toBe(false)
  })

  it('approuve uniquement la prestation du même domaine et traite séparément la remise de l’e-mail', async () => {
    const fetchStub = mockAdmin((url) => {
      if (url === queuePath) return Response.json([request])
      if (url === queuePath + '/catalog') {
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
    expect(new Headers(call?.[1].headers).get('X-Epolia-Admin')).toBe('1')
    expect(new Headers(call?.[1].headers).has('Authorization')).toBe(false)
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
    const fetchStub = mockAdmin((url) => {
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
    mockAdmin((url) => {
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
    const fetchStub = mockAdmin(
      (url) => (url === queuePath ? Response.json([request]) : undefined),
      ['FULL'],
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
    mockAdmin((url) => {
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

    expect(page.get('[role="alert"]').text()).toContain(
      'Les demandes ne sont pas disponibles pour le moment.',
    )
    expect(page.get('li [role="alert"]').text()).toContain('La demande a changé')
    expect(page.get<HTMLTextAreaElement>('textarea').element.value).toBe('Motif fictif')
  })

  it('conserve la session pendant la navigation et protège l’accès après déconnexion', async () => {
    const fetchStub = mockAdmin((url) => (url === queuePath ? Response.json([request]) : undefined))
    const page = await openPage(`${loginPath}?redirect=//example.test`)
    await submitLogin(page)
    await vi.waitFor(() => expect(page.get('h1').text()).toBe('Tableau de bord'))
    await page.get(`main a[href="${pagePath}"]`).trigger('click')
    await vi.waitFor(() => expect(page.text()).toContain(request.name))
    expect(fetchStub.mock.calls.filter(([url]) => url === '/api/admin/login')).toHaveLength(1)

    await page
      .findAll('button')
      .find((button) => button.text() === 'Se déconnecter')!
      .trigger('click')
    await vi.waitFor(() => expect(page.get('h1').text()).toBe('Connexion administrateur'))
    expect(page.text()).not.toContain(request.name)
  })
})
