import type { IDemoDeliverable, IDemoSprint } from '@/domains/dashboard/models/dashboard'

// Les tickets sont des références consultables. Les dates, engagements et états sont fictifs.
export const sprint: IDemoSprint = {
  name: 'Sprint 03',
  objective: 'Préparer le lancement d’Epolia',
  period: '16 au 29 novembre 2026',
  source: {
    tool: 'GitHub',
    ticket: 'Epolia #3',
    url: 'https://github.com/SabSab93/epolia/issues/3',
  },
}

export const deliverables: IDemoDeliverable[] = [
  {
    domain: 'Développement',
    title: 'Premier tableau de bord Admin',
    status: 'En cours',
    committedSprint: 'Sprint 02',
    source: {
      tool: 'GitHub',
      ticket: 'Epolia #8',
      url: 'https://github.com/SabSab93/epolia/issues/8',
    },
  },
  {
    domain: 'Marketing',
    title: 'Calendrier éditorial de lancement',
    status: 'À valider',
    dueDate: null,
    source: {
      tool: 'YouTrack',
      ticket: 'EPO-377',
      url: 'https://epolia.youtrack.cloud/issue/EPO-377',
    },
  },
]
