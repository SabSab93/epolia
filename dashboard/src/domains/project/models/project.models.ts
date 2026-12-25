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
  adminHistoryUnavailable?: boolean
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
  tag?: string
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
