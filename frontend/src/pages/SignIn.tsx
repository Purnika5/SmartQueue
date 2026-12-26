import { useState, type FormEvent } from 'react'
import type { Session } from '../types'
import { api, setSession } from '../lib/api'
import { goTo } from '../lib/hooks'
import { Field, Notice, useAction } from '../ui/common'

/** The accounts the backend creates in an empty database. Only shown while developing. */
const demoAccounts = [
  { label: 'Admin', email: 'admin@smartqueue.com', password: 'admin123' },
  { label: 'Staff', email: 'staff@smartqueue.com', password: 'staff123' },
]

/** `staff` is set when this stands in for a page that needs a staff account. */
export function SignIn({ staff }: { staff?: boolean }) {
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const { busy, error, run } = useAction()

  const enter = (request: Promise<Session>) => run(async () => {
    const session = await request
    setSession(session)
    if (!staff) goTo({ ADMIN: 'admin', STAFF: 'staff', CUSTOMER: 'join' }[session.user.role])
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void enter(creating ? api.register({ name, email, password }) : api.login(email, password))
  }

  return (
    <section className="panel sign-in">
      <h1>{creating ? 'Create an account' : 'Sign in'}</h1>
      <p className="muted">
        {staff ? 'This page is for counter staff and admins.'
          : 'An account keeps your past tokens together. You can also take a token without one.'}
      </p>
      <form onSubmit={submit}>
        {creating && (
          <Field label="Name">
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={80} />
          </Field>
        )}
        <Field label="Email">
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </Field>
        <Field label="Password" hint={creating ? 'At least 8 characters.' : undefined}>
          <input
            type="password" value={password} onChange={(e) => setPassword(e.target.value)} required
            minLength={creating ? 8 : undefined} autoComplete={creating ? 'new-password' : 'current-password'}
          />
        </Field>
        {error && <Notice>{error}</Notice>}
        <button className="button button-main" disabled={busy}>{creating ? 'Create account' : 'Sign in'}</button>
      </form>
      {!staff && (
        <button type="button" className="link" onClick={() => setCreating(!creating)}>
          {creating ? 'I already have an account' : 'Create an account'}
        </button>
      )}
      {import.meta.env.DEV && !creating && (
        <div className="demo-accounts">
          <span className="muted">Demo accounts</span>
          {demoAccounts.map((account) => (
            <button
              key={account.email} type="button" className="button button-small" disabled={busy}
              onClick={() => enter(api.login(account.email, account.password))}
            >
              {account.label}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
