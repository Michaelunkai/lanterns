// The last word on a card's minutes, in the panel that draws them: a total never rises by itself. It may rise
// only with a reason that is new and shown: added steps, a request, a plan, a background job. Whatever else would
// raise it, such as a session on an older version, a clock made anew or one read from another record, is held back.
import { reading, type Beat } from './beat'
import { leftOf, shifted, type Due } from './due'

type Seen = { due: Due; t: number; now: number; steps: string; adds: string; why?: string }
const last = new Map<string, Seen>()
export const forget = () => last.clear()

const reasonOf = (d: Due) => (d.plus && d.plus.why !== 'long' ? `${d.plus.why}${d.plus.n}:${Math.round(d.plus.ms / 1000)}` : undefined)
/** The same clock with more or less on it: every part changes alike. */
export const scaled = (d: Due, t: number, total: number): Due => squeezed(d, t, total, 20)
function squeezed(d: Due, t: number, total: number, most = 1): Due {
  const l = leftOf(d, t)
  const k = l.total > 0 ? Math.min(most, total / l.total) : 0
  const todo: Record<number, number> = {}
  for (const id of Object.keys(d.todo)) todo[Number(id)] = d.todo[Number(id)]! * k
  const end = t + total
  return { ...d, end, todo, close: l.close * k, keep: (d.keep ?? 0) * k, now: d.now && { id: d.now.id, end: t + (l.steps[d.now.id] ?? 0) * k }, adds: d.adds?.map(a => ({ ...a, ms: a.ms * k, steps: a.steps?.map(s => s * k) })), lo: Math.min(d.lo, end), plus: d.plus?.why === 'long' ? undefined : d.plus }
}

export function steady(b: Beat, due: Due | undefined, now: number): Due | undefined {
  // At rest nothing counts down, and the next reply may begin anew.
  if (!due || (b.state !== 'work' && b.state !== 'ask' && b.state !== 'hold')) {
    last.delete(b.id)
    return due
  }
  const t = reading(b, now)
  const steps = b.steps.map(s => s.id + s.status + s.text).join('|')
  const adds = (due.adds ?? []).map(a => a.id).join()
  const why = reasonOf(due)
  const was = last.get(b.id)
  const keep = (d: Due) => {
    last.set(b.id, { due: d, t, now, steps, adds, why })
    return d
  }
  if (!was || (why !== undefined && why !== was.why) || adds !== was.adds) return keep(due)
  // Its clock may be read from another zero by now, so only the time that has passed counts.
  const at = was.t + Math.max(0, Math.min(t - was.t, now - was.now))
  const most = leftOf(was.due, at).total
  if (leftOf(due, t).total <= most + 1000) return keep(due)
  return keep(steps === was.steps ? shifted(was.due, t - at) : squeezed(due, t, most))
}
/** For the tests, as above. */
export const forgetSeen = () => last.clear()
