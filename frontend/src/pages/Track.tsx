import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import QRCode from 'qrcode'
import { Bell, Check, Printer, Star } from 'lucide-react'
import type { MyTicket, Session, TicketStatus, Tracking } from '../types'
import { api } from '../lib/api'
import { playChime, unlockAudio } from '../lib/audio'
import { clock, documentList, splitCounterName } from '../lib/format'
import { goTo } from '../lib/hooks'
import { useLanguage } from '../lib/language'
import { useLive } from '../lib/live'
import { savedCodes } from '../lib/tokens'
import type { WordKey } from '../lib/words'
import { Empty, Field, Notice, StatusTag, useAction } from '../ui/common'
import { Steps } from '../ui/Steps'
import { Bring } from './Join'

const statusWord: Record<TicketStatus, WordKey> = {
  WAITING: 'statusWaiting', CALLED: 'statusCalled', COMPLETED: 'statusCompleted',
  SKIPPED: 'statusSkipped', CANCELLED: 'statusCancelled', EXPIRED: 'statusExpired',
}

export function Track({ code, session }: { code?: string; session: Session | null }) {
  return code ? <TicketPage code={code} /> : <MyTokens session={session} />
}

function MyTokens({ session }: { session: Session | null }) {
  const { t } = useLanguage()
  const [code, setCode] = useState('')
  const load = useCallback(async (): Promise<MyTicket[]> => {
    if (session) return api.myTickets()
    const results = await Promise.allSettled(savedCodes().map(api.track))
    return results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
  }, [session])
  const { data, error } = useLive(load)

  return (
    <div className="flow">
      <h1>{t('myTokens')}</h1>
      {error && <Notice>{error}</Notice>}
      {data?.length === 0 && (
        <div className="panel">
          <Empty title={t('noTokens')}>{t('noTokensText')}</Empty>
          <a className="button button-main" href="#/join">{t('getToken')}</a>
        </div>
      )}
      <ul className="token-list">
        {data?.map(({ trackingCode, ticket }) => (
          <li key={trackingCode}>
            <a href={`#/track/${trackingCode}`}>
              <strong className="token">{ticket.tokenNumber}</strong>
              <span>{ticket.serviceName}<small>{t('joinedAt', { time: clock(ticket.createdAt) })}</small></span>
              <StatusTag status={ticket.status} label={t(statusWord[ticket.status])} />
            </a>
          </li>
        ))}
      </ul>
      <form className="code-form" onSubmit={(e) => { e.preventDefault(); goTo(`track/${code.trim()}`) }}>
        <Field label={t('trackingCode')}>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required maxLength={32} autoComplete="off" />
        </Field>
        <button className="button">{t('open')}</button>
      </form>
    </div>
  )
}

const notifications = () => ('Notification' in window ? Notification.permission : 'denied')

function TicketPage({ code }: { code: string }) {
  const { t } = useLanguage()
  const load = useCallback(() => api.track(code), [code])
  const { data, error, refresh } = useLive(load)
  const { busy, error: actionError, run } = useAction()
  const [permission, setPermission] = useState(notifications)
  const [leaving, setLeaving] = useState(false)
  const [qr, setQr] = useState('')
  const previous = useRef<string | null>(null)

  const status = data?.ticket.status
  const counterName = data?.ticket.counterName
  const token = data?.ticket.tokenNumber
  const turnText = t('yourTurn')

  useEffect(() => {
    QRCode.toDataURL(window.location.href, { margin: 0, width: 264, color: { dark: '#0f1b2d', light: '#ffffff' } })
      .then(setQr, () => setQr(''))
  }, [])

  useEffect(() => {
    if (!status) return
    if (previous.current === 'WAITING' && status === 'CALLED') {
      playChime()
      navigator.vibrate?.([200, 100, 200])
      if (notifications() === 'granted') {
        try {
          new Notification(`${token}`, { body: `${turnText} ${counterName}`, icon: '/favicon.svg' })
        } catch { /* Some phones only allow notifications from installed apps. */ }
      }
    }
    previous.current = status
  }, [status, token, counterName, turnText])

  if (error && !data) {
    return <div className="flow"><Notice>{error}</Notice><a className="button" href="#/track">{t('tryAnotherCode')}</a></div>
  }
  if (!data) return <div className="flow muted">{t('loading')}</div>

  const { ticket } = data
  const isOpen = ticket.status === 'WAITING' || ticket.status === 'CALLED'

  return (
    <div className="flow">
      {ticket.status === 'WAITING' && <Steps current={3} />}

      <article className={isOpen ? 'pass' : 'pass is-over'}>
        <div className="pass-main">
          <p className="pass-service">{ticket.serviceName}</p>
          <h1 className="token">{ticket.tokenNumber}</h1>
          <p className="muted">{ticket.customerName}. {t('joinedAt', { time: clock(ticket.createdAt) })}</p>
        </div>
        {isOpen && (
          <div className="pass-stub">
            {qr && <span className="qr"><img src={qr} alt={t('showOnPhone')} width="112" height="112" /></span>}
            <small>{t('showOnPhone')}</small>
            {data.trackingCode.length <= 10 && <b>{data.trackingCode}</b>}
          </div>
        )}
        {ticket.status !== 'EXPIRED' && ticket.status !== 'CANCELLED' && <Progress status={ticket.status} />}
      </article>

      <div role="status"><Situation tracking={data} /></div>
      {actionError && <Notice>{actionError}</Notice>}

      {ticket.status === 'WAITING' && (
        <>
          <Bring documents={documentList(data.requiredDocuments)} />
          {permission === 'granted' && <p className="muted">{t('alertOn')}</p>}
          {leaving ? (
            <div className="panel leave">
              <strong>{t('leaveQuestion')}</strong>
              <div className="actions">
                <button type="button" className="button" onClick={() => setLeaving(false)}>{t('stay')}</button>
                <button type="button" className="button button-danger" disabled={busy} onClick={() => run(async () => { await api.cancel(code); await refresh() })}>{t('yesLeave')}</button>
              </div>
            </div>
          ) : (
            <div className="actions">
              {permission === 'default' && (
                <button type="button" className="button button-main" onClick={() => { unlockAudio(); void Notification.requestPermission().then(setPermission) }}>
                  <Bell size={18} /> {t('alertMe')}
                </button>
              )}
              <button type="button" className="button" onClick={() => window.print()}><Printer size={18} /> {t('print')}</button>
              <button type="button" className="button button-danger" onClick={() => setLeaving(true)}>{t('leaveLine')}</button>
            </div>
          )}
        </>
      )}

      {ticket.status === 'COMPLETED' && (ticket.rating
        ? <p>{t('thankYou', { n: ticket.rating })}</p>
        : <Rating code={code} onDone={refresh} />)}
      {!isOpen && <div><a className="button button-main" href="#/join">{t('anotherToken')}</a></div>}
    </div>
  )
}

function Progress({ status }: { status: TicketStatus }) {
  const { t } = useLanguage()
  const reached = status === 'WAITING' ? 1 : status === 'CALLED' || status === 'SKIPPED' ? 2 : 3
  return (
    <ol className="progress">
      {(['progressJoined', 'progressWaiting', 'progressCalled', 'progressDone'] as const).map((label, i) => (
        <li key={label} className={i < reached || status === 'COMPLETED' ? 'is-done' : i === reached ? 'is-now' : undefined}>
          <i>{(i < reached || status === 'COMPLETED') && <Check size={13} aria-hidden="true" />}</i>{t(label)}
        </li>
      ))}
    </ol>
  )
}

function Situation({ tracking }: { tracking: Tracking }) {
  const { t } = useLanguage()
  const { ticket, positionAhead, estimatedWaitMinutes, openCounters } = tracking
  if (ticket.status === 'WAITING') {
    return (
      <>
        <dl className="figures">
          <div><dt>{t('peopleAhead')}</dt><dd>{positionAhead}</dd></div>
          <div><dt>{t('estimatedWait')}</dt><dd className={openCounters ? undefined : 'is-text'}>{openCounters ? t('minutes', { n: estimatedWaitMinutes }) : t('noCounter')}</dd></div>
        </dl>
        {positionAhead === 0 && openCounters > 0 && <p className="next-note">{t('youAreNext')}</p>}
      </>
    )
  }
  if (ticket.status === 'CALLED') {
    const [counter, area] = splitCounterName(ticket.counterName ?? '')
    return <div className="your-turn"><span>{t('yourTurn')}</span><strong>{counter}</strong>{area && <span>{area}</span>}</div>
  }
  const text = { COMPLETED: 'completedText', SKIPPED: 'skippedText', CANCELLED: 'cancelledText', EXPIRED: 'expiredText' } as const
  return <p className="ended">{t(text[ticket.status])}</p>
}

function Rating({ code, onDone }: { code: string; onDone: () => Promise<void> }) {
  const { t } = useLanguage()
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const { busy, error, run } = useAction()
  const submit = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => { await api.rate(code, rating, comment); await onDone() })
  }
  return (
    <form className="panel rating" onSubmit={submit}>
      <fieldset>
        <legend>{t('howWasVisit')}</legend>
        {[1, 2, 3, 4, 5].map((value) => (
          <label key={value} className={value <= rating ? 'is-on' : undefined}>
            <input type="radio" name="rating" checked={rating === value} onChange={() => setRating(value)} aria-label={t('outOfFive', { n: value })} />
            <Star size={32} aria-hidden="true" />
          </label>
        ))}
      </fieldset>
      {rating > 0 && (
        <>
          <Field label={t('commentOptional')}>
            <textarea rows={2} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />
          </Field>
          {error && <Notice>{error}</Notice>}
          <button className="button button-main" disabled={busy}>{t('sendRating')}</button>
        </>
      )}
    </form>
  )
}
