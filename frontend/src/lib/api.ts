import type {
  AiReply, Board, Counter, Desk, MyTicket, Priority, Range, Service, Session, Stats, Ticket, Tracking, User,
} from '../types'
import { readStore, writeStore } from './storage'

const BASE: string = import.meta.env.VITE_API_BASE || '/api'
const SESSION_KEY = 'smartqueue_session'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

let session: Session | null = readStore<Session>(SESSION_KEY)
let onSessionChange: (session: Session | null) => void = () => {}

export function getSession() {
  return session
}

export function setSession(next: Session | null) {
  session = next
  writeStore(SESSION_KEY, next)
  onSessionChange(next)
}

export function watchSession(listener: (session: Session | null) => void) {
  onSessionChange = listener
}

async function send(method: string, path: string, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (session) headers.Authorization = `Bearer ${session.token}`

  let res: Response
  try {
    res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw new ApiError(0, "Can't reach the SmartQueue server. Check that the backend is running.")
  }
  if (res.ok) return res

  // The session has run out, or the server restarted with a new secret.
  if (res.status === 401 && session) setSession(null)
  const message = await res.json().then((data) => data.message as string | undefined).catch(() => undefined)
  throw new ApiError(
    res.status,
    message || (res.status >= 500 ? "The SmartQueue server isn't responding. Check that the backend is running." : 'That did not work. Try again.'),
  )
}

const get = async <T>(path: string): Promise<T> => (await send('GET', path)).json()
const post = async <T>(path: string, body?: unknown): Promise<T> => (await send('POST', path, body)).json()
const put = async <T>(path: string, body?: unknown): Promise<T> => (await send('PUT', path, body)).json()

export interface ServiceForm {
  name: string
  description: string
  averageServiceTime: number
  requiredDocuments: string
  active: boolean
}

export const eventsUrl = `${BASE}/events`

export const api = {
  services: () => get<Service[]>('/services'),
  saveService: (id: number | null, form: ServiceForm) =>
    id === null ? post<Service>('/services', form) : put<Service>(`/services/${id}`, form),

  counters: () => get<Counter[]>('/counters'),
  saveCounter: (id: number | null, form: { name: string; serviceId: number }) =>
    id === null ? post<Counter>('/counters', form) : put<Counter>(`/counters/${id}`, form),
  setCounterOpen: (id: number, open: boolean) =>
    put<Counter>(`/counters/${id}/status?status=${open ? 'AVAILABLE' : 'OFFLINE'}`),

  join: (form: { serviceId: number; userName?: string; userEmail?: string; priority?: Priority }) =>
    post<Tracking>('/queue/join', form),
  track: (code: string) => get<Tracking>(`/queue/track/${encodeURIComponent(code)}`),
  cancel: (code: string) => post<Tracking>(`/queue/track/${encodeURIComponent(code)}/cancel`),
  rate: (code: string, rating: number, comment: string) =>
    post<Tracking>(`/queue/track/${encodeURIComponent(code)}/feedback`, { rating, comment }),
  myTickets: () => get<MyTicket[]>('/queue/mine'),
  board: () => get<Board>('/queue/board'),

  desk: (counterId: number) => get<Desk>(`/staff/desk/${counterId}`),
  callNext: (counterId: number) => post<Ticket>(`/staff/next?counterId=${counterId}`),
  ticketAction: (action: 'complete' | 'skip' | 'recall' | 'requeue', ticketId: number) =>
    post<Ticket>(`/staff/${action}/${ticketId}`),
  transfer: (ticketId: number, serviceId: number) =>
    post<Ticket>(`/staff/transfer/${ticketId}?serviceId=${serviceId}`),

  stats: (range: Range) => get<Stats>(`/admin/stats?range=${range}`),
  exportCsv: async (range: Range) => (await send('GET', `/admin/export?range=${range}`)).blob(),
  team: () => get<User[]>('/admin/team'),
  addTeamMember: (form: { name: string; email: string; password: string; role: string }) =>
    post<User>('/admin/team', form),

  login: (email: string, password: string) => post<Session>('/auth/login', { email, password }),
  register: (form: { name: string; email: string; password: string }) => post<Session>('/auth/register', form),

  ask: (message: string, apiKey?: string) => post<AiReply>('/ai/chat', { message, apiKey }),
}
