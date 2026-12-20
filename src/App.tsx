import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Activity,
  ArrowRight,
  ArrowRightLeft,
  ArrowUpRight,
  BarChart3,
  Check,
  ChevronRight,
  CircleHelp,
  CirclePause,
  Clock,
  DoorOpen,
  ExternalLink,
  Footprints,
  GitFork,
  History,
  House,
  Info,
  Layers,
  LoaderCircle,
  MoonStar,
  MapPin,
  Network,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Timer,
  UsersRound,
  X,
  Accessibility,
  CheckCheck,
} from 'lucide-react'
import {
  type Board,
  type Family,
  type Change,
  type Mode,
  race,
  remaining,
  plural,
  timeLabel,
  total,
  useBoard,
  journey,
} from './model'
import { MapPanel, type BoardView } from './Map'
import { DelhiMap } from './DelhiMap'
import stats from './benchmark.json'

const titles: Record<string, string> = {
  add: 'Add request',
  edit: 'Edit request',
  demo: 'Demo tools',
  details: 'System details',
  activity: 'Activity',
  benchmark: 'Synthetic benchmark',
  review: 'Review proposals',
  help: 'How matching works',
  claims: 'Simultaneous claims',
  checkin: 'Confirm arrival',
  cancel: 'Cancel request at shelter',
  decline: 'Decline proposal',
  resolve: 'Resolve capacity conflict',
}
const secondTab = () => '?role=caretaker' + location.hash
function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialogTitle"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="sheet">
        <div className="sheetTop">
          <h2 id="dialogTitle">{title}</h2>
          <button className="icon" onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

function Benchmark() {
  const n = (num: number) => num.toLocaleString('en-US')
  return (
    <>
      <p>
        All families fit in <strong>{n(stats.feasible)}</strong> of {n(stats.cases)} synthetic cases,
        verified independently by subset sums.
      </p>
      {(
        [
          ['Nearest first', stats.nearest],
          ['Largest first', stats.largest],
          ['Joint plan', stats.joint],
        ] as const
      ).map(([label, value]) => (
        <div key={label} className="stat">
          <div className="between">
            {label}
            <strong>{n(value)}</strong>
          </div>
          <div>
            <i style={{ width: (value * 100) / stats.feasible + '%' }} />
          </div>
        </div>
      ))}
      <p className="notice good">
        {stats.gain} more simulated cases fully matched with joint planning than with nearest first.
      </p>
      <p>
        Three ordered groups of 2–4 people, two capacities of 1–6 and either site closer for each group.
        Both sites eligible. Each bar uses feasible cases as its denominator.
      </p>
    </>
  )
}

function FamilyForm({
  f,
  b,
  submit,
  busy,
}: {
  f?: Family
  b: Board
  submit: (c: Change) => void
  busy: boolean
}) {
  const [zone, setZone] = useState(f?.zone || Object.keys(b.zones)[0])
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        submit({
          kind: f ? 'edit' : 'add',
          family: f?.id,
          entry: {
            size: Number(data.get('size')),
            zone,
            access: data.has('access'),
            consent: data.has('consent'),
          },
        })
      }}
    >
      <p>Fictional requests only · {b.families.length} of 8 families · Up to 3 shelters</p>
      <label>
        People in group (1–8)
        <input type="number" min="1" max="8" step="1" name="size" required defaultValue={f?.size || 2} />
      </label>
      <label>
        Pickup zone
        <select value={zone} onChange={(e) => setZone(e.target.value)}>
          {Object.keys(b.zones).map((z) => (
            <option key={z} value={z}>
              {z} · {b.geography?.zones[z]?.split(' · ')[0] || 'Demo zone'}
            </option>
          ))}
        </select>
      </label>
      <p>
        {Object.entries(b.zones[zone])
          .map(([k, n]) => k + ' · ' + n + ' min')
          .join('   /   ')}
      </p>
      <label className="check">
        <input type="checkbox" name="access" defaultChecked={f?.access} />
        Step-free access required
      </label>
      <label className="check">
        <input type="checkbox" name="consent" defaultChecked={f?.consent} />
        Family consents to a shelter match
      </label>
      <p>
        Without consent this group stays off routes. Changes withdraw outstanding proposals and preserve
        accepted holds.
      </p>
      <button className="primary" disabled={busy}>
        Save request
        <Check size={19} />
      </button>
    </form>
  )
}

function Claims() {
  const [result, setResult] = useState<Awaited<ReturnType<typeof race>>>()
  const [error, setError] = useState('')
  const start = async () => {
    setError('')
    setResult(undefined)
    try {
      setResult(await race())
    } catch {
      setError('Could not verify the test. Try again.')
    }
  }
  useEffect(() => {
    void start()
  }, [])
  return (
    <>
      <p>
        Two requests for three people. Three places at A. Both approvals use the same revision in an
        isolated scenario.
      </p>
      {result ? (
        <div aria-live="polite">
          {result.lines.map((l) => (
            <div className="row" key={l.id}>
              <strong>{l.id}</strong>
              <span className={l.status === 200 ? 'mint' : 'coral'}>
                {l.status ? 'HTTP ' + l.status : 'Offline'} · {l.reason}
              </span>
            </div>
          ))}
          <p className={result.confirmed ? 'notice good' : 'notice'}>
            <strong>
              {result.confirmed
                ? 'One hold confirmed. No overbooking.'
                : 'Check the result before retrying.'}
            </strong>
            <br />
            Refreshed revision {result.initial} → {result.version} · {result.free} open at A
          </p>
        </div>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : (
        <p role="status">Sending both approvals…</p>
      )}
      {(result || error) && (
        <button className="outline" onClick={start}>
          <RefreshCw />
          Test again
        </button>
      )}
    </>
  )
}

export default function App() {
  const { board: b, now, busy, act, sync, error, missing, setError } = useBoard()
  const [caretaker, setCaretaker] = useState(
    new URLSearchParams(location.search).get('role') === 'caretaker',
  )
  const [site, setSite] = useState('A')
  const [selection, setSelection] = useState({ kind: '', id: '', version: 0 })
  const [focus, setFocus] = useState('')
  const [view, setView] = useState<BoardView>('overview')
  const [selectedRoute, setSelectedRoute] = useState('')
  const [editPickup, setEditPickup] = useState('')
  const [choice, setChoice] = useState<Mode>('nearest')
  const [animation, setAnimation] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const { kind, id, version } = selection
  const opener = useRef<HTMLElement | null>(null)
  const close = () => {
    setSelection({ kind: '', id: '', version: 0 })
    setFocus('')
    requestAnimationFrame(() => {
      const target = opener.current?.isConnected
        ? opener.current
        : document.querySelector<HTMLElement>('.heading h1')
      target?.focus({ preventScroll: true })
    })
  }
  const open = (next: string, id = '') => {
    if (!kind) opener.current = document.activeElement as HTMLElement
    setSelection({ kind: next, id, version: b?.version || 0 })
    setError('')
  }
  const detail = (key: string) => open(key.startsWith('F') ? 'family' : 'shelter', key)
  const switchRole = (care: boolean) => {
    setCaretaker(care)
    history.replaceState(null, '', location.pathname + (care ? '?role=caretaker' : '') + location.hash)
    void sync('')
  }
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(''), 2300)
    return () => clearTimeout(timer)
  }, [note])
  useEffect(() => {
    if (animation === null) return
    const timer = window.setTimeout(() => setAnimation(null), 1100)
    return () => window.clearTimeout(timer)
  }, [animation])
  useEffect(() => {
    if (b?.sent) setChoice(b.sent)
    if (b && b.events.length === 1 && b.version > 1) {
      setChoice('nearest')
      setView('overview')
      setSelectedRoute('')
      setEditPickup('')
    }
  }, [b?.version, b?.sent])
  const retry = (
    <div className="error" role="alert">
      {error}
      <button
        onClick={() => {
          if (missing) {
            location.href = location.pathname
          } else void sync('')
        }}
      >
        {missing ? 'New scenario' : 'Refresh'}
      </button>
    </div>
  )
  if (!b)
    return (
      <main className="loading">
        <img src="/roof.svg" width="62" alt="RaatSaathi" />
        {error ? retry : <p role="status">Opening night dispatch…</p>}
      </main>
    )
  const mode = b.sent || choice
  const plan = b.plans[mode]
  const f = b.families.find((x) => x.id === id)
  const s = b.sites[id]
  const selected = b.sites[site] || b.sites.A
  const pending = b.families.filter((f) => f.status === 'pending')
  const offers = pending.filter((f) => plan.assigned[f.id])
  const allMatched = total(b) === plan.people
  const stale = Object.values(b.sites).some((x) => x.stale)
  const change = async (c: Change, rev = kind ? version : b.version) => {
    const result = await act(c, rev)
    if (result) {
      close()
      if (c.kind === 'reset' || c.kind === 'limited') {
        setChoice('nearest')
        setCaretaker(false)
        setSite('A')
        history.replaceState(null, '', location.pathname + location.hash)
      }
      setNote(result.events[0].message)
    }
    return result
  }
  const compare = async () => {
    if (busy) return
    const updated = await sync('/plan', {})
    if (!updated || updated.sent) return
    setChoice(mode === 'nearest' ? 'joint' : 'nearest')
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setAnimation(performance.now())
    }
  }
  const status = (family: Family) => {
    const k = plan.assigned[family.id]
    if (family.status === 'held')
      return (
        <span className="mint">
          <Clock size={15} />
          {now >= (family.expires || 0)
            ? 'Checking expiry'
            : family.site + ' · Hold ' + remaining((family.expires || 0) - now)}
        </span>
      )
    if (family.status === 'arrived')
      return (
        <span className="mint">
          <CheckCheck size={16} />
          Arrived
        </span>
      )
    if (family.status === 'offered') return <span className="amber">Sent to {k}</span>
    if (!k)
      return (
        <span className="coral">
          <CirclePause size={16} />
          {family.consent ? 'Waiting' : 'No consent'}
        </span>
      )
    return (
      <span className={mode === 'joint' ? 'mint' : 'amber'}>
        <ArrowRight size={16} />
        {k} · {view === 'delhi' ? 'Proposed' : journey(b, family, k)}
      </span>
    )
  }
  const age = (s: Board['sites'][string]) =>
    Math.max(0, Math.floor((now - s.reported) / 60)) + ' min ago'
  const roleControls = (f: Family) => (
    <div className="controls">
      {f.status === 'offered' && (
        <>
          <button className="outline" onClick={() => open('decline', f.id)}>
            Decline
          </button>
          <button
            className="primary"
            disabled={busy || b.paused}
            onClick={() => change({ kind: 'accept', family: f.id, site: f.site })}
          >
            Accept
          </button>
        </>
      )}
      {f.status === 'held' && (
        <button
          className="outline"
          disabled={now >= (f.expires || 0)}
          onClick={() => open('checkin', f.id)}
        >
          Confirm arrival
        </button>
      )}
    </div>
  )
  const atSite = b.families.filter((f) => f.site === site)
  const siteActions = (
    <div className="controls">
      <button className="outline" disabled={busy} onClick={() => change({ kind: 'refresh', site })}>
        <RefreshCw />
        Refresh report
      </button>
      <button className="outline" disabled={busy} onClick={() => change({ kind: 'walk', site })}>
        <Footprints />
        Walk-in +1
      </button>
    </div>
  )
  const queue = (
    <aside id="dispatch-queue" className="queue panel" tabIndex={-1}>
      <div className="queueTitle">
        <h2>
          Family queue <span>{b.families.length}</span>
        </h2>
        {b.families.length < 8 ? (
          <button className="add" onClick={() => open('add')}>
            <Plus size={17} />
            Add request
          </button>
        ) : (
          <small>8 family limit</small>
        )}
      </div>
      <div className="rows">
        {b.families.map((f, i) => (
          <button
            key={f.id}
            className={
              'family ' +
              (focus === f.id ||
              focus === plan.assigned[f.id] ||
              (view === 'delhi' && selectedRoute === f.id)
                ? 'highlight'
                : '')
            }
            onMouseEnter={() => setFocus(f.id)}
            onMouseLeave={() => setFocus('')}
            onFocus={() => setFocus(f.id)}
            onBlur={() => setFocus('')}
            onClick={() => {
              if (view === 'delhi') setSelectedRoute(f.id)
              detail(f.id)
            }}
          >
            <span className={'token tone' + (i % 3)}>
              <UsersRound size={21} />
            </span>
            <span className="who">
              <strong>
                {f.id} <span>·</span> {plural(f.size)}
              </strong>
              <small>
                {f.zone}
                {f.access && <Accessibility size={14} />}
              </small>
            </span>
            <span className="status">
              {status(f)}
              {f.status === 'held' && <small>Code {f.code}</small>}
            </span>
            <ChevronRight className="chev" size={17} />
          </button>
        ))}
      </div>
      <div className="actions">
        {b.paused ? (
          <p className="coral">A caretaker must resolve the capacity conflict.</p>
        ) : b.sent ? (
          <>
            <p>
              <Send size={17} />
              Awaiting caretaker approval
            </p>
            <a className="primary" href={secondTab()} target="_blank" rel="noreferrer">
              Open caretaker view
              <ExternalLink />
            </a>
          </>
        ) : pending.length === 0 ? (
          <p className="mint">
            <Check />
            All requests approved
          </p>
        ) : (
          <>
            {mode === 'nearest' ? (
              <button className="primary" disabled={busy} onClick={compare}>
                <GitFork className="fork" />
                {busy ? 'Planning…' : 'Plan together'}
                <ArrowRight />
              </button>
            ) : (
              <button className="primary" disabled={busy} onClick={() => open('review')}>
                <Layers />
                {allMatched ? 'Review & send' : 'Review shortfall'}
                <ArrowRight />
              </button>
            )}
            <button
              className="secondary"
              disabled={busy}
              onClick={mode === 'joint' ? compare : () => open('review')}
            >
              {mode === 'joint' ? (
                <>
                  <ArrowRightLeft />
                  Compare nearest first
                </>
              ) : (
                <>
                  {offers.length ? 'Review current plan' : 'Review shortfall'}
                  <ChevronRight size={17} />
                </>
              )}
            </button>
          </>
        )}
        {stale && (
          <button
            className="add"
            onClick={() => {
              setSite(Object.keys(b.sites).find((k) => b.sites[k].stale)!)
              switchRole(true)
            }}
          >
            Open caretaker to refresh report
          </button>
        )}
      </div>
    </aside>
  )
  const carePanel = (
    <aside id="dispatch-queue" className="queue panel care" tabIndex={-1}>
      <h2>Caretaker desk</h2>
      <div className="tabs">
        {Object.entries(b.sites).map(([k, s]) => (
          <button key={k} aria-pressed={k === site} onClick={() => setSite(k)}>
            {k} · {s.name}
          </button>
        ))}
      </div>
      <p>
        {selected.free} open · {selected.held} held · {selected.occupied} occupied
      </p>
      <small className={selected.stale ? 'coral' : ''}>
        Report {age(selected)} {selected.stale && '· Overdue'}
      </small>
      {siteActions}
      {selected.over > 0 && (
        <button className="outline coral" onClick={() => open('resolve', site)}>
          Resolve walk-in conflict
        </button>
      )}
      <div className="careRows">
        {!atSite.length ? (
          <p>No proposals sent to {site} yet.</p>
        ) : (
          atSite.map((f) => (
            <div key={f.id}>
              <div className="between">
                <strong>
                  {f.id} · {plural(f.size)}
                </strong>
                {status(f)}
              </div>
              {f.status === 'held' && <small>Demo arrival code · {f.code}</small>}
              {f.consent && (
                <button
                  className="add"
                  onClick={() => {
                    setView('delhi')
                    setSelectedRoute(f.id)
                    setEditPickup('')
                  }}
                >
                  <MapPin />
                  View route
                </button>
              )}
              {roleControls(f)}
            </div>
          ))
        )}
      </div>
    </aside>
  )
  const changed =
    b.version !== version &&
    ['review', 'add', 'edit', 'decline', 'checkin', 'cancel', 'resolve'].includes(kind)
  const title =
    kind === 'family'
      ? id + ' · ' + (f ? plural(f.size) : 'Request')
      : kind === 'shelter'
        ? id + ' · ' + s?.name
        : titles[kind]
  const activeCount = b.families.filter((f) => f.status === 'held').length
  return (
    <>
      <header>
        <div className="wrap top">
          <div className="brand">
            <img alt="" src="/roof.svg" />
            RaatSaathi
          </div>
          <span className="simulation">
            {view === 'delhi' ? 'Simulation · Delhi directory' : 'Simulation · Fictional shelters'}
          </span>
          <button className="runtime" onClick={() => open('details')}>
            <i />
            {b.runtime}
            <Info size={14} />
          </button>
          <span className="roleLabel">Demo role</span>
          <div className="tabs roles" aria-label="Demo role">
            <button aria-pressed={!caretaker} onClick={() => switchRole(false)}>
              <Network />
              Coordinator
            </button>
            <button aria-pressed={caretaker} onClick={() => switchRole(true)}>
              <House />
              Caretaker
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="heading">
          <h1 tabIndex={-1}>Night dispatch</h1>
          <span className="weather">
            <MoonStar size={17} />
            Delhi · Cold wave
          </span>
          <button className="activity" onClick={() => open('activity')} aria-label="Activity">
            <History /> <span>Activity</span>
          </button>
          <button className="outline tools" onClick={() => open('demo')}>
            <SlidersHorizontal />
            Demo tools
          </button>
        </div>
        {error && !kind && retry}
        {b.paused && (
          <div role="alert" className="error">
            Over capacity. Keep existing groups in place and review with the caretaker.
          </div>
        )}
        <div className="layout">
          <MapPanel
            b={b}
            plan={plan}
            mode={mode}
            focus={focus}
            setFocus={setFocus}
            open={detail}
            animate={animation !== null}
            view={view}
            setView={(next) => {
              setView(next)
              if (next === 'delhi' && !selectedRoute) setSelectedRoute(b.families[0]?.id || '')
            }}
            delhi={
              view === 'delhi' &&
              b.geography && (
                <DelhiMap
                  b={b}
                  plan={plan}
                  now={now}
                  busy={busy}
                  caretaker={caretaker}
                  selected={selectedRoute}
                  focused={focus}
                  onSelect={setSelectedRoute}
                  onFocus={setFocus}
                  change={change}
                  editFamily={editPickup}
                  edit={setEditPickup}
                />
              )
            }
          />
          {caretaker ? carePanel : queue}
        </div>
        <footer>
          <button onClick={() => open('help')}>
            <CircleHelp />
            How matching works
          </button>
          <button onClick={() => open('benchmark')}>
            <BarChart3 />
            Synthetic benchmark
          </button>
          <button onClick={() => open('details')}>
            <Activity />
            System details
          </button>
          <a target="_blank" rel="noreferrer" href={secondTab()}>
            Caretaker in new tab
            <ArrowUpRight />
          </a>
        </footer>
        {note && !kind && (
          <div className="toast" role="status">
            <Check size={18} />
            {note}
          </div>
        )}
      </main>
      {kind && (
        <Sheet key={kind} title={title} close={close}>
          {error && retry}
          {changed ? (
            <>
              <p className="coral">
                The scenario changed. Review the refreshed board before continuing.
              </p>
              <button className="outline" onClick={close}>
                Back to board
              </button>
            </>
          ) : (
            <>
              {kind === 'demo' && (
                <>
                  <p>
                    Tools affect this shared demo only. Reset and fixtures replace all requests and
                    holds.
                  </p>
                  <fieldset disabled={busy} className="menu">
                    <button onClick={() => change({ kind: 'reset' })}>
                      <RotateCcw />
                      Reset scenario
                    </button>
                    <button onClick={() => change({ kind: 'walk', site: 'A' })}>
                      <Footprints />
                      Record one walk-in at A
                    </button>
                    <button onClick={() => change({ kind: 'stale', site: 'A' })}>
                      <Clock />
                      Simulate stale report at A
                    </button>
                    <button onClick={() => change({ kind: 'advance' })}>
                      <Timer />
                      Advance demo clock · 10 min 1 sec
                    </button>
                    <button onClick={() => open('claims')}>
                      <ArrowRightLeft />
                      Test simultaneous claims
                    </button>
                    <button onClick={() => change({ kind: 'limited' })}>
                      <Accessibility />
                      Load step-free fixture
                    </button>
                    <a href={secondTab()} target="_blank" rel="noreferrer">
                      <ExternalLink />
                      Open caretaker in new tab
                    </a>
                  </fieldset>
                </>
              )}
              {kind === 'claims' && <Claims />}
              {kind === 'benchmark' && <Benchmark />}
              {kind === 'help' && (
                <>
                  <p>
                    <strong>Nearest first</strong> takes each request in order and chooses its closest
                    eligible shelter with enough room.
                  </p>
                  <p>
                    <strong>Plan together</strong> tries every feasible combination. It maximizes people,
                    then families, then minimizes total minutes. Stable IDs break ties.
                  </p>
                  <p>
                    Each family stays together. Consent, accessibility and fresh reports matter.
                    Caretakers approve 10-minute holds before arrival. Human review is required for every
                    shortfall.
                  </p>
                  <p>
                    Previewing routes leaves actual capacity untouched. Demo roles share one scenario
                    through its private link.
                  </p>
                </>
              )}
              {kind === 'activity' && (
                <>
                  <p>Most recent 24 events · Demo time in IST</p>
                  {b.events.map((e, i) => (
                    <div className="event" key={i}>
                      <small>
                        {timeLabel(e.at)} · {e.actor}
                      </small>
                      <div>{e.message}</div>
                    </div>
                  ))}
                </>
              )}
              {kind === 'details' && (
                <>
                  <div className="row">
                    Runtime<strong>{b.runtime}</strong>
                  </div>
                  <div className="row">
                    State version<strong>{b.version}</strong>
                  </div>
                  <div className="row">
                    Applied rule
                    <strong>{mode === 'joint' ? 'Joint allocation' : 'Nearest first'}</strong>
                  </div>
                  <div className="row">
                    Journey total<strong>{plan.minutes} min</strong>
                  </div>
                  <div className="row">
                    Demo clock<strong>{timeLabel(now)} IST</strong>
                  </div>
                  <div className="row">
                    Active holds<strong>{activeCount}</strong>
                  </div>
                  <p>Latest server request ID</p>
                  <code>{b.requestId}</code>
                  <button className="outline" disabled={busy} onClick={() => sync('')}>
                    <RefreshCw />
                    Refresh state
                  </button>
                </>
              )}
              {kind === 'review' && (
                <>
                  <p>
                    {mode === 'joint' ? 'Joint plan' : 'Nearest first'} · {plan.people} of {total(b)}{' '}
                    matched · {plan.minutes} total min
                  </p>
                  {b.families.map((x) => (
                    <div className="row" key={x.id}>
                      <strong>
                        {x.id} · {plural(x.size)}
                      </strong>
                      {x.status === 'pending' ? (
                        plan.assigned[x.id] ? (
                          <span>
                            {b.sites[plan.assigned[x.id]].name} · {journey(b, x, plan.assigned[x.id])}
                          </span>
                        ) : (
                          <span className="coral">{plan.reasons[x.id]}</span>
                        )
                      ) : (
                        status(x)
                      )}
                    </div>
                  ))}
                  {!allMatched && (
                    <p className="notice">
                      Keep waiting families on the queue for human review. Review consent and simulated
                      alternatives here.
                    </p>
                  )}
                  {offers.length > 0 && (
                    <>
                      <p>
                        Send {offers.length} new {offers.length === 1 ? 'proposal' : 'proposals'} for
                        caretaker approval inside the demo. Places are held only after acceptance.
                        Simulation only · No message sent.
                      </p>
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() => change({ kind: 'send', mode })}
                      >
                        Send proposals
                        <Send />
                      </button>
                    </>
                  )}
                  <button className="secondary" onClick={close}>
                    Back to queue
                  </button>
                </>
              )}
              {(kind === 'add' || kind === 'edit') && (
                <FamilyForm b={b} f={f} busy={busy} submit={change} />
              )}
              {kind === 'family' && !f && <p>This request was removed when the demo reset.</p>}
              {kind === 'family' && f && (
                <>
                  <div className="row">
                    {f.zone}
                    {status(f)}
                  </div>
                  <p>
                    {f.access ? 'Step-free access required' : 'Standard access'} ·{' '}
                    {f.consent ? 'Consent given' : 'Consent pending'}
                  </p>
                  {Object.keys(b.sites).map((k) => (
                    <div key={k} className="row">
                      {k} · {b.sites[k].name}
                      <span>
                        {journey(b, f, k)} {f.declined.includes(k) && ' · Declined'}
                      </span>
                    </div>
                  ))}
                  {plan.reasons[id] && (
                    <p className="notice">{plan.reasons[id]}. Coordinator review needed.</p>
                  )}
                  {f.site && (
                    <p>
                      Assigned to {f.site} · {b.sites[f.site].name}
                    </p>
                  )}
                  {f.code && (
                    <p className="notice good">
                      Arrival code · {f.code} · Expires in {remaining(f.expires! - now)}
                    </p>
                  )}
                  {f.consent && (
                    <button
                      className="outline"
                      onClick={() => {
                        close()
                        setSelectedRoute(f.id)
                        setEditPickup('')
                        setView('delhi')
                      }}
                    >
                      <MapPin />
                      View route
                    </button>
                  )}
                  {!caretaker && f.status === 'pending' && (
                    <button
                      className="outline"
                      onClick={() => {
                        close()
                        setSelectedRoute(f.id)
                        setEditPickup(f.id)
                        setView('delhi')
                      }}
                    >
                      <MapPin />
                      Move simulated pickup
                    </button>
                  )}
                  {!caretaker && f.status === 'pending' && (
                    <button className="outline" onClick={() => open('edit', id)}>
                      <Pencil />
                      Edit request
                    </button>
                  )}
                  {!caretaker && ['offered', 'held'].includes(f.status) && (
                    <button className="outline coral" onClick={() => open('cancel', id)}>
                      Cancel {f.status === 'held' ? 'hold' : 'proposal'}
                    </button>
                  )}
                  {caretaker && roleControls(f)}
                </>
              )}
              {kind === 'shelter' && s && (
                <>
                  <p className={s.stale ? 'coral' : ''}>
                    Reported {age(s)} · {s.stale ? 'Overdue · ' : ''}
                    {s.access ? 'Step-free access' : 'Stairs at entry'}
                  </p>
                  <div className="row">
                    Available now
                    <strong>
                      {s.free} of {s.capacity}
                    </strong>
                  </div>
                  <div className="row">
                    Open in this plan<strong>{plan.remaining[id]}</strong>
                  </div>
                  <div className="row">
                    Occupied · Held
                    <strong>
                      {s.occupied} · {s.held}
                    </strong>
                  </div>
                  <p>Current requests</p>
                  {b.families
                    .filter((x) => plan.assigned[x.id] === id)
                    .map((x) => (
                      <div className="row" key={x.id}>
                        {x.id} · {plural(x.size)}
                        {x.status === 'pending' ? 'Proposed' : status(x)}
                      </div>
                    ))}
                  {!Object.values(plan.assigned).includes(id) && <small>No current requests</small>}
                  <button
                    className="outline"
                    onClick={() => {
                      setSite(id)
                      switchRole(true)
                      close()
                    }}
                  >
                    <DoorOpen />
                    Open caretaker desk
                  </button>
                </>
              )}
              {kind === 'checkin' && f && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    const code = String(new FormData(e.currentTarget).get('code'))
                    void change({ kind: 'arrive', site: f.site, family: f.id, code })
                  }}
                >
                  <p>
                    {f.id} · {plural(f.size)} at {f.site} · Hold {remaining(f.expires! - now)}
                  </p>
                  <label>
                    Six-digit arrival code
                    <input
                      required
                      inputMode="numeric"
                      name="code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      autoComplete="off"
                    />
                  </label>
                  <button className="primary" disabled={busy}>
                    Check in family
                    <Check />
                  </button>
                </form>
              )}
              {(kind === 'cancel' || kind === 'decline') && f && (
                <>
                  <p>
                    {f.id} at {f.site} will return to the queue. Other pending proposals are withdrawn.{' '}
                    {kind === 'decline' && 'This family will be excluded from this site.'}
                  </p>
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => change({ kind, family: f.id, site: f.site })}
                  >
                    Confirm {kind === 'cancel' ? 'cancellation' : 'decline'}
                  </button>
                </>
              )}
              {kind === 'resolve' && (
                <>
                  <p>
                    Record only after confirming that a walk-in has left {id}. Existing holds and
                    arrivals stay assigned.
                  </p>
                  <button className="primary" onClick={() => change({ kind, site: id })}>
                    Confirm walk-in departure
                  </button>
                </>
              )}
            </>
          )}
          {busy && <LoaderCircle className="spin" aria-label="Updating" />}
        </Sheet>
      )}
    </>
  )
}
