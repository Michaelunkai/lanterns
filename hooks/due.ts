// The clock on a card. An estimate is made once and turned into a finish time; what is shown
// is the time left to it, so ten minutes read nine a minute later. New facts may bring it
// forward. Only added work may push it back, and then the card says how much and why.
import { wordsOf, type Basis, type Estimate, type Step } from './estimate'
const MIN = 60_000

export type Plus = { ms: number; n: number; at: number; why: 'plan' | 'steps' | 'message' }
export type Due = {
  /** What is timed: a step list, a reply without one, or background work. */
  kind: 'list' | 'reply' | 'jobs'
  /** The clock's reading when all of it should be over. The clock stands still while the session waits or is paused. */
  end: number
  /** The step under way and the reading when it should be over. */
  now?: { id: number; end: number }
  /** Time set aside for each coming step. */
  todo: Record<number, number>
  /** Time set aside for the closing words, and what quick steps saved for ones that run long. */
  close: number
  /** How early and how late it may well be, as readings. */
  lo: number
  hi: number
  plus?: Plus
  basis: Basis
  isRough: boolean
  finished: number
  history: number
}
export type Left = { total: number; isOver: boolean; isStepOver: boolean; steps: Record<number, number>; close: number }

/** Enough time in this share of cases. Higher means fewer sessions run over, and more finish early. */
export const ENOUGH = { list: 0.7, reply: 0.7 }
/** New facts bring the finish forward once even this share of cases would be done sooner. */
export const SOONER = 0.9
export const CLOSING = 45_000
const sum = (o: Record<number, number>) => Object.values(o).reduce((s, v) => s + v, 0)
const whole = (ms: number) => (ms < 0.75 * MIN ? ms : Math.max(1, Math.round(ms / MIN)) * MIN)

/** What a card shows at a reading of the clock. Every number falls with it, and they add up. */
export function leftOf(d: Due, t: number): Left {
  const total = Math.max(0, d.end - t)
  const step = d.now ? d.now.end - t : 0
  const rest = Math.max(0, total - Math.max(0, step))
  const todo = sum(d.todo)
  // A step past its time takes it from what was saved, then from what comes after, so the finish stays where it was.
  const share = todo > 0 ? Math.min(1, rest / todo) : 0
  const steps: Record<number, number> = {}
  for (const [id, ms] of Object.entries(d.todo)) steps[Number(id)] = ms * share
  if (d.now) steps[d.now.id] = Math.max(0, Math.min(step, total))
  return { total, isOver: total <= 0, isStepOver: d.now !== undefined && step <= 0, steps, close: Math.max(0, rest - todo) }
}

const base = (e: Estimate, kind: Due['kind']) => ({ kind, basis: e.basis, isRough: e.isRough, finished: e.finished, history: e.history })
const edges = (e: Estimate, t: number, end: number) => ({ lo: Math.min(end, t + (e.total?.lo ?? 0)), hi: Math.max(end, t + (e.total?.hi ?? 0)) })

/** A clock for something without steps. */
export function startReply(e: Estimate, t: number, kind: 'reply' | 'jobs' = 'reply', plus?: Plus): Due {
  const left = Math.max(MIN, whole(e.within!(ENOUGH.reply)))
  return { ...base(e, kind), end: t + left, todo: {}, close: left, ...edges(e, t, t + left), plus }
}

/** Time for each open step, from what each should take, made to fill `total`. */
function shares(steps: Step[], e: Estimate, total: number): { now?: { id: number; ms: number }; todo: Record<number, number> } {
  const open = steps.filter(s => s.status === 'now' || s.status === 'todo')
  const sum = open.reduce((a, s) => a + e.steps[s.id]!.mid, 0)
  const todo: Record<number, number> = {}
  let now: { id: number; ms: number } | undefined
  for (const s of open) {
    const ms = whole((e.steps[s.id]!.mid / sum) * total)
    if (s.status === 'now' && !now) now = { id: s.id, ms }
    else todo[s.id] = ms
  }
  return { now, todo }
}
const build = (e: Estimate, t: number, now: { id: number; ms: number } | undefined, todo: Record<number, number>, close: number, plus?: Plus): Due => {
  const end = t + (now?.ms ?? 0) + Object.values(todo).reduce((s, v) => s + v, 0) + close
  return { ...base(e, 'list'), end, now: now && { id: now.id, end: t + now.ms }, todo, close, ...edges(e, t, end), plus }
}

/** Of new steps beside vanished ones, those that are old ones in other words: the closest match for each. */
function reworded(added: Step[], gone: Step[]): Set<number> {
  const out = new Set<number>()
  for (const g of gone) {
    const w = wordsOf(g.text)
    const best = added.filter(s => !out.has(s.id)).map(s => ({ s, n: wordsOf(s.text).filter(x => w.includes(x)).length })).sort((a, b) => b.n - a.n)[0]
    if (best) out.add(best.s.id)
  }
  return out
}

/**
 * The clock after the list changed. `cut`: old steps were split into finer ones, so the time set
 * aside stays what it was. `more`: you asked for something on top. Without either, new steps
 * beside vanished ones are taken as a rewording, and new steps alone as added work.
 */
export function nextList(d: Due | undefined, before: Step[], steps: Step[], e: Estimate, t: number, mode?: 'cut' | 'more'): Due {
  const isSplit = mode === 'cut'
  const open = steps.filter(s => s.status === 'now' || s.status === 'todo')
  const fresh = () => shares(steps, e, e.within!(ENOUGH.list))
  // One by one, before any of it has begun: still the same plan being written down.
  const isPlanning = before.length > 0 && before.every(s => s.status === 'todo') && steps.length > before.length && !isSplit
  if (!d || d.kind !== 'list' || isPlanning) {
    // The work is known now, where before there was only a guess for the whole reply.
    const s = fresh()
    const next = build(e, t, s.now, s.todo, CLOSING)
    const more = d ? next.end - Math.max(t, d.end) : 0
    const had = d?.plus?.why === 'plan' ? d.plus.ms : 0
    return { ...next, plus: d && more + had > 0.5 * MIN ? { ms: more + had, n: open.length, at: t, why: 'plan' } : undefined }
  }
  const left = leftOf(d, t)
  const old = new Map(Object.entries(left.steps).map(([id, ms]) => [Number(id), ms]))
  const known = open.filter(s => old.has(s.id))
  const extra = open.filter(s => !old.has(s.id))
  const gone = [...old.keys()].filter(id => !steps.some(s => s.id === id))
  const freed = gone.reduce((s, id) => s + old.get(id)!, 0)
  const time = new Map(known.map(s => [s.id, old.get(s.id)!]))
  const same = mode === 'more' && gone.length > 0 ? reworded(extra, before.filter(s => gone.includes(s.id))) : undefined
  // Where you asked for more, only the reworded ones take over old time. The rest is new.
  if (same) for (const s of extra) if (same.has(s.id)) time.set(s.id, freed / same.size)
  const added = same ? extra.filter(s => !same.has(s.id)) : extra
  const isCut = isSplit || (gone.length > 0 && !same)
  let plus = d.plus
  if (added.length > 0) {
    const mids = added.reduce((s, x) => s + e.steps[x.id]!.mid, 0)
    // Cut finer: the parts share what the whole had. Steps beyond that are new work.
    let pot = freed
    if (isSplit && gone.length === 0) {
      // Old steps were kept beside their parts: they all share the time there was.
      const all = [...time.values()].reduce((s, v) => s + v, 0)
      const k = all / (known.reduce((s, x) => s + e.steps[x.id]!.mid, 0) + mids)
      for (const s of open) time.set(s.id, Math.min(old.get(s.id) ?? Infinity, e.steps[s.id]!.mid * k))
      pot = 0
    } else if (isCut) for (const s of added) time.set(s.id, (e.steps[s.id]!.mid / mids) * pot)
    else {
      // Paced as the rest of this list was timed, and never less than the engine expects.
      const q = e.within!(ENOUGH.list) / Math.max(1, e.total!.mid)
      let more = 0
      for (const s of added) {
        const ms = Math.max(0.5 * MIN, whole(e.steps[s.id]!.mid * q))
        time.set(s.id, ms)
        more += ms
      }
      const isSame = mode !== 'more' && d.plus && d.plus.why !== 'message' && t - d.plus.at < 2 * MIN
      plus = { ms: more + (isSame ? d.plus!.ms : 0), n: added.length + (isSame ? d.plus!.n : 0), at: t, why: isSame ? d.plus!.why : 'steps' }
    }
  }
  if (open.length === 0) {
    const close = Math.min(left.total, Math.max(left.close, 0))
    return { ...build(e, t, undefined, {}, close, plus), basis: 'tail' }
  }
  const now = open.find(s => s.status === 'now')
  const todo: Record<number, number> = {}
  for (const s of open) if (s !== now) todo[s.id] = time.get(s.id)!
  let mine = now && { id: now.id, ms: time.get(now.id)! }
  // What a step left unused is kept for the ones that run long.
  let close = Math.max(0, left.total + addedTime(added, time, isCut) - (mine?.ms ?? 0) - sum(todo))
  // Finished steps may show that the rest goes faster too.
  const isDone = steps.some(s => s.status === 'done' && before.find(x => x.id === s.id)?.status !== 'done')
  const soon = isDone ? e.within!(SOONER) + CLOSING : Infinity
  const all = (mine?.ms ?? 0) + sum(todo) + close
  if (soon < all) {
    const k = soon / all
    if (mine) mine = { id: mine.id, ms: mine.ms * k }
    for (const id of Object.keys(todo)) todo[Number(id)]! *= k
    close *= k
  }
  return build(e, t, mine, todo, close, plus)
}

/** New work's own time, on top of what the clock held. Parts of an old step bring none. */
const addedTime = (added: Step[], time: Map<number, number>, isCut: boolean) => (isCut ? 0 : added.reduce((s, x) => s + time.get(x.id)!, 0))

/** The same clock read from another zero, as when a session's file corrects how long it has run. */
export const shifted = (d: Due, by: number): Due => ({ ...d, end: d.end + by, lo: d.lo + by, hi: d.hi + by, now: d.now && { ...d.now, end: d.now.end + by }, plus: d.plus && { ...d.plus, at: d.plus.at + by } })
