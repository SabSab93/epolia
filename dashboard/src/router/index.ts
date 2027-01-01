import { createRouter, createWebHistory, type RouterHistory, type RouteRecordRaw } from 'vue-router'
import { createAdminSession, type AdminSessionTypes } from '@/domains/auth/adminSession'
import DashboardHome from '@/domains/dashboard/views/DashboardHome.vue'
import TeamAccess from '@/domains/auth/components/TeamAccess.vue'
import AdministrationHome from '@/domains/navigation/views/AdministrationHome.vue'
import ProjectBoard from '@/domains/project/views/ProjectBoard.vue'
import InstagramCampaign from '@/domains/marketing/views/InstagramCampaign.vue'
import MarketingHome from '@/domains/marketing/views/MarketingHome.vue'
import UnderConstruction from '@/domains/navigation/views/UnderConstruction.vue'
import {
  administration,
  canVisit,
  adminLoginPath,
  invitationPath,
  home,
  project,
  marketing,
  sections,
  team,
} from '@/domains/navigation/spaces'

declare module 'vue-router' {
  interface RouteMeta {
    session?: AdminSessionTypes
  }
}

export function createAdminRouter(history: RouterHistory = createWebHistory()) {
  const session = createAdminSession()
  const routes: RouteRecordRaw[] = [
    {
      path: home.path,
      component: DashboardHome,
      props: { session },
      meta: { title: home.title, space: home.path },
    },
    {
      path: administration.path,
      component: AdministrationHome,
      props: { session },
      meta: { title: administration.title, space: administration.path },
    },
    {
      path: team.path,
      component: TeamAccess,
      props: { session },
      meta: { title: team.title, space: team.path },
    },
    {
      path: invitationPath,
      component: () => import('@/domains/auth/views/InvitationActivation.vue'),
      meta: { title: 'Activer mon compte', space: administration.path },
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
      meta: { title: sections.suggestions.title, space: administration.path },
    },
    {
      path: sections.studentVerifications.path,
      component: () => import('@/domains/verifications/views/StudentVerifications.vue'),
      props: { session },
      meta: {
        title: sections.studentVerifications.title,
        space: administration.path,
      },
    },
    {
      path: marketing.path,
      component: MarketingHome,
      props: { session },
      meta: { title: marketing.title, space: marketing.path },
    },
    {
      path: sections.campaigns.path,
      component: InstagramCampaign,
      meta: { title: sections.campaigns.title, space: marketing.path },
    },
    ...[project, sections.sprints, sections.deliveries].map((section) => ({
      path: section.path,
      component: ProjectBoard,
      props: { session, deliveries: section === sections.deliveries },
      meta: {
        title: section === project ? sections.sprints.title : section.title,
        space: project.path,
      },
    })),
    ...Object.values(sections)
      .filter(
        (section) =>
          section.space !== project &&
          section !== sections.campaigns &&
          section !== sections.suggestions &&
          section !== sections.studentVerifications,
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
      if (to.path === team.path && session.allows('FULL')) {
        const heading = document.getElementById('equipe')
        if (heading) {
          heading.focus({ preventScroll: true })
          return { el: heading }
        }
      }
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
  let checkedSession = false
  router.beforeEach(async (to, from) => {
    to.meta.session = session
    const path = to.matched[0]?.path
    if (path === administration.path && to.hash === '#equipe')
      return { path: team.path, replace: true }
    if (
      session.signedIn.value &&
      !to.redirectedFrom &&
      from.path !== adminLoginPath &&
      path !== adminLoginPath
    )
      session.message.value = ''
    if (path === invitationPath) return true
    if (
      !checkedSession ||
      (session.signedIn.value && from.path !== adminLoginPath && path !== adminLoginPath)
    ) {
      checkedSession = true
      await session.refresh()
    }
    if (path === adminLoginPath) return session.signedIn.value ? home.path : true
    if (!session.signedIn.value) return { path: adminLoginPath, query: { redirect: to.fullPath } }
    if (!path || !canVisit(session, path)) {
      session.message.value = 'Vous n’avez pas accès à cette rubrique.'
      return { path: home.path, replace: true }
    }
  })
  router.afterEach((to) => {
    document.title = `${to.meta.title} · Epolia Admin`
  })
  return router
}
