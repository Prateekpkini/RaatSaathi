type ArrivalWindow =
  | { status: 'no-hold' | 'expired' | 'unknown' }
  | { status: 'at-risk' | 'tight' | 'within-window'; etaMs: number; slackSeconds: number }

export function arrivalWindow(
  expiryMs: number,
  nowMs: number,
  routeSeconds: number,
  delayMinutes = 0,
): ArrivalWindow {
  if (![expiryMs, nowMs].every(Number.isFinite)) return { status: 'no-hold' } as const
  if (expiryMs <= nowMs) return { status: 'expired' } as const
  if (![routeSeconds, delayMinutes].every((x) => Number.isFinite(x) && x >= 0))
    return { status: 'unknown' } as const
  const etaMs = nowMs + Math.ceil(routeSeconds * 1000) + delayMinutes * 60000
  const slackSeconds = Math.floor((expiryMs - etaMs) / 1000)
  const status = slackSeconds <= 0 ? 'at-risk' : slackSeconds < 180 ? 'tight' : 'within-window'
  return { status, etaMs, slackSeconds } as const
}
