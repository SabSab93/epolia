// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { fetchStudentDocument } from '@/domains/verifications/api/studentVerificationApi'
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

function mockApi(handler: (url: string, options: RequestInit) => Response, roles = ['ADMIN']) {
  const expiry = Math.floor(Date.now() / 1000) + 3600
  const accessToken = ['test', btoa(JSON.stringify({ exp: expiry })), 'signature'].join('.')
  const api = vi.fn(async (url: string, options: RequestInit) =>
    url === '/api/auth/login'
      ? Response.json({ user: { roles }, accessToken })
      : handler(url, options),
  )
  vi.stubGlobal('fetch', api)
  return { api, accessToken }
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

async function submitLogin(page: VueWrapper) {
  await page.get('input[type="email"]').setValue('admin@example.test')
  await page.get('input[type="password"]').setValue('example-password')
  await page.get('form').trigger('submit')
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
    return fetchStudentDocument('test', new AbortController().signal, clean.id)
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
    const { api } = mockApi(() => list(), ['STUDENT'])
    const page = await openPage()
    expect(api).not.toHaveBeenCalled()

    await submitLogin(page)
    await flushPromises()
    expect(page.get('[role="alert"]').text()).toContain('compte administrateur')
    expect(api.mock.calls.map(([url]) => url)).toEqual(['/api/auth/login'])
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
    expect(page.findAll('main li').map((item) => item.text())).toEqual(['Camille Martin'])
    expect(page.text()).not.toContain(clean.id)
    expect(api.mock.calls.map(([url]) => url)).toEqual(['/api/auth/login', queue])
  })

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
    const { api, accessToken } = mockApi((url) => {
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
    expect(new Headers(file?.[1].headers).get('Authorization')).toBe('Bearer ' + accessToken)
    expect(file?.[1]).toMatchObject({ cache: 'no-store', credentials: 'omit', redirect: 'error' })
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
    ['/review', 409, 'STUDENT_DOCUMENT_SCAN_NOT_CLEAN', 'résultat antivirus ne permet plus'],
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
