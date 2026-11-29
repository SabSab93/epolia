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
  const router = createRouter({ history, routes, scrollBehavior: () => ({ top: 0 }) })
  router.afterEach((to) => {
    document.title = `${to.meta.title} · Epolia Admin`
  })
  return router
}
