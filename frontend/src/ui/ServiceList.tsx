import { ChevronRight } from 'lucide-react'
import type { Service } from '../types'
import { useLanguage } from '../lib/language'
import { ServiceIcon } from './common'

/** Services as large rows that open the next step. */
export function ServiceList({ services, highlight }: { services: Service[] | null; highlight?: number | null }) {
  const { t } = useLanguage()
  if (!services) return <div className="service-grid">{[1, 2, 3, 4].map((i) => <div key={i} className="service-card is-loading" />)}</div>

  const waitOf = (service: Service) => {
    if (!service.active) return { text: t('closed'), level: 'off' }
    if (service.openCounters === 0) return { text: t('noCounter'), level: 'off' }
    if (service.waiting === 0 && service.estimatedWaitMinutes <= 1) return { text: t('noWait'), level: 'short' }
    const minutes = service.estimatedWaitMinutes
    return { text: t('minutes', { n: minutes }), level: minutes <= 10 ? 'short' : minutes <= 25 ? 'medium' : 'long' }
  }

  return (
    <ul className="service-grid">
      {services.map((service) => {
        const wait = waitOf(service)
        const content = (
          <>
            <ServiceIcon name={service.name} />
            <span className="service-name"><strong>{service.name}</strong><span>{service.description}</span></span>
            <span className={`wait wait-${wait.level}`}>
              <strong>{wait.text}</strong>
              {service.active && <span>{service.waiting ? t('waitingCount', { n: service.waiting }) : t('nobodyWaiting')}</span>}
            </span>
          </>
        )
        return (
          <li key={service.id}>
            {service.active ? (
              <a className={highlight === service.id ? 'service-card is-match' : 'service-card'} href={`#/join/${service.id}`}>
                {content}<ChevronRight className="chevron" size={20} aria-hidden="true" />
              </a>
            ) : <div className="service-card is-closed">{content}</div>}
          </li>
        )
      })}
    </ul>
  )
}
