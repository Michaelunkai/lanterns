// How far a session is, from 0 to 1. Every step counts by its minutes: what the work has taken so far, out
// of that plus what its card says is left. So the figure, the minutes and the steps are one and the same count.
import { reading, working, type Beat } from './beat'
import type { Due, Left } from './due'

/** Under this until the session itself says that it is done. */
const MOST = 0.99

/** What the present work has taken so far. A list that goes on over several replies counts from its first step. */
function spent(b: Beat, due: Due, now: number): number {
  if (due.from !== undefined) return Math.max(0, reading(b, now) - due.from)
  return Math.max(0, working(b, now) - Math.min(b.turn, ...b.steps.map(s => s.a ?? Infinity)))
}
/** The share alone, from one look at a session. */
export function share(b: Beat, due: Due, time: Left, now: number): number {
  const s = spent(b, due, now)
  return time.total <= 0 ? MOST : Math.min(MOST, s / Math.max(1, s + time.total))
}

type High = { p: number; left: number; t: number; plus?: string; adds: string; turn: number }
/** The highest figure each session has shown here. */
const highs = new Map<string, High>()

/**
 * The share as shown. The minutes never rise by themselves, so neither does this ever fall by itself. Where a
 * new fact would still take it back a little, it goes on from where it is, at the pace of the minutes left,
 * until the work has caught up. Only added work, which the card names, takes it back.
 */
export function percentOf(b: Beat, due: Due | undefined, time: Left | undefined, now: number): number | undefined {
  if (b.state === 'done') return highs.delete(b.id), 1
  if (!due || !time) return undefined
  const p = share(b, due, time, now)
  const old = highs.get(b.id)
  const next: High = { p, left: time.total, t: reading(b, now), plus: due.plus && `${due.plus.why}${Math.round(due.plus.at)}`, adds: (due.adds ?? []).map(a => a.id).join(), turn: b.turn }
  const isAdded = old !== undefined && ((next.plus !== undefined && next.plus !== old.plus) || (next.adds !== old.adds && next.adds.length > old.adds.length))
  // A new request with no list to go on with is new work from its start.
  const isNew = old !== undefined && next.turn !== old.turn && !b.steps.some(s => s.status === 'done')
  if (old && !isAdded && !isNew) next.p = Math.max(p, Math.min(MOST, 1 - (1 - old.p) * (1 - Math.min(1, Math.min(10_000, Math.max(0, next.t - old.t)) / Math.max(1, old.left)))))
  highs.set(b.id, next)
  if (highs.size > 200) highs.delete(highs.keys().next().value!)
  return next.p
}
/** In words. A whole number, and never 100 before the end. */
export const inWords = (p: number) => `${p >= 1 ? 100 : Math.min(99, Math.floor(p * 100 + 1e-9))}%`
