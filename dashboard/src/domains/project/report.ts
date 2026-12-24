import {
  closureDelay,
  day,
  reference,
  type SprintSummary,
  type ITicketDto,
} from '@/domains/project/metrics'

export const groups = [
  { id: 'early', label: 'Avant le début', color: 'bg-epolia-text-secondary' },
  { id: 'during', label: 'Pendant le sprint', color: 'bg-epolia-primary' },
  { id: 'after', label: 'Rattrapés après', color: 'bg-epolia-accent' },
  { id: 'open', label: 'Encore ouverts', color: 'bg-epolia-secondary-active' },
] as const

// Dated PO observations. These reflect the scope of each written report, which can differ from today's board.
const notes: Record<string, { title: string; end: string; source: string; summary: string }> = {
  '2026-10-04': {
    title: 'Sprint 1',
    end: '2026-10-18',
    source: '1#issuecomment-6654909325',
    summary:
      '6 des 15 tâches initiales ont été clôturées dans la période. 9 restaient ouvertes. Un ajout a aussi été clôturé.',
  },
  '2026-10-19': {
    title: 'Sprint 2',
    end: '2026-11-01',
    source: '2#issuecomment-6654912861',
    summary:
      '2 des 5 priorités ont été clôturées dans les délais. Les 21 tickets de la fiche incluaient aussi des travaux conditionnels.',
  },
  '2026-11-16': {
    title: 'Sprint 4',
    end: '2026-11-29',
    source: '5#issuecomment-7270598582',
    summary:
      '4 des 7 tickets initiaux et les 2 ajouts ont été clôturés à temps. 3 restaient ouverts à l’échéance.',
  },
  '2026-11-30': {
    title: 'Sprint 5',
    end: '2026-12-13',
    source: '6#issuecomment-7681357538',
    summary:
      'Relevé partiel du 13 décembre à 23 h 05. 6 des 9 priorités étaient terminées et 3 restaient ouvertes.',
  },
}
export function observation(row: SprintSummary) {
  const note = notes[row.sprint.startDate]
  if (!row.complete || !note || note.title !== row.sprint.title || note.end !== row.end) return
  return { summary: note.summary, url: 'https://github.com/SabSab93/epolia/issues/' + note.source }
}
export function sprintReport(row: SprintSummary, asOf: string) {
  const { sprint, groups, complete, scope } = row
  const list = (issues: ITicketDto[]) =>
    issues.map((t) => '[' + reference(t) + '](' + t.url + ')').join(', ')
  const result = [
    '## ' + (complete ? 'Bilan' : 'Point provisoire') + ' — ' + sprint.title,
    'Du ' +
      sprint.startDate +
      ' au ' +
      row.end +
      ' inclus, heure de Paris. Relevé du ' +
      day(asOf) +
      '.',
    'Périmètre actuel de GitHub, hors parents, fiches de sprint et abandons.',
    '- ' + scope.length + ' tickets de travail, dont ' + row.done.length + ' au statut Done.',
    '- ' +
      groups.early.length +
      ' déjà clos avant le départ et ' +
      groups.during.length +
      ' clôturés pendant le sprint.',
  ]
  if (complete) {
    result.push('- ' + groups.after.length + ' rattrapés après l’échéance.')
    for (const t of groups.after)
      result.push('  - ' + list([t]) + ' à J+' + closureDelay(t, sprint, asOf))
  }
  if (groups.open.length)
    result.push('- ' + groups.open.length + ' encore ouverts — ' + list(groups.open))
  if (row.late.length)
    result.push(
      '- Tickets Done de sprints précédents clôturés sur cette période — ' + list(row.late),
    )
  if (row.throughput !== null)
    result.push('- Tickets acceptés pendant la période — ' + row.throughput)
  if (row.velocity !== null) result.push('- Vélocité — ' + row.velocity + ' points acceptés.')
  if (row.commitment !== null) result.push('- Engagement initial tenu à ' + row.commitment + ' %.')
  const note = observation(row)
  if (note) result.push('', '[Bilan d’origine](' + note.url + ') — ' + note.summary)
  result.push(
    '',
    'La dernière clôture peut changer après réouverture. Seules les validations datées permettent de calculer la vélocité.',
  )
  return result.join('\n')
}
