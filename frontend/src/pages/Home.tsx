import { useCallback } from 'react'
import { ArrowRight } from 'lucide-react'
import { api } from '../lib/api'
import { splitCounterName } from '../lib/format'
import { useLanguage } from '../lib/language'
import { useLive } from '../lib/live'
import { savedCodes } from '../lib/tokens'
import { Notice } from '../ui/common'
import { ServiceList } from '../ui/ServiceList'

export function Home() {
  const { t } = useLanguage()
  const { data: board } = useLive(api.board)
  const { data: services, error } = useLive(api.services)
  const loadActive = useCallback(async () => {
    const results = await Promise.allSettled(savedCodes().slice(0, 5).map(api.track))
    return results.flatMap((r) => (r.status === 'fulfilled' && ['WAITING', 'CALLED'].includes(r.value.ticket.status) ? [r.value] : []))
  }, [])
  const { data: active } = useLive(loadActive)

  return (
    <>
      {active?.map(({ trackingCode, ticket }) => (
        <a key={trackingCode} className="active-token" href={`#/track/${trackingCode}`}>
          <strong className="token">{ticket.tokenNumber}</strong>
          <span>{ticket.status === 'CALLED' ? `${t('yourTurn')} ${ticket.counterName}` : `${t('activeToken')}: ${ticket.serviceName}`}</span>
          <b>{t('viewToken')} <ArrowRight size={17} aria-hidden="true" /></b>
        </a>
      ))}

      <section className="hero">
        <div>
          <h1>{t('heroTitle')}</h1>
          <p>{t('heroText')}</p>
          <div className="actions">
            <a className="button button-main button-big" href="#/join">{t('getToken')}</a>
            <a className="button button-big" href="#/track">{t('followToken')}</a>
          </div>
        </div>
        <div className="now-panel">
          <h2>{t('atCounters')}</h2>
          {board?.nowServing.length ? (
            <ul>
              {board.nowServing.slice(0, 4).map((row) => {
                const [counter, area] = splitCounterName(row.counterName)
                return (
                  <li key={row.counterId}>
                    <strong className="token">{row.tokenNumber}</strong>
                    <span><b>{counter}</b><small>{area || row.serviceName}</small></span>
                  </li>
                )
              })}
            </ul>
          ) : <p className="muted">{board ? t('nobodyServed') : t('loading')}</p>}
          <dl>
            <div><dt>{t('peopleWaiting')}</dt><dd>{board?.totalWaiting ?? '–'}</dd></div>
            <div><dt>{t('countersOpen')}</dt><dd>{board?.openCounters ?? '–'}</dd></div>
            <div><dt>{t('servedToday')}</dt><dd>{board?.servedToday ?? '–'}</dd></div>
          </dl>
        </div>
      </section>

      <section className="home-section">
        <h2>{t('servicesTitle')}</h2>
        {error && !services ? <Notice>{error}</Notice>
          : services?.length === 0 ? <p className="muted">{t('noServices')}</p>
          : <ServiceList services={services} />}
      </section>

      <section className="home-section">
        <h2>{t('howTitle')}</h2>
        <ol className="how">
          <li><h3>{t('how1')}</h3><p>{t('how1Text')}</p></li>
          <li><h3>{t('how2')}</h3><p>{t('how2Text')}</p></li>
          <li><h3>{t('how3')}</h3><p>{t('how3Text')}</p></li>
        </ol>
      </section>
    </>
  )
}
