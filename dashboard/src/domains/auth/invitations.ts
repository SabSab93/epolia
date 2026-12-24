import { permissionLabels, validGrants, type PermissionTypes } from '@/domains/auth/adminSession'
import { isRecord } from '@/shared/api/apiClient'

export interface IInvitationDto {
  id: string
  firstName: string
  lastName: string
  email: string
  permissions: PermissionTypes[]
  expiresAt: string
}

export function isInvitation(value: unknown): value is IInvitationDto {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.firstName === 'string' &&
    typeof value.lastName === 'string' &&
    typeof value.email === 'string' &&
    validGrants(value.permissions) &&
    typeof value.expiresAt === 'string' &&
    Number.isFinite(Date.parse(value.expiresAt))
  )
}

export function describeGrants(grants: PermissionTypes[]) {
  return grants.map((p) => permissionLabels[p]).join(', ') || 'Aucune rubrique'
}

export function expiration(value: string) {
  return new Date(value).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
}
