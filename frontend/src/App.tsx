import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from './types'
import { getSession, setSession, watchSession } from './lib/api'
import { useRoute } from './lib/hooks'
import { initialLanguage, LANGUAGE_KEY, LanguageContext, translator } from './lib/language'
import { writeStore } from './lib/storage'
import type { Language } from './lib/words'
import { Home } from './pages/Home'
import { Join } from './pages/Join'
import { Track } from './pages/Track'
import { Desk } from './pages/Desk'
import { Display } from './pages/Display'
import { Overview } from './pages/Overview'
import { Counters, Ratings, Services, Team } from './pages/Manage'
import { SignIn } from './pages/SignIn'
import { VisitorLayout } from './ui/VisitorLayout'
import { Workspace } from './ui/Workspace'
import { Notice } from './ui/common'

const workspacePages: Record<string, { page: ReactNode; admin?: boolean }> = {
  staff: { page: <Desk /> },
  admin: { page: <Overview />, admin: true },
  'admin/services': { page: <Services />, admin: true },
  'admin/counters': { page: <Counters />, admin: true },
  'admin/ratings': { page: <Ratings />, admin: true },
  'admin/team': { page: <Team />, admin: true },
}

function useTheme() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme ?? 'light')
  const toggle = useCallback(() => {
    setTheme((current) => {
      const next = current === 'dark' ? 'light' : 'dark'
      document.documentElement.dataset.theme = next
      try {
        localStorage.setItem('smartqueue_theme', next)
      } catch { /* The choice lasts until the page is closed. */ }
      return next
    })
  }, [])
  return { theme, toggle }
}

export function App() {
  const route = useRoute()
  const [page = '', detail] = route
  const path = route.join('/')
  const [session, updateSession] = useState<Session | null>(getSession)
  const [language, setLanguage] = useState<Language>(initialLanguage)
  const theme = useTheme()

  useEffect(() => watchSession(updateSession), [])
  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  const languageValue = useMemo(() => ({
    language,
    setLanguage: (next: Language) => {
      setLanguage(next)
      writeStore(LANGUAGE_KEY, next)
    },
    t: translator(language),
  }), [language])

  if (page === 'display') return <Display />

  const target = workspacePages[path]
  if (target) {
    const role = session?.user.role
    if (session && (role === 'ADMIN' || (role === 'STAFF' && !target.admin))) {
      return <Workspace path={path} session={session} theme={theme}>{target.page}</Workspace>
    }
    return (
      <LanguageContext value={languageValue}>
        <VisitorLayout page="signin" session={session} theme={theme}>
          {session && <Notice><span>{session.user.name}, your account can’t open this page. <button type="button" className="link" onClick={() => setSession(null)}>Sign out</button> to use another one.</span></Notice>}
          <SignIn staff />
        </VisitorLayout>
      </LanguageContext>
    )
  }

  return (
    <LanguageContext value={languageValue}>
      <VisitorLayout page={page} session={session} theme={theme}>
        {page === '' ? <Home />
          : page === 'join' ? <Join session={session} serviceId={detail ? Number(detail) : null} />
          : page === 'track' ? <Track key={detail ?? ''} code={detail} session={session} />
          : page === 'signin' ? <SignIn />
          : <Notice tone="info"><span>That page doesn’t exist. <a href="#/">Go to the home page</a></span></Notice>}
      </VisitorLayout>
    </LanguageContext>
  )
}
