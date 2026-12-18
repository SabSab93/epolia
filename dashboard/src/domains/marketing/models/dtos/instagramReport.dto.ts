export interface IInstagramReportDto {
  campaign: string
  source: string
  medium: string
  collectedAt: string
  days: { date: string; sessions: number }[]
}
