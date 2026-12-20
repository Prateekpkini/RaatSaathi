import { arrivalWindow } from './fog'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowUpRight,
  CarFront,
  CloudFog,
  Crosshair,
  Expand,
  LocateFixed,
  MapPin,
  Minimize2,
  Play,
  RefreshCw,
  Route,
  Search,
  Scan,
  X,
} from 'lucide-react'
import { LeafletBoard } from './LeafletBoard'
import {
  directions,
  estimatedMinutes,
  km,
  readDelhi,
  type DrivingRoute,
  type Reference,
  type Shelter,
} from './delhiModel'
import { timeLabel, type Board, type Change, type Plan, type Point } from './model'
import './delhi.css'

type Props = {
  b: Board
  plan: Plan
  now: number
  busy: boolean
  caretaker: boolean
  selected: string
  focused: string
  onSelect: (id: string) => void
  onFocus: (id: string) => void
  change: (change: Change) => Promise<unknown>
  editFamily: string
  edit: (family: string) => void
}
type RouteLoad = { route?: DrivingRoute; error?: string }
type RouteRequest = { id: string; code: string; key: string; preview: boolean; committed: boolean }

function Drawer({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const reference = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = reference.current!
    const previous = document.activeElement as HTMLElement
    element.showModal()
    return () => {
      element.close()
      if (previous?.isConnected) previous.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={reference}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.currentTarget === e.target) close()
      }}
    >
      <div className="sheet map-drawer">
        <div className="sheetTop">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close map details" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

function OfficialContacts({ code }: { code: string }) {
  const [shown, setShown] = useState(false)
  const [contact, setContact] = useState<Reference>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!shown || contact) return
    const controller = new AbortController()
    readDelhi<Reference>('/delhi/directory/' + code + '/reference', controller.signal)
      .then(setContact)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [code, shown, attempt, contact])
  return (
    <details className="official" onToggle={(event) => setShown(event.currentTarget.open)}>
      <summary>Official contacts · reference only</summary>
      {contact ? (
        <dl>
          <dt>Managing agency</dt>
          <dd>{contact.agency}</dd>
          <dd>{contact.phone}</dd>
          <dd>{contact.email}</dd>
          <dt>DUSIB control room</dt>
          <dd>{contact.controlRoom}</dd>
        </dl>
      ) : failed ? (
        <button
          onClick={() => {
            setFailed(false)
            setAttempt((n) => n + 1)
          }}
        >
          Retry reference details
        </button>
      ) : shown ? (
        <p>Loading official reference…</p>
      ) : null}
    </details>
  )
}

export function DelhiMap({
  b,
  plan,
  now,
  busy,
  caretaker,
  selected,
  focused,
  onSelect,
  onFocus,
  change,
  editFamily,
  edit,
}: Props) {
  const [shelters, setShelters] = useState<Shelter[]>([])
  const [dirError, setDirError] = useState('')
  const [dirAttempt, setDirAttempt] = useState(0)
  const [routeAttempt, setRouteAttempt] = useState(0)
  const [states, setStates] = useState<Record<string, RouteLoad>>({})
  const cache = useRef(new Map<string, DrivingRoute>())
  const [directory, setDirectory] = useState<{ ids?: string[]; code?: string } | null>(null)
  const [search, setSearch] = useState('')
  const [details, setDetails] = useState<'directions' | 'alternatives' | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [fit, setFit] = useState<{ kind: 'all' | 'family'; count: number } | null>(null)
  const [preview, setPreview] = useState('')
  const [fog, setFog] = useState(false)
  const [replay, setReplay] = useState(0)
  const [draft, setDraft] = useState<Point | null>(null)
  const [placementError, setPlacementError] = useState('')
  const family = b.families.find((f) => f.id === selected)
  const availableSlots = Object.entries(b.geography.destinations)
  const editing =
    !!editFamily && !caretaker && b.families.some((f) => f.id === editFamily && f.status === 'pending')
  const option = (code: string) => shelters.find((s) => s.nsCode === code)
  const selectedSite = family ? b.geography.destinations[plan.assigned[family.id]] : ''
  const eligibleAlternative = availableSlots.find(([slot, code]) => {
    return (
      code !== selectedSite &&
      b.sites[slot].free >= (family?.size || Infinity) &&
      (plan.remaining[slot] ?? 0) >= (family?.size || Infinity) &&
      !b.sites[slot].stale &&
      !family?.access &&
      !family?.declined.includes(slot) &&
      !b.paused
    )
  })
  useEffect(() => {
    const controller = new AbortController()
    readDelhi<Shelter[]>('/delhi/directory', controller.signal)
      .then((rows) => {
        setShelters(rows)
        setDirError('')
      })
      .catch(() => {
        if (!controller.signal.aborted) setDirError('Directory unavailable · Retry')
      })
    return () => controller.abort()
  }, [dirAttempt])
  useEffect(() => {
    setPreview('')
    setFog(false)
    setReplay(0)
  }, [selected, selectedSite, b.id])
  useEffect(() => {
    if (!expanded) return
    const leave = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) setExpanded(false)
    }
    window.addEventListener('keydown', leave)
    return () => window.removeEventListener('keydown', leave)
  }, [expanded])
  useEffect(() => {
    setDraft(editFamily ? b.geography.pickups[editFamily]?.point || null : null)
    setPlacementError('')
    // The draft stays put through state polling.
  }, [editFamily])

  const requestFor = (id: string, code: string, previewOnly: boolean): RouteRequest => {
    const location = b.geography.pickups[id].point.join(',')
    const sitePoint = option(code)?.point.join(',') || code
    return {
      id,
      code,
      key: [b.id, id, location, code, sitePoint].join('/'),
      preview: previewOnly,
      committed: b.families.some((f) => f.id === id && ['held', 'arrived'].includes(f.status)),
    }
  }
  const requests = shelters.length
    ? b.families.flatMap((f) => {
        const code = b.geography.destinations[plan.assigned[f.id]]
        return f.consent && code ? [requestFor(f.id, code, false)] : []
      })
    : []
  if (
    shelters.length &&
    family?.consent &&
    preview &&
    !requests.some((r) => r.id === family.id && r.code === preview)
  )
    requests.push(requestFor(family.id, preview, true))
  const requestKey = requests.map((r) => r.key).join('|')
  useEffect(() => {
    const controller = new AbortController()
    const batch = requests.slice()
    setStates((previous) =>
      Object.fromEntries(
        batch.map((r) => [
          r.key,
          cache.current.has(r.key)
            ? { route: cache.current.get(r.key) }
            : previous[r.key]?.route
              ? previous[r.key]
              : {},
        ]),
      ),
    )
    for (const item of batch) {
      if (cache.current.has(item.key)) continue
      const path = '/sessions/' + encodeURIComponent(b.id) + '/routes/' + item.id + '/' + item.code
      readDelhi<DrivingRoute>(path, controller.signal)
        .then((route) => {
          if (controller.signal.aborted) return
          // Refuse stale, mismatched endpoints even if an input mutation raced the fetch.
          const responseKey = [
            b.id,
            route.family,
            route.origin.join(','),
            route.shelter,
            route.destination.join(','),
          ].join('/')
          if (responseKey !== item.key) {
            setStates((old) => ({
              ...old,
              [item.key]: { error: 'Pickup or destination changed · Retry' },
            }))
            return
          }
          cache.current.set(item.key, route)
          if (cache.current.size > 48) cache.current.delete(cache.current.keys().next().value!)
          setStates((old) => ({ ...old, [item.key]: { route } }))
        })
        .catch((err) => {
          if (!controller.signal.aborted)
            setStates((old) => ({ ...old, [item.key]: { error: err.message } }))
        })
    }
    return () => controller.abort()
    // Requests depend on exact endpoints and explicit retries, never on the clock poll.
  }, [requestKey, routeAttempt])

  const primary = requests.find((req) => req.id === selected && !req.preview)
  const selection = preview
    ? requests.find((req) => req.id === selected && req.code === preview)
    : primary
  const load = selection ? states[selection.key] : undefined
  const chosen = load?.route
  const active = primary ? states[primary.key]?.route : undefined
  const familyWindow = arrivalWindow(
    family?.expires == null ? NaN : family.expires * 1000,
    now * 1000,
    active?.seconds ?? NaN,
    fog ? 8 : 0,
  )
  const actions = (kind: 'all' | 'family') => setFit({ kind, count: (fit?.count || 0) + 1 })
  const selectShelters = (ids: string[]) => {
    setSearch('')
    setDirectory(ids.length === 1 ? { ids, code: ids[0] } : { ids })
  }
  const record = directory?.code ? option(directory.code) : undefined
  const matches = shelters.filter(
    (s) =>
      (!directory?.ids || directory.ids.includes(s.nsCode)) &&
      [s.nsCode, s.displayName, s.district, s.officialName].some((value) =>
        value.toLowerCase().includes(search.trim().toLowerCase()),
      ),
  )
  const slot = record ? availableSlots.find(([, code]) => code === record.nsCode)?.[0] : undefined
  const readyToPreview = family && !selectedSite && !preview
  const putPoint = (point: Point) => {
    if (point[0] < 76.84 || point[0] > 77.36 || point[1] < 28.39 || point[1] > 28.9) {
      setPlacementError('Choose a pickup inside the Delhi demo area.')
      return
    }
    setPlacementError('')
    setDraft(point.map((n) => Math.round(n * 1e6) / 1e6) as Point)
  }
  return (
    <div className={'delhi' + (expanded ? ' delhi-expanded' : '')} aria-label="Delhi dispatch map">
      <div className="delhi-toolbar">
        <button
          onClick={() => {
            setDirectory({})
            setSearch('')
          }}
        >
          <Search />
          Shelters <span className="delhi-count">{shelters.length || '—'}</span>
        </button>
        <button onClick={() => actions('all')}>
          <Scan />
          Fit all
        </button>
        <button disabled={!selected} onClick={() => actions('family')}>
          <LocateFixed />
          Selected family
        </button>
        <button className="expand-map" aria-pressed={expanded} onClick={() => setExpanded((x) => !x)}>
          {expanded ? <Minimize2 /> : <Expand />}
          {expanded ? 'Restore' : 'Expand'}
        </button>
      </div>
      <LeafletBoard
        pickups={b.families.map((f) => ({ id: f.id, ...b.geography.pickups[f.id] }))}
        shelters={shelters}
        destinations={b.geography.destinations}
        routes={requests.flatMap((r) => {
          const route = states[r.key]?.route
          return route ? [{ ...r, route }] : []
        })}
        focused={focused.startsWith('F') ? focused : selected}
        onHover={onFocus}
        onFamily={onSelect}
        onShelters={selectShelters}
        editing={editing}
        onPoint={putPoint}
        draft={editing ? draft : null}
        fit={fit}
        replay={replay}
        expanded={expanded}
      />
      <div className="delhi-key" aria-label="Map legend">
        <span>
          <i className="key-pickup" /> Demo pickup
        </span>
        <span>
          <i className="key-route" /> Driving route
        </span>
        <span>
          <i className="key-site" /> Demo destination
        </span>
        <small>Real shelter locations · Simulated requests and availability</small>
      </div>
      {dirError && (
        <div className="delhi-status coral" role="alert">
          {dirError}
          <button onClick={() => setDirAttempt((v) => v + 1)}>Retry directory</button>
        </div>
      )}
      {editing && (
        <div className="pickup-editor">
          <p>
            <strong>{editFamily} · Move demo pickup</strong> · Drag the pin or click a public street. Use
            only a synthetic pickup.
          </p>
          {draft && (
            <div className="pickup-fields">
              <label>
                Latitude
                <input
                  type="number"
                  step="0.000001"
                  value={draft[1]}
                  onChange={(e) => putPoint([draft[0], Number(e.target.value)])}
                />
              </label>
              <label>
                Longitude
                <input
                  type="number"
                  step="0.000001"
                  value={draft[0]}
                  onChange={(e) => putPoint([Number(e.target.value), draft[1]])}
                />
              </label>
              <button className="outline" onClick={() => edit('')}>
                Cancel
              </button>
              <button
                className="primary"
                disabled={busy || !!placementError}
                onClick={async () => {
                  if (await change({ kind: 'pickup', family: editFamily, point: draft })) edit('')
                }}
              >
                Confirm pickup
              </button>
            </div>
          )}
          {placementError && (
            <p role="alert" className="coral">
              {placementError}
            </p>
          )}
        </div>
      )}
      <div className="delhi-route">
        <label className="route-select">
          <span>Family route</span>
          <select value={selected} onChange={(e) => onSelect(e.target.value)}>
            <option value="">Choose family</option>
            {b.families.map((f) => (
              <option key={f.id} value={f.id}>
                {f.id} · {f.size} people
              </option>
            ))}
          </select>
        </label>
        <div className="route-summary">
          {family ? (
            <>
              <strong>{b.geography.pickups[family.id].label}</strong>
              {selection && (
                <p>
                  <MapPin />
                  {option(selection.code)?.displayName || 'NS ' + selection.code}
                  {selection.preview ? ' · Preview only · No placement' : ''}
                </p>
              )}
              {chosen ? (
                <>
                  <p className="route-estimate">
                    <CarFront /> {km(chosen.meters)} · {estimatedMinutes(chosen.seconds)} ·{' '}
                    {timeLabel(now + chosen.seconds).slice(0, 5)} IST
                  </p>
                  <small>
                    Rescue van · estimated drive · {chosen.saved ? 'Saved route' : 'Live calculation'}
                  </small>
                  {chosen.snaps.some((s) => s.meters >= 75) && (
                    <small className="coral">
                      Road snap is away from the directory pin. Entrance unverified.
                    </small>
                  )}
                </>
              ) : selection ? (
                load?.error ? (
                  <p className="coral" role="status">
                    Route unavailable ·{' '}
                    <button onClick={() => setRouteAttempt((n) => n + 1)}>Retry</button>
                    <small>{load.error}</small>
                  </p>
                ) : (
                  <p role="status">Calculating driving route…</p>
                )
              ) : family.consent ? (
                <p>Waiting for placement. Preview an active shelter.</p>
              ) : (
                <p>Route preview unavailable without consent.</p>
              )}
            </>
          ) : (
            <p>Select a family to see its route and estimate.</p>
          )}
        </div>
        {readyToPreview && family.consent && (
          <div className="route-actions">
            {availableSlots.map(([slot, code]) => (
              <button className="outline" key={slot} onClick={() => setPreview(code)}>
                Preview {slot}
              </button>
            ))}
          </div>
        )}
        <div className="route-actions">
          {chosen && (
            <button className="outline" onClick={() => setDetails('directions')}>
              <Route />
              Directions
            </button>
          )}
          {active && !preview && (
            <button
              className="outline"
              onClick={() => {
                actions('family')
                setReplay((n) => n + 1)
              }}
            >
              <Play />
              Replay van
            </button>
          )}
          {replay > 0 && !preview && <small>Simulation</small>}
          {preview && (
            <button className="outline" onClick={() => setPreview('')}>
              Return to family plan
            </button>
          )}
          {!caretaker && family?.status === 'pending' && !editing && (
            <button className="outline" onClick={() => edit(family.id)}>
              <Crosshair />
              Move pickup
            </button>
          )}
        </div>
      </div>
      {family?.status === 'held' && (
        <div className="fog-panel">
          <div>
            <strong>
              <CloudFog /> Beat the fog
            </strong>
            <p>Will they arrive in time?</p>
          </div>
          {'etaMs' in familyWindow ? (
            <div
              className={
                'fog-reading ' +
                (familyWindow.status === 'within-window'
                  ? 'mint'
                  : familyWindow.status === 'at-risk'
                    ? 'coral'
                    : 'amber')
              }
            >
              <strong>
                {familyWindow.slackSeconds === 0
                  ? 'At expiry'
                  : Math.abs(familyWindow.slackSeconds / 60).toFixed(1) +
                    ' min ' +
                    (familyWindow.slackSeconds > 0 ? 'to spare' : 'late')}
              </strong>
              <small>
                ETA {timeLabel(familyWindow.etaMs / 1000)} IST ·{' '}
                {Math.max(0, (family.expires! - now) / 60).toFixed(1)} min left
              </small>
            </div>
          ) : (
            <p>
              {familyWindow.status === 'expired'
                ? 'This hold has expired.'
                : 'Driving estimate unavailable.'}
            </p>
          )}
          <button className="outline" aria-pressed={fog} onClick={() => setFog((x) => !x)}>
            Fog delay +8 min
          </button>
          {familyWindow.status === 'at-risk' && (
            <div className="fog-review">
              <button
                className="outline"
                onClick={() => {
                  if (eligibleAlternative) setPreview(eligibleAlternative[1])
                  else setDetails('alternatives')
                }}
              >
                Review alternatives
              </button>
              <small>
                {eligibleAlternative
                  ? 'Simulated capacity only · Human review required'
                  : 'No eligible alternative currently available'}
              </small>
            </div>
          )}
        </div>
      )}
      <div className="delhi-method">
        <small>
          {b.roadTimes ? 'Allocation uses road estimates' : 'Allocation uses fixture times'} ·{' '}
          <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">
            Fix the map <ArrowUpRight size={12} />
          </a>
        </small>
        {!caretaker && (
          <button
            onClick={() => change({ kind: b.roadTimes ? 'fixture-times' : 'road-times' })}
            disabled={busy || !!b.sent}
          >
            <RefreshCw />
            {b.roadTimes ? 'Use fixture times' : 'Recalculate with road times'}
          </button>
        )}
      </div>
      {directory && (
        <Drawer
          title={record ? 'NS ' + record.nsCode : 'Delhi shelter directory'}
          close={() => setDirectory(null)}
        >
          {record ? (
            <>
              <button className="outline" onClick={() => setDirectory({ ids: directory.ids })}>
                Back to shelter list
              </button>
              <h3>{record.officialName}</h3>
              <p>
                {record.district} · {record.siteType}
              </p>
              <p>
                Published capacity {record.publishedCapacity} · Directory reference only. Step-free
                accessibility unknown. Approximate pin.
              </p>
              <p>
                {slot ? (
                  <>
                    Demo slot {slot} · {b.sites[slot].free} simulated open places.
                  </>
                ) : (
                  <>Reference pin · No simulated allocation at this site.</>
                )}
              </p>
              <OfficialContacts key={record.nsCode} code={record.nsCode} />
              <p>Delhi Urban Shelter Improvement Board · Snapshot checked {record.sourceCheckedOn}</p>
              <a className="outline" href={record.sourceUrl} target="_blank" rel="noreferrer">
                Official record <ArrowUpRight />
              </a>
              {!caretaker && !slot && (
                <div className="route-actions">
                  {availableSlots.map(([slot]) => (
                    <button
                      className="outline"
                      disabled={busy}
                      key={slot}
                      onClick={async () => {
                        if (await change({ kind: 'destination', site: slot, shelter: record.nsCode }))
                          setDirectory(null)
                      }}
                    >
                      Use as demo slot {slot}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <p>{shelters.length} DUSIB family shelter records. Pins may share a site.</p>
              <label>
                Search directory
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Shelter name, district or NS code"
                />
              </label>
              {matches.map((s) => (
                <button
                  key={s.nsCode}
                  className="directory-row"
                  onClick={() => setDirectory({ ...directory, code: s.nsCode })}
                >
                  <span>NS {s.nsCode}</span>
                  <strong>{s.displayName}</strong>
                  <small>{s.district}</small>
                </button>
              ))}
              {!matches.length && <p>No matching shelter.</p>}
            </>
          )}
        </Drawer>
      )}
      {details && (
        <Drawer
          title={details === 'directions' ? 'Driving directions · ' + selected : 'Review alternatives'}
          close={() => setDetails(null)}
        >
          {chosen && details === 'directions' ? (
            <>
              <p>
                <strong>{b.geography.pickups[selected].label}</strong> →{' '}
                <strong>{option(chosen.shelter)?.displayName}</strong>
              </p>
              <p>
                {b.geography.pickups[selected].point[1].toFixed(6)},{' '}
                {b.geography.pickups[selected].point[0].toFixed(6)} · Synthetic pickup
              </p>
              <p>
                {km(chosen.meters)} · {estimatedMinutes(chosen.seconds)} ·{' '}
                {chosen.saved ? 'Saved route' : 'Live calculation'} · {chosen.source} ·{' '}
                {chosen.measuredOn}
              </p>
              {selection?.preview && <p>Preview only · No placement. Human review required.</p>}
              <ol className="direction-list">
                {chosen.steps.map((step, i) => (
                  <li key={i}>
                    <span>{directions(step)}</span>
                    <small>
                      {step.meters >= 1000 ? km(step.meters) : Math.round(step.meters) + ' m'}
                    </small>
                  </li>
                ))}
              </ol>
              <p>
                OpenStreetMap driving data ·{' '}
                <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">
                  Fix the map
                </a>
              </p>
            </>
          ) : (
            <p>No eligible route is currently available. Review the simulated family queue.</p>
          )}
        </Drawer>
      )}
    </div>
  )
}
