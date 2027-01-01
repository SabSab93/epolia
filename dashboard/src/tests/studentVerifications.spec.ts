// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { fetchStudentDocument } from '@/domains/verifications/api/studentVerificationApi'
import { mockAdmin, submitLogin } from '@/tests/adminFixture'
import App from '@/App.vue'
import { createAdminRouter } from '@/router'
import type { IStudentVerificationDto } from '@/domains/verifications/models/studentVerification.dto'

const pagePath = '/administration/justificatifs-etudiants'
const queue = '/api/admin/student-verifications?reviewable=true'
const clean: IStudentVerificationDto = {
  id: 'a47c821d-1e74-4245-a3d1-1b358a1d0a11',
  firstName: 'Camille',
  lastName: 'Martin',
  scanStatus: 'CLEAN',
  status: 'PENDING',
  createdAt: new Date().toISOString(),
  validFrom: '2026-09-01',
  validUntil: '2027-08-31',
}

let app: VueWrapper | undefined
afterEach(() => {
  app?.unmount()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function mockApi(handler: (url: string, options: RequestInit) => Response, permissions = ['FULL']) {
  const api = mockAdmin(handler, permissions)
  return { api }
}

function list(...items: IStudentVerificationDto[]) {
  return Response.json({ items, nextCursor: null })
}

const detailPath = '/api/admin/student-verifications/' + clean.id
const detailRequest = detailPath + '?reviewable=true'

async function openPage() {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const router = createAdminRouter(createMemoryHistory())
  await router.push(pagePath)
  await router.isReady()
  app = mount(App, { attachTo: document.body, global: { plugins: [router] } })
  expect(app.get('h1').text()).toBe('Connexion administrateur')
  return app
}

async function logIn(page: VueWrapper) {
  await submitLogin(page)
  await vi.waitFor(() => expect(page.get('h1').text()).toBe('Dossiers à traiter'))
  await flushPromises()
}

async function openDetail(page: VueWrapper) {
  await page.get('#verification-open-' + clean.id).trigger('click')
  await flushPromises()
}

function button(page: VueWrapper, name: string) {
  return page.findAll('button').find((control) => control.text() === name)
}

describe('Private document downloads', () => {
  const binary = 'application/octet-stream'

  function download(disposition: string, type = binary) {
    mockApi(
      () =>
        new Response('fixture', {
          headers: {
            'Content-Disposition': disposition,
            'Content-Type': type,
          },
        }),
    )
    return fetchStudentDocument(new AbortController().signal, clean.id)
  }

  it.each(['pdf', 'jpg', 'png'])(
    'accepts a safe unquoted %s attachment from Express',
    async (extension) => {
      const name = 'justificatif.' + extension
      await expect(download('attachment; filename=' + name)).resolves.toMatchObject({ name })
    },
  )

  it.each([
    ['inline; filename=justificatif.pdf', binary],
    ['attachment; filename=../justificatif.pdf', binary],
    ['attachment; filename="justificatif.pdf', binary],
    ['attachment; filename=justificatif.png"', binary],
    ['attachment; filename=justificatif.jpg.exe', binary],
    ['attachment; filename=justificatif.pdf; filename=other.pdf', binary],
    ['attachment; filename=justificatif.pdf', 'text/html'],
  ])('rejects invalid %s or %s', async (disposition, type) => {
    await expect(download(disposition, type)).rejects.toThrow('Justificatif invalide')
  })
})

describe('Dossiers étudiants à traiter', () => {
  it('protège la file avec la connexion administrateur', async () => {
    const { api } = mockApi(() => list(), ['MARKETING'])
    const page = await openPage()
    expect(api.mock.calls.map(([url]) => url)).toEqual(['/api/admin/session'])

    await submitLogin(page)
    await flushPromises()
    expect(page.get('[aria-live="polite"]').text()).toContain('pas accès')
    expect(api.mock.calls.some(([url]) => url === queue)).toBe(false)
  })

  it('affiche les noms des dossiers traitables et garde les autres hors de la file', async () => {
    const unscanned = {
      ...clean,
      firstName: 'Sans',
      lastName: 'Analyse',
      scanStatus: null,
    } as const
    const detected = {
      ...clean,
      firstName: 'Fichier',
      lastName: 'Signalé',
      scanStatus: 'DETECTED',
    } as const
    const { api } = mockApi(() => list(clean, unscanned, detected))
    const page = await openPage()
    await logIn(page)
    expect(page.findAll('main li')).toHaveLength(1)
    expect(page.get('main li').text()).toContain('Camille Martin')
    expect(page.get('main li time').attributes('datetime')).toBe(clean.createdAt)
    expect(page.text()).not.toContain(clean.id)
    expect(api.mock.calls.map(([url]) => url)).toEqual([
      '/api/admin/session',
      '/api/admin/login',
      '/api/admin/verify',
      '/api/admin/session',
      queue,
    ])
  })

  it('distinguishes students with the same name by their Paris submission times', async () => {
    const first = { ...clean, createdAt: '2026-12-24T08:30:00Z' }
    const second = {
      ...clean,
      id: '60cfded8-c3ad-4193-9bc5-69ac85009ab5',
      createdAt: '2026-12-24T11:00:00Z',
    }
    mockApi(() => list(first, second), ['STUDENT_RECORDS'])
    const page = await openPage()
    await logIn(page)
    const times = page.findAll('main li time')
    expect(times[0]?.text()).toContain('09:30')
    expect(times[1]?.text()).toContain('12:00')
  })

  it('offers the same retry for equivalent service failures', async () => {
    let pending = false
    mockApi(() =>
      Response.json(
        { code: pending ? 'BUSINESS_API_PENDING' : 'BUSINESS_API_UNAVAILABLE' },
        { status: 503 },
      ),
    )
    const page = await openPage()
    await logIn(page)
    pending = true
    await button(page, 'Réessayer')!.trigger('click')
    await flushPromises()
    expect(page.get('[role=alert]').text()).toContain(
      'Impossible de charger les dossiers. Réessayez dans quelques instants.',
    )
    expect(page.text()).not.toContain('Aucun dossier')
    expect(document.activeElement).toBe(button(page, 'Réessayer')!.element)
    expect(button(page, 'Actualiser')).toBeUndefined()
  })

  it('returns focus to the list after a successful retry', async () => {
    let unavailable = true
    mockApi(() => (unavailable ? new Response(null, { status: 503 }) : list(clean)))
    const page = await openPage()
    await logIn(page)
    unavailable = false
    await button(page, 'Réessayer')!.trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(page.get('#verification-queue-heading').element)
    expect(page.find('#verification-retry').exists()).toBe(false)
  })

  it('checks the record again without resubmitting a decision after a lost response', async () => {
    let written = false
    const { api } = mockApi((url) => {
      if (url === detailRequest)
        return written ? new Response(null, { status: 404 }) : Response.json(clean)
      if (url === detailPath + '/review') {
        written = true
        return new Response(null, { status: 503 })
      }
      return written ? list() : list(clean)
    })
    const page = await openPage()
    await logIn(page)
    await openDetail(page)
    expect(page.text()).toContain('Aucune menace détectée')
    await page.get('form').trigger('submit')
    await flushPromises()
    expect(button(page, 'Approuver')).toBeUndefined()
    await button(page, 'Vérifier le dossier')!.trigger('click')
    await flushPromises()
    expect(page.text()).toContain('plus disponible')
    expect(api.mock.calls.filter(([, options]) => options.method === 'PATCH')).toHaveLength(1)
    expect(api.mock.calls.filter(([url]) => url === detailRequest)).toHaveLength(2)
  })

  it.each([true, false])(
    'keeps the draft on a fresh read and focuses invalid fields (refusal %s)',
    async (refusal) => {
      let attempts = 0
      mockApi((url) => {
        if (url === detailRequest) return Response.json(clean)
        if (url === detailPath + '/review')
          return new Response(null, { status: ++attempts === 1 ? 503 : 400 })
        return list(clean)
      })
      const page = await openPage()
      await logIn(page)
      await openDetail(page)
      if (refusal) await button(page, 'Refuser')!.trigger('click')
      const field = refusal ? '#verification-reason' : '#verification-valid-from'
      const draft = refusal ? 'Pièce à compléter' : '2026-09-10'
      await page.get(field).setValue(draft)
      await page.get('form').trigger('submit')
      await flushPromises()
      await button(page, 'Vérifier le dossier')!.trigger('click')
      await flushPromises()
      expect(attempts).toBe(1)
      expect(page.get(field).element).toHaveProperty('value', draft)
      await page.get('form').trigger('submit')
      await flushPromises()
      expect(document.activeElement).toBe(page.get(field).element)
      expect(page.get(field).attributes('aria-describedby')).toContain('verification-field-error')
      expect(page.get('#verification-field-error').text()).toContain(refusal ? 'motif' : 'dates')
    },
  )

  it('suit la décision du serveur quand l’horloge du poste donne un dossier expiré', async () => {
    const treatable = {
      ...clean,
      createdAt: new Date(Date.now() - 31 * 86_400_000).toISOString(),
    }
    mockApi((url) => (url === detailRequest ? Response.json(treatable) : list(treatable)))

    const page = await openPage()
    await logIn(page)
    await openDetail(page)

    expect(page.get('h1').text()).toBe('Camille Martin')
    expect(button(page, 'Télécharger le justificatif')?.element).toHaveProperty('disabled', false)
    expect(button(page, 'Approuver')?.element).toHaveProperty('disabled', false)
  })

  it('télécharge avec la session puis approuve avec les deux dates corrigées', async () => {
    const debutCorrige = '2026-09-10'
    const dateCorrigee = '2027-07-31'
    const { api } = mockApi((url) => {
      if (url === detailPath + '/review') {
        return Response.json({
          id: clean.id,
          status: 'APPROVED',
          validFrom: debutCorrige,
          validUntil: dateCorrigee,
        })
      }
      if (url === detailPath + '/document') {
        return new Response('%PDF-test', {
          headers: {
            'Content-Type': 'application/octet-stream',
            'Content-Disposition': 'attachment; filename="justificatif.pdf"',
          },
        })
      }
      if (url === detailRequest) return Response.json(clean)
      return list(clean)
    })
    let filename = ''
    const createObjectURL = vi.fn(() => 'blob:fictional')
    vi.stubGlobal(
      'URL',
      Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL: vi.fn() }),
    )
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      filename = this.download
    })

    const page = await openPage()
    await logIn(page)
    await openDetail(page)
    expect(document.activeElement?.textContent?.trim()).toBe('Camille Martin')
    expect(page.get('time[datetime="2026-09-01"]').text()).toContain('2026')
    const startInput = page.get('#verification-valid-from')
    const endInput = page.get('#verification-valid-until')
    expect(page.findAll('input[type="date"]')).toHaveLength(2)
    expect(startInput.element).toHaveProperty('value', clean.validFrom)
    expect(endInput.element).toHaveProperty('value', clean.validUntil)
    await startInput.setValue(debutCorrige)
    expect(endInput.attributes('min')).toBe(debutCorrige)
    await endInput.setValue('2026-09-09')
    expect(button(page, 'Approuver')?.attributes()).toHaveProperty('disabled')
    expect(endInput.attributes('aria-invalid')).toBe('true')
    const errorId = endInput.attributes('aria-describedby')
    expect(page.get('#' + errorId).text()).toBe(
      'La date de fin doit être égale ou postérieure à la date de début.',
    )
    await endInput.setValue(debutCorrige)
    expect(button(page, 'Approuver')?.element).toHaveProperty('disabled', false)
    expect(endInput.attributes('aria-invalid')).toBeUndefined()
    expect(page.find('#' + errorId).exists()).toBe(false)
    await endInput.setValue(dateCorrigee)

    await button(page, 'Télécharger le justificatif')!.trigger('click')
    await flushPromises()
    const file = api.mock.calls.find(([url]) => url.endsWith('/document'))
    expect(new Headers(file?.[1].headers).get('X-Epolia-Admin')).toBe('1')
    expect(new Headers(file?.[1].headers).has('Authorization')).toBe(false)
    expect(file?.[1]).toMatchObject({
      cache: 'no-store',
      mode: 'same-origin',
      credentials: 'same-origin',
      redirect: 'error',
    })
    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(filename).toBe('justificatif.pdf')

    await page.get('form').trigger('submit')
    await flushPromises()
    const review = api.mock.calls.find(([url]) => url.endsWith('/review'))
    expect(review?.[1]).toMatchObject({
      method: 'PATCH',
      body: JSON.stringify({
        status: 'APPROVED',
        validFrom: debutCorrige,
        validUntil: dateCorrigee,
      }),
    })
    expect(page.text()).toContain('Demande approuvée.')
    expect(page.findAll('main li')).toHaveLength(0)
    expect(document.activeElement?.textContent?.trim()).toBe('Dossiers à traiter')
  })

  it('demande le motif du refus, sans envoyer de date', async () => {
    const { api } = mockApi((url) => {
      if (url === detailPath + '/review') return Response.json({ id: clean.id, status: 'REJECTED' })
      if (url === detailRequest) return Response.json(clean)
      return list(clean)
    })
    const page = await openPage()
    await logIn(page)
    await openDetail(page)
    await button(page, 'Refuser')!.trigger('click')
    expect(document.activeElement?.id).toBe('verification-reason')
    expect(button(page, 'Confirmer le refus')?.attributes()).toHaveProperty('disabled')
    await page.get('textarea').setValue('  Pièce illisible. ')
    await page.get('form').trigger('submit')
    await flushPromises()

    const review = api.mock.calls.find(([url]) => url.endsWith('/review'))
    expect(review?.[1]).toMatchObject({
      method: 'PATCH',
      body: JSON.stringify({ status: 'REJECTED', rejectionReason: 'Pièce illisible.' }),
    })
    expect(page.text()).toContain('Demande refusée.')
    expect(page.findAll('main li')).toHaveLength(0)
  })

  it('efface le dossier après un refus d’habilitation sans fermer la session admin', async () => {
    mockApi((url) => {
      if (url === detailRequest) return Response.json(clean)
      if (url === detailPath + '/document') {
        return Response.json({ code: 'STUDENT_VERIFICATION_REVIEW_FORBIDDEN' }, { status: 403 })
      }
      return list(clean)
    })
    const page = await openPage()
    await logIn(page)
    await openDetail(page)
    await button(page, 'Télécharger le justificatif')!.trigger('click')
    await flushPromises()

    expect(page.get('[role="alert"]').text()).toContain('n’est pas habilité')
    expect(page.get('h1').text()).toBe('Dossiers à traiter')
    expect(page.text()).not.toContain('Camille Martin')
    expect(button(page, 'Approuver')).toBeUndefined()
  })

  it.each([
    ['/document', 404, 'STUDENT_VERIFICATION_NOT_FOUND', 'pièce n’est plus téléchargeable'],
    [
      '/review',
      409,
      'STUDENT_VERIFICATION_ALREADY_REVIEWED',
      'Ce dossier a déjà été traité. Votre décision n’a pas été enregistrée.',
    ],
    ['/review', 409, 'STUDENT_DOCUMENT_SCAN_NOT_CLEAN', 'Le dossier a changé'],
    ['/review', 409, 'STUDENT_VERIFICATION_REVIEW_EXPIRED', 'Le délai d’examen est terminé.'],
  ])(
    'retire les actions et actualise la file après un conflit sur %s',
    async (path, status, code, message) => {
      const { api } = mockApi((url) => {
        if (url === detailPath + path) return Response.json({ code }, { status })
        if (url === detailRequest) return Response.json(clean)
        return list(clean)
      })
      const page = await openPage()
      await logIn(page)
      await openDetail(page)
      if (path === '/document') await button(page, 'Télécharger le justificatif')!.trigger('click')
      else await page.get('form').trigger('submit')
      await flushPromises()

      expect(page.get('[role="alert"]').text()).toContain(message)
      expect(button(page, 'Télécharger le justificatif')).toBeUndefined()
      expect(button(page, 'Approuver')).toBeUndefined()
      expect(api.mock.calls.filter(([url]) => url === queue)).toHaveLength(2)
      await button(page, 'Retour aux dossiers')!.trigger('click')
      expect(page.findAll('main li')).toHaveLength(0)
    },
  )
})

it('retries the next page without dropping prior students or duplicating the cursor action', async () => {
  const second = { ...clean, id: 'de904910-7828-435d-9f4f-85557cf327a7' }
  let attempts = 0
  mockApi((url) => {
    if (url === queue) return Response.json({ items: [clean], nextCursor: clean.id })
    expect(url).toBe(queue + '&after=' + clean.id)
    return ++attempts === 1 ? new Response(null, { status: 503 }) : list(clean, second)
  })
  const page = await openPage()
  await logIn(page)
  await button(page, 'Afficher la suite')!.trigger('click')
  await flushPromises()
  expect(button(page, 'Afficher la suite')).toBeUndefined()
  expect(document.activeElement).toBe(button(page, 'Réessayer')!.element)
  expect(page.find('#verification-open-' + clean.id).exists()).toBe(true)
  await button(page, 'Réessayer')!.trigger('click')
  await flushPromises()
  expect(attempts).toBe(2)
  expect(page.findAll('[id^=verification-open-]')).toHaveLength(2)
  expect(document.activeElement).toBe(page.get('#verification-open-' + second.id).element)
})

it('offers a retry without revealing an upstream refusal or presenting an empty queue', async () => {
  mockApi(() => Response.json({ code: 'BUSINESS_API_ACCESS_DENIED' }, { status: 503 }))
  const page = await openPage()
  await logIn(page)
  expect(page.get('[role=alert]').text()).toContain(
    'Impossible de charger les dossiers. Réessayez dans quelques instants.',
  )
  expect(page.text()).not.toContain('Aucun dossier à traiter')
})

it('retains a reviewable record when only its file is missing and requires a fresh read', async () => {
  mockApi((url) =>
    url === queue
      ? list(clean)
      : url === detailRequest
        ? Response.json(clean)
        : Response.json({ code: 'STUDENT_DOCUMENT_NOT_FOUND' }, { status: 404 }),
  )
  const page = await openPage()
  await logIn(page)
  await openDetail(page)
  await button(page, 'Télécharger le justificatif')!.trigger('click')
  await flushPromises()
  expect(page.text()).toContain('pièce est introuvable')
  expect(button(page, 'Approuver')).toBeUndefined()
  await button(page, 'Retour aux dossiers')!.trigger('click')
  await flushPromises()
  expect(page.find('#verification-open-' + clean.id).exists()).toBe(true)
})
