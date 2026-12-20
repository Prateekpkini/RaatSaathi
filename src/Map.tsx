import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, CirclePause, MapPin, Route, Check, List, Map as MapIcon } from 'lucide-react'
import { type Board, type Mode, type Plan, plural, total } from './model'
import { Building, City, People } from './art'

type Props = {
  b: Board
  mode: Mode
  plan: Plan
  focus: string
  setFocus: (id: string) => void
  open: (s: string) => void
  animate: boolean
}

function summary(b: Board, mode: Mode, p: Plan) {
  if (b.paused) return 'Committed places exceed capacity. Approvals paused for review.'
  if (Object.values(b.sites).some((s) => s.stale))
    return 'Overdue capacity report. Refresh it in caretaker view to plan again.'
  if (b.families.some((f) => !f.consent))
    return 'Requests without consent are excluded. Review the family queue.'
  if (b.families.every((f) => f.status === 'arrived'))
    return 'All families have checked in at their shelters.'
  if (b.families.every((f) => f.status === 'held' || f.status === 'arrived'))
    return 'All families approved. Check in each group with its arrival code.'
  if (b.sent) return 'Proposals sent. Each shelter must approve its own requests.'
  if (mode === 'joint' && b.plans.explanation) return b.plans.explanation
  if (p.people === total(b)) return 'Every family can stay together. Review each match before sending.'
  const left = Object.values(p.remaining).reduce((a, c) => a + c, 0)
  if (b.fixture === 'limited') return 'Only A has step-free access. Review the families still waiting.'
  if (Object.values(b.sites).some((s) => s.walkins)) {
    const spare = Object.values(b.plans.joint.remaining).reduce((a, c) => a + c, 0)
    if (spare === 1 && b.families.some((f) => b.plans.joint.reasons[f.id] && f.size === 2))
      return `Walk-in recorded. ${b.plans.joint.people} fit at most. The one spare place can’t take a pair.`

    return (
      'Walk-in recorded. ' +
      b.plans.joint.people +
      ' of ' +
      total(b) +
      ' fit together at most. Review the shortfall.'
    )
  }
  if (
    b.families.some((f) => f.size === 2 && p.reasons[f.id]) &&
    Object.keys(p.reasons).length === 1 &&
    Object.values(p.remaining).every((n) => n === 1) &&
    left === 2
  )
    return 'One place left at each shelter. The waiting pair needs both together.'
  return 'Some families still need a place together. Review their options.'
}

function Network({ b, plan, mode, focus, setFocus, open, animate }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 760, h: 400 })
  useLayoutEffect(() => {
    const el = ref.current!
    const observer = new ResizeObserver(([{ contentRect: r }]) => setSize({ w: r.width, h: r.height }))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const { w, h } = size
  const small = w < 500
  const x1 = small ? 74 : Math.max(w * 0.2, 120)
  const x2 = w - (small ? 117 : Math.max(w * 0.255, 180))
  const distance = x2 - x1
  const step = h / b.families.length
  const sy = (id: string) => h * (id === 'A' ? 0.25 : 0.75)
  const linked = plan.assigned[focus] || focus
  const hover = (id: string) => ({
    onFocus: () => setFocus(id),
    onBlur: () => setFocus(''),
    onMouseEnter: () => setFocus(id),
    onMouseLeave: () => setFocus(''),
  })
  return (
    <div className={'network ' + (animate ? 'animate' : '')} ref={ref}>
      <svg className="lines" width="100%" height="100%" aria-hidden>
        {b.families.map((f, i) => {
          const site = plan.assigned[f.id]
          const group = b.families.filter((g) => site && plan.assigned[g.id] === site)
          const index = group.indexOf(f)
          const y = step * (i + 0.5)
          const end = site ? sy(site) + (index - (group.length - 1) / 2) * (small ? 12 : 20) : y
          const dx = site ? distance : distance * 0.62
          const x = x1 + dx
          const path = `M${x1} ${y} C${x1 + dx * 0.48} ${y}, ${x1 + dx * 0.52} ${end}, ${x} ${end}`
          const active = focus === f.id || site === focus
          const color = !site
            ? '#ff9289'
            : f.status === 'arrived'
              ? '#bad9ee'
              : f.status === 'held' || mode === 'joint'
                ? '#63dbb4'
                : '#ffc56b'
          const t = Math.max(small ? 0.205 : 0.218, (small ? 27 : 44) / dx)
          const labelX = x1 + dx * (3 * (1 - t) ** 2 * t * 0.48 + 3 * (1 - t) * t * t * 0.52 + t ** 3)
          const labelY = y + (end - y) * (3 * t * t - 2 * t * t * t)
          const width = small ? 42 : 72
          return (
            <g
              key={mode + f.id + (site || '')}
              className={'path ' + (focus && !active ? 'fade' : '')}
              style={{ animationDelay: Math.min(i * 135, 600) + 'ms' }}
              color={color}
            >
              <path d={path} stroke="#091522" strokeWidth="8" fill="none" opacity=".8" />
              <path
                className="track"
                d={path}
                stroke="currentColor"
                strokeDasharray={!site ? '3 7' : f.status === 'held' ? '10 4' : undefined}
                strokeLinecap="round"
                strokeWidth={active ? 4 : 2.6}
                fill="none"
              />
              <circle
                cx={x1}
                cy={y}
                r={small ? 3.5 : 5}
                stroke="currentColor"
                strokeWidth="2"
                fill="#102338"
              />
              <circle
                cx={x}
                cy={end}
                r={site ? 5 : 9}
                stroke="currentColor"
                strokeWidth="2"
                fill={site ? 'currentColor' : '#362633'}
              />
              {site ? (
                <g transform={`translate(${labelX} ${labelY})`}>
                  <rect
                    x={-width / 2}
                    y={small ? -11 : -14}
                    width={width}
                    height={small ? 22 : 28}
                    rx="13"
                    fill="#102338"
                    stroke="currentColor"
                  />
                  <text
                    x={small ? 0 : -7}
                    y="4.5"
                    textAnchor="middle"
                    fill="currentColor"
                    fontSize={small ? 11 : 13}
                    fontWeight="800"
                  >
                    {f.status === 'arrived'
                      ? 'In'
                      : f.status === 'held'
                        ? 'Held'
                        : b.zones[f.zone][site] + (small ? 'm' : ' min')}
                  </text>
                  {!small && (
                    <path
                      d="M19-4L23 0L19 4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  )}
                </g>
              ) : (
                <g>
                  <path d={`M${x - 2} ${end - 3}v6m4-6v6`} stroke="currentColor" strokeWidth="2" />
                  <text
                    x={x1 + dx / 2}
                    y={y - 11}
                    textAnchor="middle"
                    fill="currentColor"
                    fontSize={small ? 11 : 14}
                    fontWeight="800"
                  >
                    Waiting
                  </text>
                </g>
              )}
            </g>
          )
        })}
      </svg>
      {b.families.map((f, i) => (
        <button
          key={f.id}
          className={
            'party ' + (focus === f.id ? 'active ' : '') + (!plan.assigned[f.id] ? 'waiting' : '')
          }
          style={{ top: step * (i + 0.5), width: x1 - 6, left: 0 }}
          {...hover(f.id)}
          onClick={() => open(f.id)}
          aria-label={f.id + ', ' + plural(f.size) + ', ' + (plan.assigned[f.id] || 'waiting')}
        >
          <People count={f.size} index={i} />
          <span>{f.id}</span>
        </button>
      ))}
      {Object.entries(b.sites).map(([k, s]) => {
        const left = plan.remaining[k]
        const count = s.capacity - left
        return (
          <button
            key={k}
            className={'shelter ' + (linked === k ? 'active' : '')}
            style={{ width: w - x2 - 5, top: sy(k) }}
            onClick={() => open(k)}
            {...hover(k)}
          >
            <Building site={k} stale={s.stale} />
            <strong>
              <b>{k}</b>
              {s.name}
            </strong>
            <div className="capacity">
              {Array.from({ length: s.capacity }, (_, i) => (
                <i
                  key={i}
                  className={
                    i < s.occupied
                      ? 'occupied'
                      : i < s.occupied + s.held
                        ? 'held'
                        : i < count
                          ? mode === 'joint'
                            ? 'joint'
                            : 'filled'
                          : ''
                  }
                  style={{ transitionDelay: animate ? i * 70 + 120 + 'ms' : '0s' }}
                />
              ))}
            </div>
            <small className={s.stale || s.over ? 'coral' : ''}>
              {s.over
                ? 'Over capacity'
                : s.stale
                  ? 'Report overdue'
                  : left
                    ? left + ' open of ' + s.capacity
                    : 'Full · ' + count + ' of ' + s.capacity}
            </small>
          </button>
        )
      })}
    </div>
  )
}

export function MapPanel(props: Props) {
  const { b, plan, mode, open } = props
  const [list, setList] = useState(false)
  const full = plan.people === total(b)
  useLayoutEffect(() => {
    if (b.events.length === 1 && b.version > 1) setList(false)
  }, [b.version, b.events.length])
  const big = b.families.length > 3
  return (
    <section className={'map panel ' + (big ? 'many' : '')} aria-label="Allocation board">
      <div className="score">
        <div role="status">
          <h2 className={full ? 'mint' : ''}>
            <span>{plan.people}</span> of {total(b)} matched
          </h2>
          <p>{summary(b, mode, plan)}</p>
        </div>
        <div className={'rule ' + (mode === 'joint' ? 'mint' : '')}>
          <Route size={16} />
          {mode === 'joint' ? 'Joint plan' : 'Nearest first'}
        </div>
      </div>
      {list ? (
        <div className="listView">
          {b.families.map((f) => {
            const k = plan.assigned[f.id]
            return (
              <button key={f.id} onClick={() => open(f.id)}>
                <span>
                  {f.id} · {plural(f.size)}
                </span>
                {k ? (
                  <>
                    <ArrowRight size={16} />
                    {k} · {b.sites[k].name} · {b.zones[f.zone][k]} min
                  </>
                ) : (
                  <span className="coral">Waiting · {plan.reasons[f.id]}</span>
                )}
              </button>
            )
          })}
          {Object.entries(b.sites).map(([k, s]) => (
            <button key={k} onClick={() => open(k)}>
              <MapPin size={16} />
              {k} · {s.name}
              <span>{plan.remaining[k]} open in plan</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="scene" style={{ '--rows': b.families.length } as React.CSSProperties}>
          <City />
          <Network {...props} />
        </div>
      )}
      <div className="legend">
        {b.families.some((f) => plan.assigned[f.id] && ['pending', 'offered'].includes(f.status)) && (
          <span>
            <i className={'sample ' + (mode === 'joint' ? 'green' : '')} />
            Proposed
          </span>
        )}
        {Object.keys(plan.reasons).length > 0 && (
          <span>
            <CirclePause size={15} className="coral" />
            Waiting
          </span>
        )}
        {b.families.some((f) => f.status === 'held') && (
          <span>
            <Check size={16} className="mint" />
            Held
          </span>
        )}
        {b.families.some((f) => f.status === 'arrived') && <span>Arrived</span>}
        <span className="schematic">Schematic · Simulated times</span>
        {!b.families.some((f) => f.status === 'held' || f.status === 'arrived') && (
          <span className="shortLegend">Simulated min</span>
        )}
        <button onClick={() => setList(!list)}>
          {list ? <MapIcon size={16} /> : <List size={17} />}
          {list ? 'Map' : 'List'} view
        </button>
      </div>
    </section>
  )
}
