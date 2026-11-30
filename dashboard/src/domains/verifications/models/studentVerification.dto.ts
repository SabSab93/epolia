export type StudentVerificationStatusTypes = 'PENDING' | 'APPROVED' | 'REJECTED'
export type StudentDocumentScanStatusTypes = 'CLEAN' | 'DETECTED' | null

export interface IStudentVerificationDto {
  id: string
  firstName: string | null
  lastName: string | null
  status: StudentVerificationStatusTypes
  scanStatus: StudentDocumentScanStatusTypes
  createdAt: string
  validFrom: string | null
  validUntil: string | null
}

export type StudentVerificationDecisionTypes =
  | { status: 'APPROVED'; validFrom: string; validUntil: string }
  | { status: 'REJECTED'; rejectionReason: string }
