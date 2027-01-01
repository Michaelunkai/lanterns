// How far a session is, from 0 to 1. With a step list it is the steps done plus the part of the one under way,
// out of all steps, so it always fits the "3 of 18 steps done" beside it. Without one it goes by the minutes:
// what the work has taken so far, out of that plus what its card says is left.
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

/** A step counts as whole only once it is ticked. */
const PART = 0.97
/** For so long a line says why it went back. */
const SAY = 180_000

/** The steps as the panel counts them, those of added demands included, and how far the one under way is. */
export function stepsOf(b: Beat, time: Left, now: number): { done: number; total: number; part: number } {
  const live = b.steps.filter(s => s.status !== 'skip'), at = live.find(s => s.status === 'now')
  const ahead = at && time.steps[at.id], spent = at ? Math.max(0, working(b, now) - (at.a ?? 0)) : 0
  return {
    done: live.filter(s => s.status === 'done').length,
    total: live.length && live.length + Object.values(time.adds).reduce((n, a) => n + Math.max(1, a.steps.length), 0),
    part: ahead === undefined ? 0 : Math.min(PART, spent / Math.max(1, spent + ahead)),
  }
}

type High = { p: number; left: number; t: number; plus?: string; adds: string; turn: number; done: number; total: number; grew?: { n: number; at: number } }
/** The highest figure each session has shown here. */
const highs = new Map<string, High>()

/** How many steps were added when the figure last went back, for a while after. */
export const grewBy = (id: string, now: number): number => {
  const g = highs.get(id)?.grew
  return g && now - g.at < SAY ? g.n : 0
}

/**
 * The share as shown. It never falls by itself. Where a new fact would still take it back a little, it goes on
 * from where it is, at the pace of the minutes left, until the work has caught up, but never past the step under
 * way. Only added work takes it back, and then the line says so.
 */
export function percentOf(b: Beat, due: Due | undefined, time: Left | undefined, now: number): number | undefined {
  if (b.state === 'done') return highs.delete(b.id), 1
  // With no countdown (at rest) the last figure stands: the plain count of ticked steps would take it back.
  if (!due || !time) {
    const held = highs.get(b.id), live = b.steps.filter(s => s.status !== 'skip'), ticked = live.filter(s => s.status === 'done').length
    if (!held || held.turn !== b.turn || live.length > held.total || ticked < held.done) return undefined
    // What you added counts in the total, as it did when the figure was last worked out.
    return Math.max(held.p, Math.min(MOST, held.total ? ticked / held.total : 0))
  }
  const { done, total, part } = stepsOf(b, time, now)
  const most = total ? Math.min(MOST, (done + PART) / total) : MOST
  const p = total ? Math.min(MOST, (done + part) / total) : share(b, due, time, now)
  const old = highs.get(b.id)
  const next: High = { p, left: time.total, t: reading(b, now), plus: due.plus && `${due.plus.why}${Math.round(due.plus.at)}`, adds: (due.adds ?? []).map(a => a.id).join(), turn: b.turn, done, total, grew: old?.grew }
  const isAdded = old !== undefined && (total
    ? total > old.total || done < old.done
    : (next.plus !== undefined && next.plus !== old.plus) || (next.adds !== old.adds && next.adds.length > old.adds.length))
  // A new request with no list to go on with is new work from its start.
  const isNew = old !== undefined && next.turn !== old.turn && !b.steps.some(s => s.status === 'done')
  if (old && !isAdded && !isNew) next.p = Math.max(p, Math.min(most, 1 - (1 - old.p) * (1 - Math.min(1, Math.min(10_000, Math.max(0, next.t - old.t)) / Math.max(1, old.left)))))
  else if (old && !isNew && total > old.total && p < old.p) next.grew = { n: total - old.total, at: now }
  highs.set(b.id, next)
  if (highs.size > 200) highs.delete(highs.keys().next().value!)
  return next.p
}
/** In words. A whole number, and never 100 before the end. */
export const inWords = (p: number) => `${p >= 1 ? 100 : Math.min(99, Math.floor(p * 100 + 1e-9))}%`
/** For the tests: one process runs many stand-in sessions, one after another. */
export const forgetHighs = () => highs.clear()
