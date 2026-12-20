import { apiRoot, type Point } from './model'

export type Shelter = {
  nsCode: string
  displayName: string
  officialName: string
  point: Point
  district: string
  siteType: string
  publishedCapacity: number
  sourceUrl: string
  sourceCheckedOn: string
}
export type Reference = { agency: string; phone: string; email: string; controlRoom: string }
export type Direction = {
  type: string
  modifier: string
  road: string
  exit?: number
  meters: number
  point: Point
}
export type DrivingRoute = {
  family: string
  shelter: string
  origin: Point
  destination: Point
  mode: 'driving'
  seconds: number
  meters: number
  source: string
  measuredOn: string
  saved: boolean
  geometry: { type: 'LineString'; coordinates: Point[] }
  steps: Direction[]
  snaps: { point: Point; meters: number }[]
  eligible: boolean
}

export async function readDelhi<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(apiRoot + path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8500)]),
  })
  if (!response.ok) {
    const problem = await response.json().catch(() => null)
    throw new Error(problem?.detail || 'Data unavailable · Retry')
  }
  return await response.json()
}
export function directions(step: Direction) {
  const road = step.road ? ' onto ' + step.road : ''
  const turn = step.modifier.replace('uturn', 'U-turn')
  if (step.type === 'arrive') return 'Arrive near the directory pin'
  if (step.type === 'depart') return 'Start' + (step.road ? ' on ' + step.road : '')
  if (step.type.includes('roundabout') || step.type === 'rotary')
    return (step.exit ? 'Take roundabout exit ' + step.exit : 'Continue around the roundabout') + road
  if (step.type === 'turn' || step.type === 'end of road')
    return (turn === 'U-turn' ? 'Make a U-turn' : 'Turn ' + (turn || 'ahead')) + road
  if (step.type.includes('ramp')) return 'Take the ramp' + (turn ? ' on the ' + turn : '') + road
  if (step.type === 'merge') return 'Merge' + road
  return (turn && turn !== 'straight' ? 'Bear ' + turn : 'Continue') + road
}
export const km = (meters: number) =>
  new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(meters / 1000) + ' km'
export const estimatedMinutes = (seconds: number) => Math.round(seconds / 6) / 10 + ' min'
