// Time left that runs evenly. A step that takes longer than planned made the total stand still, and several steps
// ticked at once made it drop by a lot in one moment. Neither is how the work went: so what is shown walks towards
// the newest estimate and never jumps to it. Added work lifts it, at once and with its reason beside it, and so does a
// figure found far too low: then it says that it was timed anew.
import type { Sample } from './estimate'
import { leftOf, type Due } from './due'
const MIN = 60_000

/** What stood there, and when by the session's own clock. The session keeps it in its record, so every panel walks the same way. */
export type Shown = { total: number; t: number; adds: string; why: string; target: number; /** What is left of the figures of the coming steps. */ k: number; /** Since when it has stood far under what the work needs. */ far?: number; /** The least that was needed in that time: a figure is put right to that, not to a peak. */ least?: number; /** When it was last put right, and by how much. */ up?: { at: number; ms: number } }
/**
 * Under this share of what the open steps need, and for this long, the figure is wrong and not just early: it is put
 * right at once. Over 111 real lists this brought the sum shown from 0.65 to 0.87 of the truth at three quarters.
 */
const SHORT = 0.65, FAR = 20_000
/** Behind plan it falls no lower than this share of what is needed, and of what the coming steps need. */
const LOW = 0.6, LOW_COMING = 0.8
const shown = new Map<string, Shown>()
export const forgetShown = (id?: string) => (id === undefined ? shown.clear() : void shown.delete(id))
export const shownOf = (id: string) => shown.get(id)
/**
 * How fast a surplus is walked off: a minute or two within half a minute, a quarter of an hour over three. Over 109
 * real lists one slow pace for all left the figure at 1.7 times the truth near their end.
 */
const walkOf = (surplus: number) => Math.max(8_000, Math.min(75_000, surplus / 12))

/** What to show after `dt` ms of work, where `total` stood before and the estimate now says `target`. */
export function walked(total: number, target: number, dt: number, coming = 0): number {
  // In small even steps, so it comes out the same however often a panel is drawn.
  for (let left = Math.min(dt, 6 * 3_600_000); left > 0; left -= 5000) {
    const d = Math.min(5000, left), down = total - d
    // Done sooner than planned: on top of the time that passes, a share of the surplus goes with every moment.
    if (target < down) { total = target + (down - target) * Math.exp(-d / walkOf(down - target)); continue }
    // Behind plan: it goes on falling, slower the further it is below what the work still seems to need. The steps to
    // come have not begun: most of their time always stays.
    const least = Math.max(LOW * target, LOW_COMING * coming)
    const rate = target <= 0 ? 1 : Math.max(0, Math.min(1, (total - least) / (0.25 * target)))
    total = Math.max(0, Math.max(Math.min(total, least), total - d * rate))
  }
  return total
}

/** New work since then. A demand that has gone into the list is none: its time was there already. */
const isMoreThan = (x: Pick<Shown, 'adds' | 'why'>, was: Pick<Shown, 'adds' | 'why'>) => (x.why !== '' && x.why !== was.why) || (x.adds !== was.adds && x.adds.length > was.adds.length)

/** `t` is the reading of the session's own clock: it stands while the session is paused or waits for you. */
export function even(id: string, due: Due, t: number, open: number, kept?: Shown): Due {
  const out = evened(id, due, t, open, kept), up = shown.get(id)?.up
  return up && t - up.at < 5 * MIN && (!out.plus || out.plus.at < up.at) ? { ...out, plus: { ms: up.ms, n: 0, at: up.at, why: 'long' } } : out
}
function evened(id: string, due: Due, t: number, open: number, kept?: Shown): Due {
  const left = leftOf(due, t), target = left.total
  const adds = (due.adds ?? []).map(a => a.id).join()
  const why = due.plus && due.plus.why !== 'long' ? `${due.plus.why}${due.plus.n}:${Math.round(due.plus.ms / 1000)}` : ''
  const mine = shown.get(id)
  // A drawing may be dated a few seconds before the last figure: that is no new clock. One far back is.
  const BACK = 60_000
  let was = mine && t >= mine.t - BACK ? mine : undefined
  if (kept && kept.t <= t + BACK && (!was || kept.t > was.t)) was = was && !isMoreThan(kept, was) ? { ...kept, total: Math.min(kept.total, was.total), k: Math.min(kept.k, was.k) } : kept
  // A drawing between two writes may lack the reason for a moment. The session's own record has it in its figure already,
  // so that is where it goes on from: nothing is added a second time.
  if (kept && was && kept.t <= t + BACK && kept.why === why && kept.adds === adds && (was.why !== why || was.adds !== adds)) was = isMoreThan(kept, was) ? kept : { ...kept, total: Math.min(kept.total, was.total), k: Math.min(kept.k, was.k) }
  const coming = Object.values(due.todo).reduce((s, x) => s + x, 0) + (due.adds ?? []).reduce((s, a) => s + a.ms, 0)
  const keep = (total: number, k: number, far?: number, up?: Shown['up'], least?: number) => void shown.set(id, { total, t: was ? Math.max(t, was.t) : t, adds, /* A drawing that lacks the reason for a moment does not forget it: it would count twice. */ why: why || was?.why || '', target, k, ...(far === undefined ? {} : { far, least }), ...(up ? { up } : {}) })
  if (!was || due.kind === 'reply' || open === 0) { keep(target, 1); return due }
  // The last thing under way has outlasted its time: the card says "about" and stands at the least it may still need.
  let total = left.isAbout && target >= was.total - 1000 ? was.total : walked(was.total, target, Math.max(0, t - was.t), coming)
  const isMore = isMoreThan({ adds, why }, was)
  // New work with its reason beside it lifts it at once, by what it adds.
  if (isMore) total = Math.min(Math.max(total, target), total + Math.max(0, target - was.target))
  // A list that grew without a word, or steps that take longer than the first ones looked: left alone it would stay hours short.
  let far = !left.isAbout && total < SHORT * target && target - total > 2 * MIN ? was.far ?? t : undefined, up = was.up && t - was.up.at < 5 * MIN ? was.up : undefined
  const least = far === undefined ? undefined : Math.min(target, was.far === undefined ? target : was.least ?? target)
  const isPut = far !== undefined && t - far >= FAR && least! > total
  if (isPut) { up = { at: t, ms: least! - total }; total = least!; far = undefined }
  // The coming steps keep their figures as long as the total has room for them, and never get more again by themselves.
  const k = Math.min(isMore || isPut ? 1 : was.k, coming > 0 ? Math.max(0, total - (left.isHeld ? 0 : Math.min(30_000, total * 0.1))) / coming : 1)
  keep(total, k, far, up, least)
  if ((Math.abs(total - target) < 1 && k === 1) || target <= 0) return due
  if (left.isAbout && total > 0) return { ...due, end: Math.min(due.end, t), keep: total, now: due.now && { ...due.now, end: Math.min(due.now.end, t) } }
  const end = t + total
  return { ...due, end, todo: Object.fromEntries(Object.entries(due.todo).map(([n, ms]) => [n, ms * k])), adds: due.adds?.map(a => ({ ...a, ms: a.ms * k, steps: a.steps?.map(x => x * k) })), lo: Math.min(due.lo, end), hi: Math.max(due.hi, end) }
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
