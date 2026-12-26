import { useState, type FormEvent } from 'react'
import { Search } from 'lucide-react'
import type { Priority, Service, Session } from '../types'
import { api } from '../lib/api'
import { documentList } from '../lib/format'
import { goTo } from '../lib/hooks'
import { useLanguage } from '../lib/language'
import { useLive } from '../lib/live'
import { rememberCode } from '../lib/tokens'
import type { WordKey } from '../lib/words'
import { Field, Notice, ServiceIcon, useAction } from '../ui/common'
import { ServiceList } from '../ui/ServiceList'
import { Steps } from '../ui/Steps'

export function Join({ session, serviceId }: { session: Session | null; serviceId: number | null }) {
  const { t } = useLanguage()
  const { data: services, error } = useLive(api.services)
  const service = services?.find((s) => s.id === serviceId && s.active)
  const waiting = serviceId !== null && !services && !error

  return (
    <div className="flow">
      <Steps current={service || waiting ? 2 : 1} />
      {error && !services ? <Notice>{error}</Notice>
        : waiting ? <p className="muted">{t('loading')}</p>
        : service ? <Details key={service.id} service={service} session={session} />
        : <Choose services={services} />}
    </div>
  )
}

function Choose({ services }: { services: Service[] | null }) {
  const { t } = useLanguage()
  const [question, setQuestion] = useState('')
  const [match, setMatch] = useState<{ id: number | null; text: string } | null>(null)
  const { busy, error, run } = useAction()

  const find = (event: FormEvent) => {
    event.preventDefault()
    if (!question.trim()) return
    void run(async () => {
      const answer = await api.ask(question)
      setMatch({
        id: answer.recommendedServiceId,
        text: answer.recommendedServiceName ? t('soundsLike', { name: answer.recommendedServiceName }) : t('notFound'),
      })
    })
  }

  return (
    <>
      <h1>{t('whichService')}</h1>
      <form className="finder" onSubmit={find}>
        <Search size={19} aria-hidden="true" />
        <input value={question} onChange={(e) => setQuestion(e.target.value)} aria-label={t('describe')} placeholder={t('describe')} />
        <button className="button button-small" disabled={busy || !question.trim()}>{t('find')}</button>
      </form>
      <p className="finder-result" role="status">{error ?? match?.text}</p>
      {services?.length === 0 ? <p className="muted">{t('noServices')}</p> : <ServiceList services={services} highlight={match?.id} />}
    </>
  )
}

const priorities: { value: Priority; label: WordKey; text: WordKey }[] = [
  { value: 'NORMAL', label: 'priorityNormal', text: 'priorityNormalText' },
  { value: 'HIGH', label: 'priorityHigh', text: 'priorityHighText' },
  { value: 'URGENT', label: 'priorityUrgent', text: 'priorityUrgentText' },
]

function Details({ service, session }: { service: Service; session: Session | null }) {
  const { t } = useLanguage()
  const [name, setName] = useState(session?.user.name ?? '')
  const [email, setEmail] = useState('')
  const [priority, setPriority] = useState<Priority>('NORMAL')
  const { busy, error, run } = useAction()
  const documents = documentList(service.requiredDocuments)

  const join = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => {
      const { trackingCode } = await api.join({ serviceId: service.id, userName: name, userEmail: email || undefined, priority })
      rememberCode(trackingCode)
      goTo(`track/${trackingCode}`)
    })
  }

  return (
    <>
      <h1>{t('stepDetails')}</h1>
      <div className="chosen">
        <ServiceIcon name={service.name} />
        <span className="service-name">
          <strong>{service.name}</strong>
          <span>
            {service.openCounters === 0 ? t('noCounter')
              : service.waiting === 0 && service.estimatedWaitMinutes <= 1 ? t('noWait')
              : `${t('minutes', { n: service.estimatedWaitMinutes })}, ${t('waitingCount', { n: service.waiting })}`}
          </span>
        </span>
        <a className="button button-small" href="#/join">{t('change')}</a>
      </div>

      <div className="details">
        <form onSubmit={join}>
          <Field label={t('yourName')}>
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoComplete="name" />
          </Field>
          {!session && (
            <Field label={t('emailOptional')} hint={t('emailHint')}>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </Field>
          )}
          <fieldset className="choices">
            <legend>{t('needPriority')}</legend>
            {priorities.map((option) => (
              <label key={option.value}>
                <input type="radio" name="priority" checked={priority === option.value} onChange={() => setPriority(option.value)} />
                <span><strong>{t(option.label)}</strong><small>{t(option.text)}</small></span>
              </label>
            ))}
          </fieldset>
          {service.openCounters === 0 && <Notice tone="warning">{t('joinWhileClosed')}</Notice>}
          {error && <Notice>{error}</Notice>}
          <button className="button button-main button-big" disabled={busy}>{busy ? t('gettingToken') : t('getToken')}</button>
        </form>
        <Bring documents={documents} />
      </div>
    </>
  )
}

export function Bring({ documents }: { documents: string[] }) {
  const { t } = useLanguage()
  return (
    <aside className="bring">
      <h2>{t('bringWithYou')}</h2>
      {documents.length ? <ul>{documents.map((document) => <li key={document}>{document}</li>)}</ul> : <p className="muted">{t('nothingToBring')}</p>}
    </aside>
  )
}
