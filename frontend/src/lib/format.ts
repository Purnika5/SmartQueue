import type { Priority, TicketStatus } from '../types'

export const priorityLabel: Record<Priority, string> = {
  NORMAL: 'Standard',
  HIGH: 'Senior or medical',
  URGENT: 'Urgent',
}

export const statusLabel: Record<TicketStatus, string> = {
  WAITING: 'Waiting',
  CALLED: 'Being served',
  COMPLETED: 'Done',
  SKIPPED: 'Missed',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
}

export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export function duration(fromIso: string, now: number) {
  const seconds = Math.max(0, Math.floor((now - new Date(fromIso).getTime()) / 1000))
  const minutes = Math.floor(seconds / 60)
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

export const documentList = (documents: string | null) =>
  (documents ?? '').split('\n').map((line) => line.trim()).filter(Boolean)

/** "Counter 01 - Certificates" becomes ["Counter 01", "Certificates"]. */
export function splitCounterName(name: string): [string, string] {
  const [first, ...rest] = name.split(' - ')
  return [first, rest.join(' - ')]
}
