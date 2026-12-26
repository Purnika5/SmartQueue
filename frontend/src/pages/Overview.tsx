import { useCallback, useState } from 'react'
import { ArrowDown, ArrowUp, Download, Info, TriangleAlert } from 'lucide-react'
import type { Activity, Range, Stats } from '../types'
import { api } from '../lib/api'
import { clock, splitCounterName } from '../lib/format'
import { useLive } from '../lib/live'
import { Empty, Notice, useAction } from '../ui/common'
import { TimelineChart } from '../ui/TimelineChart'

export function Overview() {
  const [range, setRange] = useState<Range>('today')
  const load = useCallback(() => api.stats(range), [range])
  const { data: stats, error } = useLive(load)
  const { busy, error: actionError, run } = useAction()

  const download = () => run(async () => {
    const url = URL.createObjectURL(await api.exportCsv(range))
    const link = document.createElement('a')
    link.href = url
    link.download = `smartqueue-${range}.csv`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  })

  return (
    <>
      <div className="page-head">
        <h1>Overview</h1>
        <div className="page-tools">
          <fieldset className="segmented" aria-label="Period">
            {([['today', 'Today'], ['week', 'Last 7 days']] as const).map(([value, label]) => (
              <label key={value}>
                <input type="radio" name="range" checked={range === value} onChange={() => setRange(value)} /><span>{label}</span>
              </label>
            ))}
          </fieldset>
          <button type="button" className="button" onClick={download} disabled={busy}><Download size={18} /> Export CSV</button>
        </div>
      </div>
      {(error || actionError) && <Notice>{error ?? actionError}</Notice>}
      {!stats && !error && <p className="muted">Loading figures…</p>}
      {stats && <Figures stats={stats} range={range} />}
    </>
  )
}

function Figures({ stats, range }: { stats: Stats; range: Range }) {
  const compared = range === 'today' ? 'yesterday by now' : 'the 7 days before'
  const { previous } = stats
  const called = stats.serving + stats.served + stats.skipped > 0
  return (
    <>
      {stats.insights.map((insight) => (
        <Notice key={insight.text} tone={insight.level}>
          {insight.level === 'warning' ? <TriangleAlert size={19} /> : <Info size={19} />}<span>{insight.text}</span>
        </Notice>
      ))}
      <dl className="kpis">
        <div><dt>Waiting now</dt><dd>{stats.waiting}</dd><p>{stats.openCounters} of {stats.totalCounters} counters open</p></div>
        <div>
          <dt>Served</dt><dd>{stats.served}</dd>
          <Change now={stats.served} before={previous.served} higherIsBetter text={`${previous.served} ${compared}`} />
        </div>
        <div>
          <dt>Average wait</dt><dd>{called ? <>{stats.averageWaitMinutes.toFixed(1)} <small>min</small></> : '–'}</dd>
          <Change now={called ? stats.averageWaitMinutes : 0} before={previous.averageWaitMinutes} text={`${previous.averageWaitMinutes.toFixed(1)} min ${compared}`} />
        </div>
        <div>
          <dt>Time at counter</dt><dd>{stats.served ? <>{stats.averageServiceMinutes.toFixed(1)} <small>min</small></> : '–'}</dd>
          <Change now={stats.averageServiceMinutes} before={previous.averageServiceMinutes} text={`${previous.averageServiceMinutes.toFixed(1)} min ${compared}`} />
        </div>
      </dl>

      <div className="overview-grid">
        <section className="panel">
          <h2>{range === 'today' ? 'Visitors by hour' : 'Visitors by day'}</h2>
          <TimelineChart data={stats.timeline} unit={range === 'today' ? 'Hour' : 'Day'} />
        </section>
        <section className="panel">
          <h2>Latest activity</h2>
          <ActivityFeed items={stats.activity} />
        </section>
        <section className="panel">
          <h2>Wait for a new visitor</h2>
          <WaitBars stats={stats} />
        </section>
        <section className="panel">
          <h2>How visits ended</h2>
          <Outcomes stats={stats} />
        </section>
      </div>
    </>
  )
}

function Change({ now, before, higherIsBetter, text }: { now: number; before: number; higherIsBetter?: boolean; text: string }) {
  if (!before) return <p>Nothing to compare with yet</p>
  if (!now) return <p>{text}</p>
  const percent = Math.round(((now - before) / before) * 100)
  if (percent === 0) return <p>Same as before</p>
  const good = percent > 0 === Boolean(higherIsBetter)
  return (
    <p title={text}>
      <b className={good ? 'is-good' : 'is-bad'}>{percent > 0 ? <ArrowUp size={14} aria-label="up" /> : <ArrowDown size={14} aria-label="down" />}{Math.abs(percent)}%</b> {text}
    </p>
  )
}

const activityText: Record<Activity['type'], (a: Activity) => string> = {
  JOINED: (a) => `joined ${a.serviceName}`,
  CALLED: (a) => `called to ${splitCounterName(a.counterName ?? 'a counter')[0]}`,
  COMPLETED: (a) => `finished at ${splitCounterName(a.counterName ?? 'the counter')[0]}`,
  SKIPPED: () => 'missed their turn',
  CANCELLED: () => 'left the line',
}

function ActivityFeed({ items }: { items: Activity[] }) {
  if (items.length === 0) return <Empty title="Nothing yet">New tokens and calls show up here.</Empty>
  return (
    <ul className="activity">
      {items.slice(0, 8).map((item) => (
        <li key={item.tokenNumber + item.type + item.at} className={`is-${item.type.toLowerCase()}`}>
          <span><strong>{item.tokenNumber}</strong> {activityText[item.type](item)}</span><time>{clock(item.at)}</time>
        </li>
      ))}
    </ul>
  )
}

function WaitBars({ stats }: { stats: Stats }) {
  const max = Math.max(stats.waitTargetMinutes * 1.4, ...stats.services.map((s) => s.estimatedWaitMinutes))
  if (stats.services.length === 0) return <Empty title="No services yet" />
  return (
    <div className="bars">
      {stats.services.map((service) => (
        <div key={service.id} className="bar-row" title={`${service.name}: ${service.waiting} waiting, ${service.openCounters} open counters, ${service.served} served`}>
          <span>{service.name}<small>{service.waiting} waiting, {service.openCounters} {service.openCounters === 1 ? 'counter' : 'counters'} open</small></span>
          <div className="bar-track">
            {service.openCounters > 0 && <i style={{ width: `${(service.estimatedWaitMinutes / max) * 100}%` }} />}
            <em style={{ left: `${(stats.waitTargetMinutes / max) * 100}%` }} />
          </div>
          <strong>{service.openCounters ? `${service.estimatedWaitMinutes} min` : 'Closed'}</strong>
        </div>
      ))}
      <p className="target-key"><em /> Target: {stats.waitTargetMinutes} min. {stats.withinTargetPercent}% of people were called within it.</p>
    </div>
  )
}

function Outcomes({ stats }: { stats: Stats }) {
  const parts = [
    { label: 'Served', value: stats.served, className: 'part-served' },
    { label: 'Missed their turn', value: stats.skipped, className: 'part-missed' },
    { label: 'Left the line', value: stats.cancelled, className: 'part-left' },
  ]
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  if (total === 0) return <Empty title="No finished visits yet" />
  return (
    <>
      <div className="split" aria-hidden="true">
        {parts.filter((part) => part.value > 0).map((part) => <i key={part.label} className={part.className} style={{ flexGrow: part.value }} />)}
      </div>
      <ul className="split-key">
        {parts.map((part) => (
          <li key={part.label}><i className={part.className} />{part.label}<strong>{part.value}</strong><small>{Math.round((part.value / total) * 100)}%</small></li>
        ))}
      </ul>
    </>
  )
}
