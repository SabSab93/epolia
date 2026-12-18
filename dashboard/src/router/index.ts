import { createRouter, createWebHistory, type RouterHistory, type RouteRecordRaw } from 'vue-router'
import { createAdminSession } from '@/domains/auth/adminSession'
import DashboardHome from '@/domains/dashboard/views/DashboardHome.vue'
import AdministrationHome from '@/domains/navigation/views/AdministrationHome.vue'
import MarketingHome from '@/domains/marketing/views/MarketingHome.vue'
import UnderConstruction from '@/domains/navigation/views/UnderConstruction.vue'
import {
  administration,
  adminLoginPath,
  home,
  marketing,
  sections,
  spaces,
} from '@/domains/navigation/spaces'

export function createAdminRouter(history: RouterHistory = createWebHistory()) {
  const session = createAdminSession()
  const routes: RouteRecordRaw[] = [
    { path: home.path, component: DashboardHome, meta: { title: home.title, space: home.path } },
    {
      path: administration.path,
      component: AdministrationHome,
      props: { session },
      meta: { title: administration.title, space: administration.path },
    },
    {
      path: adminLoginPath,
      component: () => import('@/domains/auth/views/AdminLogin.vue'),
      props: { session },
      meta: { title: 'Connexion administrateur', space: administration.path },
    },
    {
      path: sections.suggestions.path,
      component: () => import('@/domains/moderation/views/SuggestionModeration.vue'),
      props: { session },
      meta: { title: sections.suggestions.title, space: administration.path, requiresAdmin: true },
    },
    {
      path: sections.studentVerifications.path,
      component: () => import('@/domains/verifications/views/StudentVerifications.vue'),
      props: { session },
      meta: {
        title: sections.studentVerifications.title,
        space: administration.path,
        requiresAdmin: true,
      },
    },
    {
      path: marketing.path,
      component: MarketingHome,
      meta: { title: marketing.title, space: marketing.path },
    },
    ...spaces
      .filter((space) => space !== home && space !== marketing && space !== administration)
      .map((space) => ({
        path: space.path,
        component: UnderConstruction,
        props: { title: space.title, icon: space.icon },
        meta: { title: space.title, space: space.path },
      })),
    ...Object.values(sections)
      .filter(
        (section) => section !== sections.suggestions && section !== sections.studentVerifications,
      )
      .map((section) => ({
        path: section.path,
        component: UnderConstruction,
        props: { title: section.title, icon: section.space.icon },
        meta: { title: section.title, space: section.space.path },
      })),
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ]
  const router = createRouter({
    history,
    routes,
    scrollBehavior(to, from, savedPosition) {
      const main = document.getElementById('contenu')
      if (main && from.matched.length && to.path !== from.path) {
        // Sur Précédent depuis une rubrique, le clavier retrouve le raccourci de l’accueil.
        const previousCard =
          savedPosition && to.path === home.path
            ? Array.from(main.querySelectorAll('a')).find(
                (link) => link.getAttribute('href') === from.fullPath,
              )
            : undefined
        const focusTarget = previousCard ?? main
        focusTarget.focus({ preventScroll: true })
      }
      return savedPosition ?? { top: 0 }
    },
  })
  router.beforeEach((to) => {
    if (to.meta.requiresAdmin && !session.signedIn.value) {
      return { path: adminLoginPath, query: { redirect: to.fullPath } }
    }
    if (to.path === adminLoginPath && session.signedIn.value) return administration.path
  })
  router.afterEach((to) => {
    document.title = `${to.meta.title} · Epolia Admin`
  })
  return router
}
