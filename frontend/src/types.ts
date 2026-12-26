export type Role = 'CUSTOMER' | 'STAFF' | 'ADMIN'
export type TicketStatus = 'WAITING' | 'CALLED' | 'COMPLETED' | 'SKIPPED' | 'CANCELLED' | 'EXPIRED'
export type Priority = 'NORMAL' | 'HIGH' | 'URGENT'
export type Range = 'today' | 'week'

export interface User {
  id: number
  name: string
  email: string
  role: Role
}

export interface Session {
  user: User
  token: string
}

export interface Service {
  id: number
  name: string
  description: string
  averageServiceTime: number
  requiredDocuments: string | null
  active: boolean
  waiting: number
  openCounters: number
  estimatedWaitMinutes: number
}

export interface Counter {
  id: number
  name: string
  service: { id: number; name: string } | null
  status: 'AVAILABLE' | 'BUSY' | 'OFFLINE'
}

export interface Ticket {
  id: number
  tokenNumber: string
  customerName: string
  serviceId: number
  serviceName: string
  counterId: number | null
  counterName: string | null
  status: TicketStatus
  priority: Priority
  createdAt: string
  calledAt: string | null
  completedAt: string | null
  rating: number | null
}

export interface Tracking {
  trackingCode: string
  ticket: Ticket
  positionAhead: number
  estimatedWaitMinutes: number
  openCounters: number
  requiredDocuments: string | null
}

export interface MyTicket {
  trackingCode: string
  ticket: Ticket
}

export interface Board {
  nowServing: {
    counterId: number
    counterName: string
    tokenNumber: string
    serviceName: string
    calledAt: string
  }[]
  nextUp: { tokenNumber: string; serviceName: string; priority: Priority }[]
  totalWaiting: number
  servedToday: number
  openCounters: number
}

export interface Desk {
  counter: Counter
  current: Ticket | null
  waiting: Ticket[]
  skipped: Ticket[]
  servedToday: number
  averageServiceMinutes: number
}

export interface TimeBucket {
  label: string
  joined: number
  served: number
}

export interface Stats {
  issued: number
  waiting: number
  serving: number
  served: number
  skipped: number
  cancelled: number
  openCounters: number
  totalCounters: number
  averageWaitMinutes: number
  averageServiceMinutes: number
  withinTargetPercent: number
  waitTargetMinutes: number
  averageRating: number
  ratingCount: number
  timeline: TimeBucket[]
  services: {
    id: number
    name: string
    waiting: number
    served: number
    averageWaitMinutes: number
    averageServiceMinutes: number
    openCounters: number
    estimatedWaitMinutes: number
  }[]
  counters: {
    id: number
    name: string
    serviceName: string
    status: Counter['status']
    currentToken: string | null
    served: number
    averageServiceMinutes: number
  }[]
  feedback: { ticketId: number; tokenNumber: string; serviceName: string; rating: number; comment: string | null }[]
  insights: { level: 'warning' | 'info'; text: string }[]
  activity: Activity[]
  previous: { served: number; averageWaitMinutes: number; averageServiceMinutes: number }
}

export interface QueueEvent {
  type: 'JOINED' | 'CALLED' | 'RECALLED' | 'COMPLETED' | 'SKIPPED' | 'CANCELLED' | 'UPDATED'
  tokenNumber: string | null
  counterName: string | null
  serviceId: number | null
}

export interface AiReply {
  reply: string
  recommendedServiceId: number | null
  recommendedServiceName: string | null
  source: 'GEMINI_AI' | 'SMART_KNOWLEDGE_BASE'
  estimatedWaitMinutes: number
}

export interface Activity {
  type: 'JOINED' | 'CALLED' | 'COMPLETED' | 'SKIPPED' | 'CANCELLED'
  tokenNumber: string
  serviceName: string
  counterName: string | null
  at: string
}
