import type { ReactNode } from 'react'
import { CircleUserRound, House, LogOut, Monitor, Moon, Sun, Ticket, TicketPlus } from 'lucide-react'
import type { Session } from '../types'
import { setSession } from '../lib/api'
import { useLanguage } from '../lib/language'
import { languages, type Language, type WordKey } from '../lib/words'
import { useOnline } from '../lib/live'
import { Assistant } from './Assistant'

const links: { path: string; label: WordKey; Icon: typeof House }[] = [
  { path: '', label: 'home', Icon: House },
  { path: 'join', label: 'getToken', Icon: TicketPlus },
  { path: 'track', label: 'myTokens', Icon: Ticket },
  { path: 'display', label: 'hallDisplay', Icon: Monitor },
]

export interface Theme {
  theme: string
  toggle: () => void
}

export function ThemeButton({ theme, toggle }: Theme) {
  return (
    <button type="button" className="icon-button" onClick={toggle} aria-label={theme === 'dark' ? 'Use the light theme' : 'Use the dark theme'}>
      {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  )
}

export function Brand() {
  return <a className="brand" href="#/"><img src="/favicon.svg" alt="" width="32" height="32" />SmartQueue</a>
}

export function VisitorLayout({ page, session, theme, children }: {
  page: string; session: Session | null; theme: Theme; children: ReactNode
}) {
  const { language, setLanguage, t } = useLanguage()
  const online = useOnline()
  const isTeam = session && session.user.role !== 'CUSTOMER'

  return (
    <div className="visitor">
      <header className="topbar">
        <Brand />
        <nav className="main-nav" aria-label={t('home')}>
          {links.map(({ path, label, Icon }) => (
            <a key={path} href={`#/${path}`} aria-current={path === page ? 'page' : undefined}>
              <Icon size={21} aria-hidden="true" /><span>{t(label)}</span>
            </a>
          ))}
        </nav>
        <div className="topbar-end">
          {!online && <span className="offline" role="status">{t('reconnecting')}</span>}
          <select className="language" aria-label={t('language')} value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
            {(Object.keys(languages) as Language[]).map((code) => <option key={code} value={code}>{languages[code].label}</option>)}
          </select>
          <ThemeButton {...theme} />
          {isTeam ? <a className="button button-small account-link" href={session.user.role === 'ADMIN' ? '#/admin' : '#/staff'}><CircleUserRound size={20} aria-hidden="true" /><span>{t('workspace')}</span></a>
            : session ? (
              <button type="button" className="icon-button" aria-label={t('signOut')} title={t('signOut')} onClick={() => setSession(null)}><LogOut size={19} /></button>
            ) : <a className="button button-small account-link" href="#/signin"><CircleUserRound size={20} aria-hidden="true" /><span>{t('signIn')}</span></a>}
        </div>
      </header>
      <main>{children}</main>
      {page !== 'signin' && <Assistant />}
    </div>
  )
}
