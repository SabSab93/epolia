import type { AdminSessionTypes, PermissionTypes } from '@/domains/auth/adminSession'
import type { Component } from 'vue'
import IconTeam from '~icons/material-symbols/group-outline'
import IconHome from '~icons/material-symbols/space-dashboard-outline'
import IconProject from '~icons/material-symbols/view-kanban-outline'
import IconMarketing from '~icons/material-symbols/campaign-outline'
import IconAdmin from '~icons/material-symbols/tune'

export interface IAdminSpace {
  path: string
  title: string
  icon: Component
}

export const home = { path: '/', title: 'Accueil', icon: IconHome }
export const project = { path: '/gestion-de-projet', title: 'Gestion de projet', icon: IconProject }
export const marketing = { path: '/marketing', title: 'Marketing', icon: IconMarketing }
export const administration = {
  path: '/administration',
  title: 'Administration Epolia',
  icon: IconAdmin,
}
export const team = {
  path: administration.path + '/equipe',
  title: 'Accès de l’équipe',
  icon: IconTeam,
}
export const invitationPath = administration.path + '/invitation'
export const adminLoginPath = administration.path + '/connexion'
export const spaces: IAdminSpace[] = [home, project, marketing, administration, team]

export const sections = {
  sprints: { path: project.path + '/sprints', title: 'Suivi des sprints', space: project },
  deliveries: { path: project.path + '/livraisons', title: 'Livraisons DORA', space: project },
  campaigns: {
    path: marketing.path + '/livrables',
    title: 'Campagne Instagram',
    space: marketing,
  },
  studentVerifications: {
    path: administration.path + '/justificatifs-etudiants',
    title: 'Dossiers étudiants',
    space: administration,
  },
  services: {
    path: administration.path + '/prestations',
    title: 'Mettre à jour les prestations',
    space: administration,
  },
  suggestions: {
    path: administration.path + '/demandes-prestations',
    title: 'Demandes de prestations',
    space: administration,
  },

  reports: {
    path: administration.path + '/signalements',
    title: 'Signalements',
    space: administration,
  },
}

const required = new Map<string, PermissionTypes[]>([
  [team.path, ['FULL']],
  [project.path, ['PROJECT']],
  [sections.sprints.path, ['PROJECT']],
  [sections.deliveries.path, ['PROJECT']],
  [marketing.path, ['MARKETING']],
  [sections.campaigns.path, ['MARKETING']],
  [administration.path, ['STUDENT_RECORDS', 'SERVICES', 'REPORTS']],
  [sections.studentVerifications.path, ['STUDENT_RECORDS']],
  [sections.services.path, ['SERVICES']],
  [sections.suggestions.path, ['SERVICES']],
  [sections.reports.path, ['REPORTS']],
])

export function canVisit(session: AdminSessionTypes, path: string) {
  return (
    session.signedIn.value &&
    (path === home.path || required.get(path)?.some(session.allows) === true)
  )
}
