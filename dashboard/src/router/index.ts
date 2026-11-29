import { createRouter, createWebHistory, type RouterHistory, type RouteRecordRaw } from 'vue-router'
import DashboardHome from '@/domains/dashboard/views/DashboardHome.vue'
import UnderConstruction from '@/domains/navigation/views/UnderConstruction.vue'
import { home, sections, spaces } from '@/domains/navigation/spaces'

export function createAdminRouter(history: RouterHistory = createWebHistory()) {
  const routes: RouteRecordRaw[] = [
    { path: home.path, component: DashboardHome, meta: { title: home.title, space: home.path } },
    ...spaces
      .filter((space) => space !== home)
      .map((space) => ({
        path: space.path,
        component: UnderConstruction,
        props: { title: space.title, icon: space.icon },
        meta: { title: space.title, space: space.path },
      })),
    ...Object.values(sections).map((section) => ({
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
  router.afterEach((to) => {
    document.title = `${to.meta.title} · Epolia Admin`
  })
  return router
}
