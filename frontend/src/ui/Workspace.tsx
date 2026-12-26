import type { ReactNode } from 'react'
import { ChartNoAxesColumn, Headset, Layers, LogOut, Monitor, PanelsTopLeft, Star, Store, Users } from 'lucide-react'
import type { Session } from '../types'
import { setSession } from '../lib/api'
import { useOnline } from '../lib/live'
import { Brand, ThemeButton, type Theme } from './VisitorLayout'

const links = [
  { path: 'admin', label: 'Overview', Icon: ChartNoAxesColumn, admin: true },
  { path: 'staff', label: 'Counter desk', Icon: Headset },
  { path: 'admin/services', label: 'Services', Icon: Layers, admin: true },
  { path: 'admin/counters', label: 'Counters', Icon: Store, admin: true },
  { path: 'admin/ratings', label: 'Ratings', Icon: Star, admin: true },
  { path: 'admin/team', label: 'Team', Icon: Users, admin: true },
]

/** Sidebar layout for staff and admins. */
export function Workspace({ path, session, theme, children }: { path: string; session: Session; theme: Theme; children: ReactNode }) {
  const online = useOnline()
  const isAdmin = session.user.role === 'ADMIN'
  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="sidebar-top"><Brand /><ThemeButton {...theme} /></div>
        <nav aria-label="Workspace">
          {links.filter((link) => isAdmin || !link.admin).map(({ path: to, label, Icon }) => (
            <a key={to} href={`#/${to}`} aria-current={to === path ? 'page' : undefined}><Icon size={19} aria-hidden="true" />{label}</a>
          ))}
          <span className="nav-gap" />
          <a href="#/display"><Monitor size={19} aria-hidden="true" />Hall display</a>
          <a href="#/"><PanelsTopLeft size={19} aria-hidden="true" />Visitor site</a>
        </nav>
        <div className="account">
          <span className="avatar" aria-hidden="true">{session.user.name.charAt(0).toUpperCase()}</span>
          <span><strong>{session.user.name}</strong><small>{isAdmin ? 'Admin' : 'Staff'}, {online ? 'live' : 'reconnecting'}</small></span>
          <button type="button" className="icon-button" aria-label="Sign out" title="Sign out" onClick={() => setSession(null)}><LogOut size={19} /></button>
        </div>
      </aside>
      <main>{children}</main>
    </div>
  )
}
