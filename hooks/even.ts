// Time left that runs evenly. A step that takes longer than planned made the total stand still, and several steps
// ticked at once made it drop by a lot in one moment. Neither is how the work went: so what is shown walks towards
// the newest estimate and never jumps to it. Only added work lifts it, at once and with its reason beside it.
import type { Sample } from './estimate'
import { leftOf, type Due } from './due'
import { scaled } from './steady'
const MIN = 60_000

/** What stood there, and when by the session's own clock. The session keeps it in its record, so every panel walks the same way. */
export type Shown = { total: number; t: number; adds: string; why: string; target: number }
const shown = new Map<string, Shown>()
export const forgetShown = () => shown.clear()
export const shownOf = (id: string) => shown.get(id)
/** A surplus is walked off with this time constant: most of a drop is through in about three minutes. */
const WALK = 75_000

/** What to show after `dt` ms of work, where `total` stood before and the estimate now says `target`. */
export function walked(total: number, target: number, dt: number, coming = 0): number {
  if (dt <= 0) return total
  const down = total - dt
  // Done sooner than planned: on top of the time that passes, a share of the surplus goes with every moment.
  if (target < down) return target + (down - target) * Math.exp(-dt / WALK)
  // Behind plan: it goes on falling, slower the further it is below what the work still seems to need.
  // The steps to come have not begun: most of their time always stays.
  const least = Math.max(0.35 * target, 0.6 * coming)
  const rate = target <= 0 ? 1 : Math.max(0, Math.min(1, (total - least) / (0.5 * target)))
  return Math.max(Math.min(total, least), total - dt * rate)
}

/** `t` is the reading of the session's own clock: it stands while the session is paused or waits for you. */
export function even(id: string, due: Due, t: number, open: number, kept?: Shown): Due {
  const left = leftOf(due, t), target = left.total
  const adds = (due.adds ?? []).map(a => a.id).join()
  const why = due.plus && due.plus.why !== 'long' ? `${due.plus.why}${due.plus.n}:${Math.round(due.plus.ms / 1000)}` : ''
  const mine = shown.get(id)
  const was = kept && kept.t <= t && (!mine || kept.t >= mine.t || t < mine.t) ? kept : mine
  const keep = (total: number) => { shown.set(id, { total, t, adds, why, target }); return total }
  if (!was || t < was.t || due.kind === 'reply' || open === 0) { keep(target); return due }
  // The last thing under way has outlasted its time: the card says "about" and stands at the least it may still need.
  let total = left.isAbout && target >= was.total - 1000 ? was.total : walked(was.total, target, t - was.t, Object.values(due.todo).reduce((s, x) => s + x, 0))
  const isMore = (why !== '' && why !== was.why) || (adds !== was.adds && adds.length > was.adds.length)
  // New work with its reason beside it: the newest figure stands at once.
  if (isMore) total = target
  keep(total)
  return Math.abs(total - target) < 1000 || target <= 0 ? due : scaled(due, t, total)
}

/**
 * What a guess has really meant here: the real time of all finished steps with a guess of about that length, over
 * the sum of those guesses. Sums and not middles, since a list is as long as all its steps together.
 */
export function truthOf(samples: Pick<Sample, 'y' | 'h'>[]): (guess: number) => number {
  const has = samples.filter(s => s.h !== undefined && Number.isFinite(s.h)).map(s => ({ g: Math.exp(s.h!), y: Math.exp(s.y) })).sort((a, b) => a.g - b.g)
  if (has.length < 40) return g => g
  const size = Math.max(20, Math.floor(has.length / 6))
  const points: { g: number; y: number }[] = []
  for (let i = 0; i < has.length; i += size) {
    const part = has.slice(i, i + size < has.length && has.length - i - size < size / 2 ? has.length : i + size)
    points.push({ g: part.reduce((s, x) => s + x.g, 0) / part.length, y: part.reduce((s, x) => s + x.y, 0) / part.length })
    if (part.length > size) break
  }
  // A longer guess never means less time.
  for (let i = 1; i < points.length; i++) points[i]!.y = Math.max(points[i]!.y, points[i - 1]!.y)
  return g => {
    const j = points.findIndex(p => p.g >= g)
    const y = j === 0 ? points[0]!.y * (g / points[0]!.g)
      : j < 0 ? points.at(-1)!.y * Math.sqrt(g / points.at(-1)!.g)
      : points[j - 1]!.y + (points[j]!.y - points[j - 1]!.y) * ((g - points[j - 1]!.g) / Math.max(1, points[j]!.g - points[j - 1]!.g))
    return Math.max(g * 0.1, Math.min(g * 2, Math.max(0.3 * MIN, y)))
  }
}
