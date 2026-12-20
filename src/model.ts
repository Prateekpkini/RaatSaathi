import { useCallback, useEffect, useRef, useState } from 'react'

export type Mode = 'nearest' | 'joint'
export type Point = [longitude: number, latitude: number]
export type Entry = { size: number; zone: string; access: boolean; consent: boolean }
export type Family = Entry & {
  id: string
  status: 'pending' | 'offered' | 'held' | 'arrived'
  site?: string
  declined: string[]
  expires?: number
  code?: string
}
export type Site = {
  name: string
  capacity: number
  occupied: number
  held: number
  reported: number
  access: boolean
  stale: boolean
  over: number
  free: number
  walkins: number
}
export type Plan = {
  assigned: Record<string, string>
  remaining: Record<string, number>
  reasons: Record<string, string>
  people: number
  minutes: number
}
export type Board = {
  version: number
  id: string
  runtime: string
  requestId: string
  now: number
  offset: number
  families: Family[]
  sites: Record<string, Site>
  zones: Record<string, Record<string, number>>
  events: { at: number; actor: string; message: string }[]
  plans: Record<Mode, Plan> & { explanation: string }
  sent: Mode | null
  paused: boolean
  fixture: string
  freshFor: number
  roadTimes?: Record<string, Record<string, number | null>>
  geography: {
    destinations: Record<string, string>
    pickups: Record<string, { label: string; point: Point }>
    zones: Record<string, string>
  }
}
export type Change = {
  kind: string
  family?: string
  site?: string
  mode?: Mode
  code?: string
  entry?: Entry
  point?: Point
  shelter?: string
}
export function journey(b: Board, f: Family, site: string) {
  if (!b.roadTimes) return b.zones[f.zone][site] + ' min'
  const seconds = b.roadTimes[f.id]?.[site]
  return seconds == null ? 'Estimate unavailable' : Math.round(seconds / 6) / 10 + ' min'
}
export const total = (b: Board) => b.families.reduce((n, f) => n + f.size, 0)
export const plural = (n: number) => (n === 1 ? '1 person' : n + ' people')
export const remaining = (time: number) =>
  Math.max(0, Math.floor(time / 60)) + ':' + String(Math.max(0, time % 60)).padStart(2, '0')
export const timeLabel = (at: number) =>
  new Date(at * 1000).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata' })

export class Failure extends Error {
  status: number
  constructor(message: string, status = 0) {
    super(message)
    this.status = status
  }
}
export const apiRoot = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api'
const base = apiRoot + '/sessions'
export async function request(path: string, body?: object): Promise<Board & { httpStatus: number }> {
  try {
    const response = await fetch(base + path, {
      method: body ? 'POST' : 'GET',
      signal: AbortSignal.timeout(10000),
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    })
    const json = await response.json()
    if (!response.ok)
      throw new Failure(
        typeof json.detail === 'string'
          ? json.detail
          : response.status === 422
            ? 'Check the form values and try again.'
            : 'Server unavailable. Refresh to verify the latest state.',
        response.status,
      )
    return { ...json, httpStatus: response.status }
  } catch (e) {
    if (e instanceof Failure) throw e
    throw new Failure('Connection lost. Refresh to verify the latest state.')
  }
}

export async function race() {
  const b = await request('?fixture=claims', {})
  const act = (family: string) =>
    request('/' + b.id + '/actions', {
      key: crypto.randomUUID(),
      version: b.version,
      kind: 'accept',
      family,
      site: 'A',
    })
  const results = await Promise.allSettled(b.families.map((f) => act(f.id)))
  const latest = await request('/' + b.id)
  const lines = results.map((r, i) => ({
    id: b.families[i].id,
    status: r.status === 'fulfilled' ? r.value.httpStatus : r.reason.status,
    reason:
      r.status === 'fulfilled'
        ? 'Approved · ' + r.value.sites.A.held + ' places held'
        : r.reason.message,
  }))
  const confirmed =
    lines.filter((l) => l.status === 200).length === 1 &&
    lines.some((l) => l.status === 409) &&
    latest.sites.A.held === latest.sites.A.capacity &&
    latest.sites.A.over === 0 &&
    latest.version === b.version + 1
  return { lines, confirmed, version: latest.version, free: latest.sites.A.free, initial: b.version }
}

export function useBoard() {
  const [board, setBoard] = useState<Board>()
  const latest = useRef<Board | undefined>(undefined)
  const [now, setNow] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [missing, setMissing] = useState(false)
  const started = useRef(false)
  const lock = useRef(false)
  const reading = useRef(false)
  const sequence = useRef(0)
  const sync = useCallback(async (path?: string, data?: object) => {
    if (lock.current || (reading.current && path === undefined)) return
    reading.current = true
    const current = ++sequence.current
    const id = latest.current?.id || location.hash.slice(1)
    const fresh = !id || path === 'new'
    const write = !!data || fresh
    if (write) {
      lock.current = true
      setBusy(true)
      setError('')
    }
    try {
      const result = await request(
        fresh ? '' : '/' + encodeURIComponent(id) + (path || ''),
        fresh ? {} : data,
      )
      if (current !== sequence.current) return
      if (fresh) history.replaceState(null, '', '#' + result.id)
      latest.current = result
      setBoard(result)
      setNow(result.now)
      setMissing(false)
      if (write || path === '') setError('')
      return result
    } catch (e) {
      if (current !== sequence.current) return
      const err = e as Failure
      setError(err.message)
      if ([404, 422].includes(err.status) && !data) setMissing(true)
      if (err.status === 409 && id) {
        try {
          const result = await request('/' + id)
          latest.current = result
          setBoard(result)
          setNow(result.now)
        } catch {
          setError('Conflict. Refresh to check current capacity.')
        }
      }
    } finally {
      if (current === sequence.current) reading.current = false
      if (write) {
        lock.current = false
        setBusy(false)
      }
    }
  }, [])
  useEffect(() => {
    if (!started.current) {
      started.current = true
      void sync()
    }
    const poll = () => {
      if (latest.current && !document.hidden) void sync()
    }
    const polling = setInterval(poll, 4000)
    const timer = setInterval(() => setNow((t) => t + 1), 1000)
    document.addEventListener('visibilitychange', poll)
    return () => {
      clearInterval(polling)
      clearInterval(timer)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [sync])
  const act = (data: Change, version = board?.version) =>
    sync('/actions', { ...data, version, key: crypto.randomUUID() })
  return { board, now, error, setError, missing, busy, sync, act }
}
