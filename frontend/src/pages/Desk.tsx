import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { ArrowRight, Check, Megaphone, UserRoundX } from 'lucide-react'
import type { Desk as DeskData, Ticket } from '../types'
import { api } from '../lib/api'
import { clock, duration } from '../lib/format'
import { useNow } from '../lib/hooks'
import { useLive } from '../lib/live'
import { readStore, writeStore } from '../lib/storage'
import { Empty, Notice, PriorityTag, useAction } from '../ui/common'

const DESK_KEY = 'smartqueue_desk'
type Act = (action: () => Promise<unknown>) => Promise<boolean>

export function Desk() {
  const { data: counters, error } = useLive(api.counters)
  const [chosen, setChosen] = useState<number | null>(() => readStore<number>(DESK_KEY))
  const counterId = counters?.find((c) => c.id === chosen)?.id ?? counters?.[0]?.id

  if (error && !counters) return <Notice>{error}</Notice>
  if (counters?.length === 0) return <Empty title="No counters yet">An admin can add one on the Counters page.</Empty>
  if (!counters || counterId === undefined) return <p className="muted">Loading counters…</p>

  const picker = (
    <select
      aria-label="Your counter" value={counterId}
      onChange={(e) => { setChosen(Number(e.target.value)); writeStore(DESK_KEY, Number(e.target.value)) }}
    >
      {counters.map((counter) => <option key={counter.id} value={counter.id}>{counter.name}</option>)}
    </select>
  )
  return <DeskView key={counterId} counterId={counterId} picker={picker} />
}

function DeskView({ counterId, picker }: { counterId: number; picker: ReactNode }) {
  const load = useCallback(() => api.desk(counterId), [counterId])
  const { data: desk, error: loadError, refresh } = useLive(load)
  const { busy, error, run } = useAction()
  const act: Act = (action) => run(async () => {
    try {
      await action()
    } finally {
      await refresh()
    }
  })

  const current = desk?.current ?? null
  const open = desk?.counter.status !== 'OFFLINE'
  const canCall = !busy && open && !current && (desk?.waiting.length ?? 0) > 0

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || busy) return
      if ((event.target as HTMLElement).closest('input, select, textarea, dialog')) return
      const key = event.key.toLowerCase()
      if (key === 'n' && canCall) void act(() => api.callNext(counterId))
      if (!current) return
      if (key === 'd') void act(() => api.ticketAction('complete', current.id))
      if (key === 'a') void act(() => api.ticketAction('recall', current.id))
      if (key === 'm') void act(() => api.ticketAction('skip', current.id))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <>
      <div className="page-head">
        <h1>Counter desk</h1>
        <div className="page-tools">
          {picker}
          {desk && (
            <label className={current ? 'switch is-disabled' : 'switch'}>
              <input type="checkbox" role="switch" checked={open} disabled={busy || current !== null} onChange={() => act(() => api.setCounterOpen(counterId, !open))} />
              <i aria-hidden="true" />{open ? 'Open' : 'Closed'}
            </label>
          )}
        </div>
      </div>
      {error && <Notice>{error}</Notice>}
      {loadError && !desk && <Notice>{loadError}</Notice>}
      {!desk && !loadError && <p className="muted">Loading your desk…</p>}
      {desk && (
        <div className="desk">
          <div>
            {current ? <Serving ticket={current} busy={busy} serviceId={desk.counter.service?.id} act={act} />
              : <Idle desk={desk} open={open} canCall={canCall} onCall={() => act(() => api.callNext(counterId))} />}
            <dl className="mini-stats">
              <div><dt>Waiting</dt><dd>{desk.waiting.length}</dd></div>
              <div><dt>Served today</dt><dd>{desk.servedToday}</dd></div>
              <div><dt>Average per person</dt><dd>{desk.servedToday ? `${desk.averageServiceMinutes.toFixed(1)} min` : '–'}</dd></div>
            </dl>
          </div>
          <Line desk={desk} busy={busy} act={act} />
        </div>
      )}
    </>
  )
}

function Idle({ desk, open, canCall, onCall }: { desk: DeskData; open: boolean; canCall: boolean; onCall: () => void }) {
  const next = desk.waiting[0]
  return (
    <section className="serving is-idle">
      <p className="muted">{desk.counter.service?.name ?? 'No service assigned'}</p>
      {!open ? <h2>This counter is closed. Switch it on to call people.</h2>
        : !next ? <h2>Nobody is waiting</h2>
        : <h2>Next is <span className="token">{next.tokenNumber}</span>, {next.customerName}</h2>}
      <button type="button" className="button button-main button-big" disabled={!canCall} onClick={onCall}>
        Call next <ArrowRight size={19} aria-hidden="true" /> <kbd>N</kbd>
      </button>
    </section>
  )
}

function Serving({ ticket, busy, serviceId, act }: { ticket: Ticket; busy: boolean; serviceId?: number; act: Act }) {
  const now = useNow()
  const { data: services } = useLive(api.services)
  return (
    <section className="serving">
      <div className="serving-top">
        <div>
          <p className="muted">Now serving</p>
          <p className="serving-token token">{ticket.tokenNumber}</p>
          <p className="serving-name">{ticket.customerName} <PriorityTag priority={ticket.priority} /></p>
        </div>
        <div className="serving-time"><span className="muted">Time</span><strong>{ticket.calledAt && duration(ticket.calledAt, now)}</strong></div>
      </div>
      <div className="actions">
        <button type="button" className="button button-main button-big" disabled={busy} onClick={() => act(() => api.ticketAction('complete', ticket.id))}>
          <Check size={19} /> Done <kbd>D</kbd>
        </button>
        <button type="button" className="button button-big" disabled={busy} onClick={() => act(() => api.ticketAction('recall', ticket.id))}>
          <Megaphone size={19} /> Announce again <kbd>A</kbd>
        </button>
        <button type="button" className="button button-big" disabled={busy} onClick={() => act(() => api.ticketAction('skip', ticket.id))}>
          <UserRoundX size={19} /> Missed <kbd>M</kbd>
        </button>
      </div>
      <label className="inline-field">
        Send to another service
        <select value="" disabled={busy} onChange={(e) => act(() => api.transfer(ticket.id, Number(e.target.value)))}>
          <option value="" disabled>Choose…</option>
          {services?.filter((s) => s.active && s.id !== serviceId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
    </section>
  )
}

function Line({ desk, busy, act }: { desk: DeskData; busy: boolean; act: Act }) {
  const [tab, setTab] = useState<'waiting' | 'missed'>('waiting')
  return (
    <section className="panel">
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'waiting'} onClick={() => setTab('waiting')}>In line <b>{desk.waiting.length}</b></button>
        <button type="button" role="tab" aria-selected={tab === 'missed'} onClick={() => setTab('missed')}>Missed <b>{desk.skipped.length}</b></button>
      </div>
      {tab === 'waiting' ? (desk.waiting.length === 0 ? <Empty title="The line is empty">People appear here as soon as they take a token.</Empty> : (
        <ol className="queue">
          {desk.waiting.map((ticket) => (
            <li key={ticket.id}>
              <strong className="token">{ticket.tokenNumber}</strong>
              <span className="queue-name">{ticket.customerName}<small>since {clock(ticket.createdAt)}</small></span>
              <PriorityTag priority={ticket.priority} />
            </li>
          ))}
        </ol>
      )) : desk.skipped.length === 0 ? <Empty title="Nobody has missed a turn">You can put people back in line from here.</Empty> : (
        <ul className="queue">
          {desk.skipped.map((ticket) => (
            <li key={ticket.id}>
              <strong className="token">{ticket.tokenNumber}</strong>
              <span className="queue-name">{ticket.customerName}</span>
              <button type="button" className="button button-small" disabled={busy} onClick={() => act(() => api.ticketAction('requeue', ticket.id))}>Back in line</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
