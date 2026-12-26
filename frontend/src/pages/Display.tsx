import { useEffect, useState } from 'react'
import { ArrowRight, Maximize, Volume2 } from 'lucide-react'
import { api } from '../lib/api'
import { announce, announcementLanguages, unlockAudio } from '../lib/audio'
import { splitCounterName } from '../lib/format'
import { useNow } from '../lib/hooks'
import { useLive, useOnline, useQueueEvents } from '../lib/live'
import { readStore, writeStore } from '../lib/storage'

const LANGUAGE_KEY = 'smartqueue_languages'

export function Display() {
  const { data: board, error } = useLive(api.board)
  const online = useOnline()
  const now = new Date(useNow())
  const [sound, setSound] = useState(false)
  const [options, setOptions] = useState(announcementLanguages)
  const [languages, setLanguages] = useState<string[]>(() => readStore<string[]>(LANGUAGE_KEY) ?? ['en-IN'])
  const [flash, setFlash] = useState<string | null>(null)

  useEffect(() => {
    // Browsers load the list of voices a moment after the page opens.
    const update = () => setOptions(announcementLanguages())
    window.speechSynthesis?.addEventListener?.('voiceschanged', update)
    return () => window.speechSynthesis?.removeEventListener?.('voiceschanged', update)
  }, [])

  useQueueEvents((event) => {
    if ((event.type !== 'CALLED' && event.type !== 'RECALLED') || !event.tokenNumber || !event.counterName) return
    setFlash(event.tokenNumber)
    if (sound) {
      const usable = languages.filter((language) => options.some((option) => option.language === language))
      announce(event.tokenNumber, event.counterName, usable.length ? usable : ['en-IN'])
    }
  })

  useEffect(() => {
    if (!flash) return
    const timer = setTimeout(() => setFlash(null), 8000)
    return () => clearTimeout(timer)
  }, [flash])

  const toggleLanguage = (language: string) => {
    const next = languages.includes(language) ? languages.filter((l) => l !== language) : [...languages, language]
    if (next.length === 0) return
    setLanguages(next)
    writeStore(LANGUAGE_KEY, next)
  }

  return (
    <div className="board">
      <header>
        <a className="brand" href="#/"><img src="/favicon.svg" alt="" width="40" height="40" /> SmartQueue</a>
        <div className="board-tools">
          {!online && <span className="board-offline">Reconnecting…</span>}
          {sound ? options.length > 1 && options.map(({ language, label }) => (
            <button key={language} type="button" aria-pressed={languages.includes(language)} onClick={() => toggleLanguage(language)}>{label}</button>
          )) : (
            <button type="button" className="is-main" onClick={() => { unlockAudio(); setSound(true) }}>
              <Volume2 size={18} /> Turn on announcements
            </button>
          )}
          <button
            type="button" aria-label="Full screen"
            onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
          >
            <Maximize size={18} />
          </button>
        </div>
        <time>{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
      </header>

      <main>
        <section aria-label="Now serving" aria-live="polite">
          <div className="board-columns" aria-hidden="true"><span>Token</span><span>Go to</span></div>
          {error && !board && <p className="board-empty">{error}</p>}
          {board?.nowServing.length === 0 && <p className="board-empty">No token is being served right now.</p>}
          <ul className="board-rows">
            {board?.nowServing.slice(0, 6).map((row) => {
              const [counter, area] = splitCounterName(row.counterName)
              return (
                <li key={`${row.counterId}-${row.tokenNumber}`} className={flash === row.tokenNumber ? 'is-new' : undefined}>
                  <span className="board-token">{row.tokenNumber}</span>
                  <ArrowRight className="board-arrow" aria-hidden="true" />
                  <span className="board-counter"><strong>{counter}</strong><span>{area || row.serviceName}</span></span>
                </li>
              )
            })}
          </ul>
        </section>
        <aside aria-label="Next">
          <h2>Next</h2>
          {board?.nextUp.length === 0 && <p className="board-empty">Nobody is waiting.</p>}
          <ol>
            {board?.nextUp.slice(0, 10).map((next) => <li key={next.tokenNumber}>{next.tokenNumber}</li>)}
          </ol>
        </aside>
      </main>

      <footer>
        <span><b>{board?.totalWaiting ?? '–'}</b> waiting</span>
        <span><b>{board?.openCounters ?? '–'}</b> counters open</span>
        <span><b>{board?.servedToday ?? '–'}</b> served today</span>
      </footer>
    </div>
  )
}
