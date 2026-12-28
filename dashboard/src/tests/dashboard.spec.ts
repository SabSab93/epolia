import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createWebHistory } from 'vue-router'
import { mockAdmin, submitLogin } from '@/tests/adminFixture'
import App from '@/App.vue'
import { releaseLabel } from '@/domains/navigation/release'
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

describe('Tableau de bord', () => {
  it('shows only the package version at the bottom of the menu', async () => {
    const { page } = await openPage()
    const footer = page.get('aside > :last-child')
    expect(footer.get('.sr-only').text()).toBe('Version Admin')
    expect(footer.text()).toMatch(/^Version Admin v\d+\.\d+\.\d+$/)
  })

  it('keeps the same short version across local, DEV and PROD builds', () => {
    expect(releaseLabel('1.2.3')).toBe('v1.2.3')
    expect(releaseLabel('1.2.3', 'dev')).toBe('v1.2.3')
    expect(releaseLabel('1.2.3', 'dev', 'dev-v1.2.3-rc1')).toBe('v1.2.3')
    expect(releaseLabel('1.2.3', 'prod', 'v1.2.3')).toBe('v1.2.3')
  })

  it('still rejects a tag for a different version or environment', () => {
    expect(() => releaseLabel('1.2.3', 'dev', 'dev-v1.2.4-rc1')).toThrow()
    expect(() => releaseLabel('1.2.3', 'dev', 'v1.2.3')).toThrow()
    expect(() => releaseLabel('1.2.3', 'prod', 'dev-v1.2.3-rc0')).toThrow()
    expect(() => releaseLabel('1.2.3', 'prod', 'v1.2.4')).toThrow()
  })
  it('places available operations first and keeps keyboard links in visual order', async () => {
    const { page } = await openPage()
    const links = page.findAll('.admin-access-grid a')
    expect(links.slice(0, 7).map((link) => link.text())).toEqual([
      'Suivi des sprints',
      'Livraisons DORA',
      'Visites depuis Instagram',
      'Campagne Instagram',
      'Dossiers étudiants',
      'Demandes de prestations',
      'Accès de l’équipe',
    ])
    expect(links.slice(7).every((link) => link.text().includes('À venir'))).toBe(true)
    expect(links.every((link) => link.attributes('tabindex') === undefined)).toBe(true)
  })

  it('links to GitHub without an example sprint', async () => {
    const { page } = await openPage()
    expect(page.text()).not.toContain('Données de démonstration')
    expect(page.get('main a[href^="https:"]').attributes('href')).toBe(
      'https://github.com/users/SabSab93/projects/7/views/2',
    )
  })
  it('opens the team shortcut on the correct section for full access', async () => {
    const { page } = await openPage()
    const team = page.get('main a[href="/administration/equipe"]')
    expect(team.text()).toBe('Accès de l’équipe')
    await team.trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(page.get('#equipe').element)
    expect(page.get('main').text()).not.toContain('Justificatifs étudiants')
    expect(page.find('main a[href*="justificatifs"]').exists()).toBe(false)
  })

  it.each([
    ['Suivi des sprints', '/gestion-de-projet/sprints', 'Gestion de projet'],
    ['Livraisons DORA', '/gestion-de-projet/livraisons', 'Gestion de projet'],
    ['Campagne Instagram', '/marketing/livrables', 'Marketing'],
    ['Mettre à jour les prestations', '/administration/prestations', 'Administration Epolia'],
  ])('ouvre la rubrique %s et conserve son espace actif', async (label, path, space) => {
    const { page, router } = await openPage()
    const link = page.get(`main a[href="${path}"]`)
    expect(link.text()).toContain(label)
    const upcoming = space === 'Administration Epolia'
    expect(link.text().includes('À venir')).toBe(upcoming)
    await link.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe(path)
    expect(page.get('h1').text()).toBe(label)
    expect(document.title).toBe(`${label} · Epolia Admin`)
    expect(page.get('main').text().includes('En cours de construction')).toBe(upcoming)
    expect(page.get('nav a[aria-current="location"]').text()).toBe(space)
    expect(document.activeElement).toBe(page.get('main').element)
    await page
      .get(upcoming ? 'main a[href="/administration"]' : 'main a[href="/"]')
      .trigger('click')
    await flushPromises()
    expect(page.get('h1').text()).toBe(upcoming ? 'Administration Epolia' : 'Tableau de bord')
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
