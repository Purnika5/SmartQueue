import { useCallback, useState, type FormEvent, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import type { Counter, Service } from '../types'
import { api, type ServiceForm } from '../lib/api'
import { documentList } from '../lib/format'
import { useLive } from '../lib/live'
import { Dialog, Empty, Field, Notice, ServiceIcon, useAction } from '../ui/common'

const week = () => api.stats('week')

function Page({ title, addLabel, onAdd, error, children }: { title: string; addLabel?: string; onAdd?: () => void; error?: string | null; children: ReactNode }) {
  return (
    <>
      <div className="page-head">
        <h1>{title}</h1>
        {onAdd && <button type="button" className="button button-main" onClick={onAdd}><Plus size={18} /> {addLabel}</button>}
      </div>
      {error && <Notice>{error}</Notice>}
      {children}
    </>
  )
}

export function Services() {
  const { data: services, error, refresh } = useLive(api.services)
  const [editing, setEditing] = useState<Service | 'new' | null>(null)
  return (
    <Page title="Services" addLabel="Add service" onAdd={() => setEditing('new')} error={error}>
      {services?.length === 0 && <Empty title="No services yet">Add the first one so visitors can take tokens.</Empty>}
      <ul className="cards">
        {services?.map((service) => (
          <li key={service.id} className={service.active ? 'panel card' : 'panel card is-off'}>
            <div className="card-head"><ServiceIcon name={service.name} /><h2>{service.name}</h2>{!service.active && <span className="tag">Hidden</span>}</div>
            <p className="muted">{service.description || 'No description'}</p>
            <dl className="facts">
              <div><dt>Waiting</dt><dd>{service.waiting}</dd></div>
              <div><dt>Open counters</dt><dd>{service.openCounters}</dd></div>
              <div><dt>Usual time</dt><dd>{service.averageServiceTime} min</dd></div>
              <div><dt>Documents</dt><dd>{documentList(service.requiredDocuments).length}</dd></div>
            </dl>
            <button type="button" className="button button-small" onClick={() => setEditing(service)}>Edit</button>
          </li>
        ))}
      </ul>
      {editing && <ServiceDialog service={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await refresh() }} />}
    </Page>
  )
}

export function Counters() {
  const { data: counters, error, refresh } = useLive(api.counters)
  const { data: services } = useLive(api.services)
  const { data: stats, refresh: refreshStats } = useLive(week)
  const [editing, setEditing] = useState<Counter | 'new' | null>(null)
  const { busy, error: actionError, run } = useAction()
  const reload = useCallback(async () => { await Promise.all([refresh(), refreshStats()]) }, [refresh, refreshStats])

  return (
    <Page title="Counters" addLabel="Add counter" onAdd={() => setEditing('new')} error={error ?? actionError}>
      <div className="panel table-wrap">
        <table>
          <thead><tr><th>Counter</th><th>Serving</th><th className="num">Served, 7 days</th><th className="num">Average time</th><th>Status</th><th /></tr></thead>
          <tbody>
            {counters?.map((counter) => {
              const row = stats?.counters.find((c) => c.id === counter.id)
              const open = counter.status !== 'OFFLINE'
              return (
                <tr key={counter.id}>
                  <td><strong>{counter.name}</strong><small>{counter.service?.name ?? 'No service'}</small></td>
                  <td>{row?.currentToken ? <strong className="token">{row.currentToken}</strong> : <span className="muted">–</span>}</td>
                  <td className="num">{row?.served ?? '–'}</td>
                  <td className="num">{row?.served ? `${row.averageServiceMinutes.toFixed(1)} min` : '–'}</td>
                  <td>
                    <label className={row?.currentToken ? 'switch is-disabled' : 'switch'} title={row?.currentToken ? 'Finish the current ticket first' : undefined}>
                      <input
                        type="checkbox" role="switch" checked={open} disabled={busy || Boolean(row?.currentToken)} aria-label={`${counter.name} open`}
                        onChange={() => run(async () => { await api.setCounterOpen(counter.id, !open); await reload() })}
                      />
                      <i aria-hidden="true" />{open ? 'Open' : 'Closed'}
                    </label>
                  </td>
                  <td className="num"><button type="button" className="button button-small" onClick={() => setEditing(counter)}>Edit</button></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {editing && services && (
        <CounterDialog counter={editing === 'new' ? null : editing} services={services} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await reload() }} />
      )}
    </Page>
  )
}

export function Ratings() {
  const { data: stats, error } = useLive(week)
  return (
    <Page title="Ratings" error={error}>
      {stats && (stats.ratingCount === 0 ? <div className="panel"><Empty title="No ratings in the last 7 days">Visitors can rate a visit once it’s done.</Empty></div> : (
        <>
          <p className="rating-summary"><strong>{stats.averageRating.toFixed(1)}</strong> out of 5, from {stats.ratingCount} {stats.ratingCount === 1 ? 'visit' : 'visits'} in the last 7 days</p>
          <ul className="panel feedback">
            {stats.feedback.map((item) => (
              <li key={item.ticketId}>
                <span className="stars" role="img" aria-label={`${item.rating} out of 5`}>{'★'.repeat(item.rating)}<i>{'★'.repeat(5 - item.rating)}</i></span>
                <span>{item.comment ?? <span className="muted">No comment</span>}<small>{item.tokenNumber}, {item.serviceName}</small></span>
              </li>
            ))}
          </ul>
        </>
      ))}
    </Page>
  )
}

export function Team() {
  const { data: team, error, refresh } = useLive(api.team)
  const [adding, setAdding] = useState(false)
  return (
    <Page title="Team" addLabel="Add person" onAdd={() => setAdding(true)} error={error}>
      <ul className="panel team">
        {team?.map((person) => (
          <li key={person.id}>
            <span className="avatar" aria-hidden="true">{person.name.charAt(0).toUpperCase()}</span>
            <span><strong>{person.name}</strong><small>{person.email}</small></span>
            <span className="tag">{person.role === 'ADMIN' ? 'Admin' : 'Staff'}</span>
          </li>
        ))}
      </ul>
      {adding && <TeamDialog onClose={() => setAdding(false)} onSaved={async () => { setAdding(false); await refresh() }} />}
    </Page>
  )
}

function FormDialog({ title, submitLabel, onClose, onSubmit, children }: {
  title: string; submitLabel: string; onClose: () => void; onSubmit: () => Promise<void>; children: ReactNode
}) {
  const { busy, error, run } = useAction()
  const submit = (event: FormEvent) => {
    event.preventDefault()
    void run(onSubmit)
  }
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={submit}>
        {children}
        {error && <Notice>{error}</Notice>}
        <button className="button button-main" disabled={busy}>{submitLabel}</button>
      </form>
    </Dialog>
  )
}

function ServiceDialog({ service, onClose, onSaved }: { service: Service | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState<ServiceForm>({
    name: service?.name ?? '',
    description: service?.description ?? '',
    averageServiceTime: service?.averageServiceTime ?? 5,
    requiredDocuments: service?.requiredDocuments ?? '',
    active: service?.active ?? true,
  })
  const set = (change: Partial<ServiceForm>) => setForm({ ...form, ...change })
  return (
    <FormDialog
      title={service ? 'Edit service' : 'Add service'} submitLabel={service ? 'Save changes' : 'Add service'}
      onClose={onClose} onSubmit={async () => { await api.saveService(service?.id ?? null, form); await onSaved() }}
    >
      <Field label="Name" hint="Tokens start with its first letter.">
        <input value={form.name} onChange={(e) => set({ name: e.target.value })} required maxLength={80} />
      </Field>
      <Field label="Description">
        <input value={form.description} onChange={(e) => set({ description: e.target.value })} maxLength={250} />
      </Field>
      <Field label="Usual minutes per person" hint="Only a starting point. The estimate adjusts to how long visits really take.">
        <input type="number" min={1} max={120} value={form.averageServiceTime || ''} onChange={(e) => set({ averageServiceTime: Number(e.target.value) })} required />
      </Field>
      <Field label="Documents to bring" hint="One per line.">
        <textarea rows={4} value={form.requiredDocuments} onChange={(e) => set({ requiredDocuments: e.target.value })} maxLength={1000} />
      </Field>
      <label className="check">
        <input type="checkbox" checked={form.active} onChange={(e) => set({ active: e.target.checked })} /> Visitors can take tokens for this
      </label>
    </FormDialog>
  )
}

function CounterDialog({ counter, services, onClose, onSaved }: {
  counter: Counter | null; services: Service[]; onClose: () => void; onSaved: () => Promise<void>
}) {
  const [name, setName] = useState(counter?.name ?? '')
  const [serviceId, setServiceId] = useState(counter?.service?.id ?? services[0]?.id ?? 0)
  return (
    <FormDialog
      title={counter ? 'Edit counter' : 'Add counter'} submitLabel={counter ? 'Save changes' : 'Add counter'}
      onClose={onClose} onSubmit={async () => { await api.saveCounter(counter?.id ?? null, { name, serviceId }); await onSaved() }}
    >
      <Field label="Name" hint="For example: Counter 05 - Hostel">
        <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
      </Field>
      <Field label="Service">
        <select value={serviceId} onChange={(e) => setServiceId(Number(e.target.value))}>
          {services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
        </select>
      </Field>
    </FormDialog>
  )
}

function TeamDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'STAFF' })
  const set = (change: Partial<typeof form>) => setForm({ ...form, ...change })
  return (
    <FormDialog title="Add person" submitLabel="Add person" onClose={onClose} onSubmit={async () => { await api.addTeamMember(form); await onSaved() }}>
      <Field label="Name"><input value={form.name} onChange={(e) => set({ name: e.target.value })} required maxLength={80} autoComplete="off" /></Field>
      <Field label="Email"><input type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} required autoComplete="off" /></Field>
      <Field label="Password" hint="At least 8 characters."><input type="password" minLength={8} value={form.password} onChange={(e) => set({ password: e.target.value })} required autoComplete="new-password" /></Field>
      <Field label="Role">
        <select value={form.role} onChange={(e) => set({ role: e.target.value })}>
          <option value="STAFF">Staff: runs a counter</option>
          <option value="ADMIN">Admin: can change everything</option>
        </select>
      </Field>
    </FormDialog>
  )
}
