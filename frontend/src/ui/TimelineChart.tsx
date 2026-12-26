import { useEffect, useRef, useState } from 'react'
import type { TimeBucket } from '../types'

const HEIGHT = 290
const PAD = { top: 12, right: 4, bottom: 26, left: 34 }

/** A round number at or above the highest value, that divides evenly into the grid lines. */
function niceMax(value: number) {
  for (let step = 1; ; step *= 10) {
    for (const factor of [1, 2, 5]) if (step * factor * 4 >= value) return step * factor * 4
  }
}

/** A column with rounded top corners and a square base. */
function column(x: number, y: number, width: number, height: number) {
  const r = Math.min(4, height, width / 2)
  return `M${x},${y + height}v${-(height - r)}q0,${-r} ${r},${-r}h${width - 2 * r}q${r},0 ${r},${r}v${height - r}z`
}

export function TimelineChart({ data, unit }: { data: TimeBucket[]; unit: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const [active, setActive] = useState<number | null>(null)
  const [table, setTable] = useState(false)

  useEffect(() => {
    if (!ref.current) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, entry.contentRect.width)))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])

  const max = niceMax(Math.max(1, ...data.map((d) => Math.max(d.joined, d.served))))
  const plotHeight = HEIGHT - PAD.top - PAD.bottom
  const band = (width - PAD.left - PAD.right) / data.length
  const bar = Math.min(18, Math.max(3, (band - 8) / 2))
  const y = (value: number) => PAD.top + plotHeight * (1 - value / max)
  const every = Math.ceil(46 / band)
  const point = active === null ? null : data[active]

  return (
    <div>
      <div className="legend">
        <span><i className="series-1" />Joined</span>
        <span><i className="series-2" />Served</span>
        <button type="button" className="link" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</button>
      </div>
      {table ? (
        <div className="table-wrap">
          <table>
            <thead><tr><th>{unit}</th><th className="num">Joined</th><th className="num">Served</th></tr></thead>
            <tbody>{data.map((d) => <tr key={d.label}><td>{d.label}</td><td className="num">{d.joined}</td><td className="num">{d.served}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div className="chart" ref={ref} onMouseLeave={() => setActive(null)}>
          <svg width={width} height={HEIGHT} role="img" aria-label={`Visitors who joined and were served, by ${unit.toLowerCase()}. Use Show table for the numbers.`}>
            {[0, 1, 2, 3, 4].map((i) => (
              <g key={i}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y((max / 4) * i)} y2={y((max / 4) * i)} className={i ? 'grid' : 'axis'} />
                <text x={PAD.left - 8} y={y((max / 4) * i) + 4} textAnchor="end">{(max / 4) * i}</text>
              </g>
            ))}
            {data.map((d, i) => {
              const x = PAD.left + band * i
              const center = x + band / 2
              return (
                <g key={d.label} onMouseEnter={() => setActive(i)}>
                  <rect x={x} y={PAD.top} width={band} height={plotHeight} className={active === i ? 'band is-active' : 'band'} />
                  {d.joined > 0 && <path d={column(center - bar - 1, y(d.joined), bar, y(0) - y(d.joined))} className="series-1" />}
                  {d.served > 0 && <path d={column(center + 1, y(d.served), bar, y(0) - y(d.served))} className="series-2" />}
                  {i % every === 0 && <text x={center} y={HEIGHT - 8} textAnchor="middle">{d.label}</text>}
                </g>
              )
            })}
          </svg>
          {point && active !== null && (
            <div className="tooltip" style={{ left: Math.min(width - 70, Math.max(70, PAD.left + band * (active + 0.5))) }}>
              <strong>{point.label}</strong>
              <span><i className="series-1" />{point.joined} joined</span>
              <span><i className="series-2" />{point.served} served</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
