// Your plan's limits: one shared figure for each, the furthest any source has seen in the present window.
// Two sources, neither costs a token. The figure that comes with every answer is cut down to a whole percent
// on the way, so it can stand a point under the app's for most of that point. The app's own figure is the one
// you see there, so it is asked for it, by one session for all.
export type Limit = {
  kind: string
  pct: number
  resets?: number
  /** When a source last said this figure. */
  at: number
  /** Where this figure came from. Unset in one an earlier version saved. */
  src?: 'app' | 'answer'
  /** Since when every source has said clearly less, which is how a limit reset early looks. */
  low?: number
}
/** When the app is asked next, by whichever open panel gets there first. */
export type Asking = { next: number; pace: number; at?: number; ok?: number; took?: number; no?: string }

/** While something runs, and while nothing does. */
const PACE = 15_000
const IDLE = 60_000
/** No two asks closer than this, however many answers arrive. */
const GAP = 10_000
/** The app's own word when it cannot read the figure for the moment. It says to try again in a minute. */
const NOT_NOW = 'unavailable'
/** A session that vanished while asking holds the others up no longer than this. */
export const TURN = 45_000

/** The app's answer as limits: the whole week and the 5 hours, not the week of one model alone. */
export function fromApp(answer: any, now: number): Limit[] {
  const list = answer?.plan?.windows
  if (!Array.isArray(list)) return []
  const out: Limit[] = []
  for (const x of list) {
    const label = String(x?.label ?? '')
    const kind = /week|7[ -]?day|seven/i.test(label) ? (/·/.test(label) && !/all/i.test(label) ? '' : 'seven_day') : /\b(5|five)[ -]?h|session/i.test(label) ? 'five_hour' : ''
    if (kind === '' || typeof x.percentUsed !== 'number' || out.some(l => l.kind === kind)) continue
    out.push({ kind, pct: x.percentUsed, ...(Date.parse(x.resetsAt) ? { resets: Date.parse(x.resetsAt) } : {}), at: now, src: 'app' })
  }
  return out
}
export function fromAnswer(list: any[], now: number): Limit[] {
  return list.filter(x => typeof x?.percentUsed === 'number').map(x => ({ kind: String(x.kind), pct: x.percentUsed, ...(Date.parse(x.resetsAt) ? { resets: Date.parse(x.resetsAt) } : {}), at: now, src: 'answer' }))
}

/** Within one window use only grows, so the higher figure is the newer one, whoever says it and in whatever order they arrive. */
export function merged(old: Limit[], heard: Limit[]): Limit[] {
  const next = [...old]
  for (const l of heard) {
    const i = next.findIndex(o => o.kind === l.kind)
    const o = next[i]
    if (!o) {
      next.push(l)
      continue
    }
    const isAnew = (l.resets ?? 0) > (o.resets ?? 0) + 60_000 || (o.resets !== undefined && o.resets <= l.at && l.resets === undefined)
    const isPast = o.resets !== undefined && l.resets !== undefined && l.resets < o.resets - 60_000
    if (isAnew) next[i] = l
    else if (isPast) continue
    else if (l.pct >= o.pct) next[i] = l
    // A point less is only the cut to whole percents. Clearly less, and nobody has said more for a while: the limit was reset early.
    else if (l.pct < o.pct - 1) next[i] = o.low !== undefined && o.low > o.at && l.at - o.low >= 180_000 ? l : { ...o, low: o.low !== undefined && o.low > o.at ? o.low : l.at }
  }
  return next
}

/** Whether a figure has moved, or its time is half a minute newer: the same one again is not worth a write that all sessions wait for. */
export const isNews = (old: Limit[], next: Limit[]) =>
  next.length !== old.length || next.some((l, i) => { const o = old[i]!; return o.kind !== l.kind || o.pct !== l.pct || o.resets !== l.resets || o.low !== l.low || l.at - o.at >= 30_000 })

/** When to ask again. A slow or refusing app is asked less often, and more often again as it answers. */
export function after(a: Asking | undefined, now: number, took: number, isBusy: boolean, no?: string): Asking {
  const pace = no === undefined ? Math.max(PACE, (a?.pace ?? PACE) / 3) : Math.min(no === NOT_NOW ? 60_000 : 300_000, Math.max(30_000, (a?.pace ?? PACE) * 2))
  const wait = Math.max(pace, took * 3, isBusy ? 0 : IDLE)
  return { next: now + wait, pace, at: now, took, ok: no === undefined ? now : a?.ok, ...(no === undefined ? {} : { no }) }
}
/** A window that has just begun anew is asked for at once. */
export const isTurned = (list: Limit[], a: Asking | undefined, now: number) => a?.no === undefined && list.some(l => l.resets !== undefined && l.resets <= now && l.resets > (a?.at ?? 0))
/** A session has had an answer since the app was last asked, so the figure may have moved: asked again now, not at the next turn of the clock. Not while an ask is on its way, and not of an app that is failing. */
export const isOvertaken = (a: Asking | undefined, answered: number | undefined, now: number) =>
  a?.at !== undefined && a.no === undefined && a.next - a.at !== TURN && (answered ?? 0) > a.at - (a.took ?? 0) && now - a.at >= Math.max(GAP, (a.took ?? 0) * 3)
