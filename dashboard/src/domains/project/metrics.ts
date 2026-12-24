export interface ITicketDto {
  id: string
  title: string
  url: string
  sprint: string
  status: string | null
  parent: boolean
  createdAt: string
  closedAt: string | null
  excluded?: boolean
  acceptanceAsOf?: string
  acceptedAt?: string | null
  points?: number
}
export interface ISprintDto {
  title: string
  startDate: string
  duration: number
  commitment?: string[]
  recordedAt?: string
  production?: Partial<Record<ServiceTypes, IDeploymentDto[]>>
}
export interface IProjectDto {
  asOf: string
  stale: boolean
  source: 'github' | 'snapshot'
  merges?: Partial<Record<ServiceTypes, { createdAt: string; mergedAt: string }[]>>
  sprints: ISprintDto[]
  issues: ITicketDto[]
}
export const services = ['Front', 'Back', 'Admin'] as const
export type ServiceTypes = (typeof services)[number]
export interface IDeploymentDto {
  id: string
  service: ServiceTypes
  environment: string
  simulated: boolean
  deployedAt: string
  commits?: string[]
  failed?: boolean
  restoredAt?: string
  rework?: boolean
}

const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' })
export function day(instant: string) {
  return calendar.format(new Date(instant))
}
export function lastDay(sprint: ISprintDto) {
  const date = new Date(sprint.startDate)
  date.setUTCDate(date.getUTCDate() + sprint.duration - 1)
  return date.toISOString().slice(0, 10)
}
export function reference(issue: ITicketDto) {
  const parts = issue.url.split('/')
  return parts[4] + ' #' + parts[6]
}
export function isWork(issue: ITicketDto) {
  return (
    !issue.excluded &&
    !issue.parent &&
    issue.status !== 'Sprint' &&
    !/^\[Sprint\] |^Sprint \d+ — /.test(issue.title)
  )
}
export function summarize(board: IProjectDto, sprint: ISprintDto) {
  const end = lastDay(sprint)
  const current = day(board.asOf)
  const through = current < end ? current : end
  const inPeriod = (value?: string | null) =>
    !!value &&
    Date.parse(value) <= Date.parse(board.asOf) &&
    day(value) >= sprint.startDate &&
    day(value) <= through
  const work = board.issues.filter(isWork)
  const tickets = board.issues.filter((issue) => issue.sprint === sprint.title)
  const scope = tickets.filter(isWork)
  const groups: Record<Timing, ITicketDto[]> = { early: [], during: [], after: [], open: [] }
  for (const item of scope) groups[timing(item, sprint, board.asOf)].push(item)
  const done = scope.filter((issue) => issue.status === 'Done')
  const closed = work.filter((issue) => issue.status === 'Done' && inPeriod(issue.closedAt))
  const accepted = work.filter((issue) => inPeriod(issue.acceptedAt))
  const knownAcceptance = (issue: ITicketDto) =>
    issue.acceptedAt !== undefined &&
    (!issue.acceptanceAsOf ||
      day(issue.acceptanceAsOf) > through ||
      Date.parse(issue.acceptanceAsOf) >= Date.parse(board.asOf))
  const known =
    current >= sprint.startDate &&
    work.length > 0 &&
    work.every((issue) => day(issue.createdAt) > through || knownAcceptance(issue))
  const initial = new Set(sprint.commitment)
  const committed = work.filter((issue) => initial.has(issue.id))
  const delivered = committed.filter((issue) => inPeriod(issue.acceptedAt))
  const hasBaseline =
    current >= sprint.startDate &&
    initial.size > 0 &&
    initial.size === committed.length &&
    committed.every(knownAcceptance)
  const hasPoints =
    accepted.length > 0 &&
    accepted.every((issue) => Number.isFinite(issue.points) && Number(issue.points) >= 0)
  return {
    sprint,
    end,
    tickets,
    scope,
    done,
    groups,
    closed,
    beforeStart: current < sprint.startDate,
    complete: current > end,
    added: scope.filter((issue) =>
      sprint.commitment ? !initial.has(issue.id) : day(issue.createdAt) > sprint.startDate,
    ),
    late: closed.filter((issue) =>
      board.sprints.some(
        (other) => other.title === issue.sprint && lastDay(other) < sprint.startDate,
      ),
    ),
    throughput: known ? accepted.length : null,
    commitment: hasBaseline ? Math.round((100 * delivered.length) / initial.size) : null,
    velocity:
      known && hasPoints
        ? accepted.reduce((total, issue) => total + Number(issue.points), 0)
        : null,
  }
}

function median(values: number[]) {
  if (!values.length || values.some((v) => !Number.isFinite(v) || v < 0)) return null
  const sorted = values.toSorted((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}
export function dora(sprint: ISprintDto, service: ServiceTypes, asOf: string) {
  if (sprint.recordedAt && Date.parse(sprint.recordedAt) < Date.parse(asOf))
    asOf = sprint.recordedAt
  const days = Math.max(
    0,
    Math.min(
      sprint.duration,
      1 + (Date.parse(day(asOf)) - Date.parse(sprint.startDate)) / 86400000,
    ),
  )
  const records = days ? sprint.production?.[service] : undefined
  const prod = [
    ...new Map(
      (records ?? [])
        .filter(
          (event) =>
            event.service === service &&
            event.environment === 'prod' &&
            event.simulated === false &&
            Date.parse(event.deployedAt) <= Date.parse(asOf) &&
            day(event.deployedAt) >= sprint.startDate &&
            day(event.deployedAt) <= lastDay(sprint),
        )
        .map((event) => [event.id, event]),
    ).values(),
  ]
  const observed = records && (records.length === 0 || prod.length > 0)
  const failures = prod.filter((event) => event.failed)
  const rate = (key: 'failed' | 'rework') =>
    prod.length && prod.every((event) => typeof event[key] === 'boolean')
      ? Math.round((100 * prod.filter((event) => event[key]).length) / prod.length)
      : null
  const hours = (start?: string, end?: string) =>
    (Date.parse(end ?? '') - Date.parse(start ?? '')) / 3600000
  return {
    days,
    count: observed ? prod.length : null,
    frequency: observed ? (prod.length * 7) / days : null,
    lead: prod.every((event) => event.commits?.length)
      ? median(
          prod.flatMap((event) =>
            (event.commits ?? []).map((commit) => hours(commit, event.deployedAt)),
          ),
        )
      : null,
    recovery: prod.every((event) => typeof event.failed === 'boolean')
      ? median(
          failures.map((event) =>
            hours(
              event.deployedAt,
              event.restoredAt && Date.parse(event.restoredAt) <= Date.parse(asOf)
                ? event.restoredAt
                : undefined,
            ),
          ),
        )
      : null,
    failure: rate('failed'),
    rework: rate('rework'),
  }
}

export function closureDelay(issue: ITicketDto, sprint: ISprintDto, asOf: string) {
  if (!issue.closedAt || Date.parse(issue.closedAt) > Date.parse(asOf)) return null
  return (Date.parse(day(issue.closedAt)) - Date.parse(lastDay(sprint))) / 86400000
}

export function mergeStats(board: IProjectDto, sprint: ISprintDto, service: ServiceTypes) {
  const records = board.merges?.[service]
  if (!records || day(board.asOf) < sprint.startDate) return { count: null, hours: null }
  const selected = records.filter(
    ({ mergedAt }) =>
      Date.parse(mergedAt) <= Date.parse(board.asOf) &&
      day(mergedAt) >= sprint.startDate &&
      day(mergedAt) <= lastDay(sprint),
  )
  return {
    count: selected.length,
    hours: median(
      selected.map(
        ({ createdAt, mergedAt }) => (Date.parse(mergedAt) - Date.parse(createdAt)) / 3600000,
      ),
    ),
  }
}

export type SprintSummary = ReturnType<typeof summarize>
export type Timing = 'early' | 'during' | 'after' | 'open'
export function timing(issue: ITicketDto, sprint: ISprintDto, asOf: string): Timing {
  if (!issue.closedAt || Date.parse(issue.closedAt) > Date.parse(asOf)) return 'open'
  if (day(issue.closedAt) < sprint.startDate) return 'early'
  return day(issue.closedAt) > lastDay(sprint) ? 'after' : 'during'
}
