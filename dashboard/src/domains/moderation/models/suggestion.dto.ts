export type SuggestionDecisionTypes =
  { status: 'APPROVED'; serviceId: string } | { status: 'REJECTED'; reason: string }

export type SuggestionEmailStatusTypes = 'SENT' | 'PENDING' | 'AWAITING_VERIFIED_EMAIL'

export interface ISuggestionDto {
  id: string
  domainId: string
  name: string
  description: string
  status: 'PENDING' | SuggestionDecisionTypes['status']
  serviceId: string | null
  rejectionReason: string | null
  createdAt: string
  reviewedAt: string | null
}

export interface ISuggestionDecisionDto {
  id: string
  status: SuggestionDecisionTypes['status']
  emailStatus: SuggestionEmailStatusTypes
}

export interface IModerationCatalogServiceDto {
  id: string
  domainId: string
  label: string
  family: string
}
