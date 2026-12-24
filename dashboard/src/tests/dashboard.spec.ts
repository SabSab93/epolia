import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createWebHistory } from 'vue-router'
import { mockAdmin, submitLogin } from '@/tests/adminFixture'
import App from '@/App.vue'
import DeliverableCard from '@/domains/dashboard/components/DeliverableCard.vue'
import { createAdminRouter } from '@/router'

let app: VueWrapper | undefined
afterEach(() => {
  app?.unmount()
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function openPage(path = '/', history = createMemoryHistory()) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  mockAdmin()
  const router = createAdminRouter(history)
  await router.push(path)
  await router.isReady()
  app = mount(App, { attachTo: document.body, global: { plugins: [router] } })
  await submitLogin(app)
  return { page: app, router }
}

describe('Accueil de démonstration', () => {
  it('places available operations first and keeps keyboard links in visual order', async () => {
    const { page } = await openPage()
    const links = page.get('.admin-access-grid').findAll('a')
    expect(links.slice(0, 2).map((link) => link.text())).toEqual([
      'Justificatifs étudiants',
      'Accès de l’équipe',
    ])
    expect(links.slice(2).every((link) => link.text().includes('À venir'))).toBe(true)
    expect(links.every((link) => link.attributes('tabindex') === undefined)).toBe(true)
  })

  it('distingue le sprint affiché, l’engagement d’origine et une échéance inconnue', async () => {
    const { page } = await openPage()
    expect(page.get('h1').text()).toBe('Tableau de bord')
    expect(page.text()).toContain('Données de démonstration')
    expect(page.get('details').element.open).toBe(false)
    expect(page.text()).not.toContain('Sprint en cours')
    expect(page.get('#sprint-title').text()).toContain('Sprint 03')
    expect(
      page.findAll('dl').map((list) => [list.get('dt').text(), list.get('dd').text()]),
    ).toEqual([
      ['Sprint d’engagement', 'Sprint 02'],
      ['Échéance', 'Indisponible'],
    ])
    expect(
      page.findAll('main a[href^="https:"]').map((link) => [link.text(), link.attributes('href')]),
    ).toEqual([
      ['Ouvrir le tableau GitHub', 'https://github.com/users/SabSab93/projects/7/views/2'],
      ['GitHub · Epolia #3', 'https://github.com/SabSab93/epolia/issues/3'],
      ['GitHub · Epolia #8', 'https://github.com/SabSab93/epolia/issues/8'],
    ])
  })

  it('opens the team shortcut on the correct section for full access', async () => {
    const { page } = await openPage()
    const team = page.get('main a[href="/administration#equipe"]')
    expect(team.text()).toBe('Accès de l’équipe')
    await team.trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(page.get('#equipe').element)
  })

  it('rend les champs manquants lisibles et omet le lien quand la source manque', () => {
    const card = mount(DeliverableCard, {
      props: {
        item: { domain: 'Développement', title: 'Exemple', status: null, source: null },
      },
    })
    expect(card.get('dd').text()).toBe('Indisponible')
    expect(card.text()).toContain('Source · Indisponible')
    expect(card.find('a').exists()).toBe(false)
    card.unmount()
  })

  it.each([
    ['Suivi des sprints', '/gestion-de-projet/sprints', 'Gestion de projet'],
    ['Livraisons dev', '/gestion-de-projet/livraisons', 'Gestion de projet'],
    ['Livrables marketing', '/marketing/livrables', 'Marketing'],
    ['Mettre à jour les prestations', '/administration/prestations', 'Administration Epolia'],
  ])('ouvre la rubrique %s et conserve son espace actif', async (label, path, space) => {
    const { page, router } = await openPage()
    const link = page.get(`main a[href="${path}"]`)
    expect(link.text()).toContain(label)
    expect(link.text()).toContain('À venir')
    await link.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe(path)
    expect(page.get('h1').text()).toBe(label)
    expect(document.title).toBe(`${label} · Epolia Admin`)
    expect(page.get('main').text()).toContain('En cours de construction')
    expect(page.get('nav a[aria-current="location"]').text()).toBe(space)
    expect(document.activeElement).toBe(page.get('main').element)
    await page.get('main a[href="/"]').trigger('click')
    await flushPromises()
    expect(page.get('h1').text()).toBe('Tableau de bord')
  })
  it('retrouve la carte et la position de lecture après Précédent', async () => {
    const { page, router } = await openPage('/', createWebHistory())
    const selector = 'main a[href="/administration/prestations"]'
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(982)
    const card = page.get<HTMLAnchorElement>(selector)
    card.element.focus()
    await card.trigger('click')
    await flushPromises()
    expect(page.get('h1').text()).toBe('Mettre à jour les prestations')

    router.back()
    await vi.waitFor(() => {
      expect(router.currentRoute.value.path).toBe('/')
      expect(document.activeElement).toBe(page.get(selector).element)
      expect(window.scrollTo).toHaveBeenLastCalledWith({ left: 0, top: 982 })
    })
  })

  it('referme le menu au clavier et après la navigation', async () => {
    const { page } = await openPage()
    const button = page.get('button[aria-controls="navigation"]')
    await button.trigger('click')
    expect(button.attributes('aria-expanded')).toBe('true')
    await page.get('nav a').trigger('keydown', { key: 'Escape' })
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button.element)
    await button.trigger('click')
    await page.get('nav a[href="/marketing"]').trigger('click')
    await flushPromises()
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(page.get('h1').text()).toBe('Marketing')
  })
})
