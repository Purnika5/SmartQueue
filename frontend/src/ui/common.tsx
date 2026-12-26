import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  BedDouble, BookOpen, Building2, ClipboardList, FileText, GraduationCap, IdCard, ReceiptIndianRupee, X, type LucideIcon,
} from 'lucide-react'
import type { Priority, TicketStatus } from '../types'
import { priorityLabel, statusLabel } from '../lib/format'

const icons: [RegExp, LucideIcon][] = [
  [/certificate|bonafide|letter|transcript/i, FileText],
  [/\bid\b|card|identity/i, IdCard],
  [/fee|pay|dues|account/i, ReceiptIndianRupee],
  [/admission|counsel|course|enquiry|inquiry/i, GraduationCap],
  [/library|book/i, BookOpen],
  [/hostel|room/i, BedDouble],
  [/exam|result|mark/i, ClipboardList],
]

export function ServiceIcon({ name }: { name: string }) {
  const Icon = icons.find(([pattern]) => pattern.test(name))?.[1] ?? Building2
  return <span className="service-icon" aria-hidden="true"><Icon size={22} /></span>
}

export function StatusTag({ status, label }: { status: TicketStatus; label?: string }) {
  return <span className={`tag tag-${status.toLowerCase()}`}>{label ?? statusLabel[status]}</span>
}

export function PriorityTag({ priority }: { priority: Priority }) {
  return priority === 'NORMAL' ? null : <span className={`tag tag-${priority.toLowerCase()}`}>{priorityLabel[priority]}</span>
}

export function Notice({ children, tone = 'error' }: { children: ReactNode; tone?: 'error' | 'warning' | 'info' }) {
  return <div className={`notice notice-${tone}`} role={tone === 'error' ? 'alert' : undefined}>{children}</div>
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])
  return (
    <dialog ref={ref} className="dialog" aria-label={title} onClose={onClose}>
      <header>
        <h2>{title}</h2>
        <button type="button" className="icon-button" aria-label="Close" onClick={() => ref.current?.close()}>
          <X size={18} />
        </button>
      </header>
      {children}
    </dialog>
  )
}

/** Runs an action, and keeps track of whether it is busy or has failed. */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = useCallback(async (action: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.')
      return false
    } finally {
      setBusy(false)
    }
  }, [])
  return { busy, error, run }
}
