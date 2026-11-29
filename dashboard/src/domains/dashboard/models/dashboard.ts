export interface ITicketReference {
  tool: 'GitHub' | 'YouTrack'
  ticket: string
  url: string
}

export interface IDemoSprint {
  name: string
  objective: string
  period: string | null
  source: ITicketReference | null
}

export interface IDemoDeliverable {
  domain: 'Développement' | 'Marketing'
  title: string
  status: string | null
  committedSprint?: string | null
  dueDate?: string | null
  source: ITicketReference | null
}
