// The clock on a card. An estimate is made once and turned into a finish time; what is shown
// is the time left to it, so ten minutes read nine a minute later. New facts may bring it
// forward. Only added work may push it back, and then the card says how much and why.
import type { Demand } from './demand'
import { leastOf as leastAlone, statedIn } from './stated'
import { isMeasured, paceOf as ownPace, wordsOf, type Basis, type Estimate, type Step } from './estimate'
const MIN = 60_000

export type Plus = { ms: number; n: number; at: number; why: 'plan' | 'steps' | 'message' | 'demand' | 'job' | /** Given by versions before this one, which raised a time that ran out. */ 'long' }
/** A demand you added, timed apart until the session has its steps in its own list. `first`: the figure it came with. */
export type Add = { id: string; ms: number; first: number; steps?: number[] }
export type Due = {
  /** What is timed: a step list, a reply without one, or background work. */
  kind: 'list' | 'reply' | 'jobs'
  /** The clock's reading when all of it should be over. The clock stands still while the session waits or is paused. */
  end: number
  /** The reading when the timed work began, where that is not the start of the reply or of the list. */
  from?: number
  /** The step under way and the reading when it should be over. */
  now?: { id: number; end: number }
  /** Time set aside for each coming step. */
  todo: Record<number, number>
  /** Time set aside for the closing words, and what quick steps saved for ones that run long. */
  close: number
  /** The least that is shown for what is under way while it goes on. */
  keep?: number
  /** How early and how late it may well be, as readings. */
  lo: number
  hi: number
  plus?: Plus
  adds?: Add[]
  /** Demands whose steps the list has taken over: they are not counted again. */
  took?: string[]
  /** The steps the list has for them so far. More that come one by one share the same time. */
  pool?: { ids: number[]; at: number }
  basis: Basis
  isRough: boolean
  finished: number
  history: number
}
export type Left = { total: number; isOver: boolean; /** The last thing under way has used its time: the total stands at about what it may still need. */ isAbout: boolean; /** The step under way outlasts its time: this is the least that is left. */ isHeld: boolean; isStepOver: boolean; steps: Record<number, number>; close: number; adds: Record<string, { ms: number; steps: number[] }> }

/**
 * Enough time in this share of cases. The middle comes closest: replayed over real lists, higher shares
 * showed two to four times what was left.
 */
export const ENOUGH = { list: 0.5, reply: 0.5 }
/** New facts bring the finish forward once this share of cases would be done sooner. */
export const SOONER = 0.5
export const CLOSING = 10_000
/** What outlasts its time holds at this share of the time it had, a minute at least. */
export const HOLD = 0.25
const keepOf = (own: number) => Math.min(own, Math.max(MIN, HOLD * own))
/** The same, where the last six steps of this list or more were measured and all took about as long: then no step is held above most of what those took. */
function leastsOf(steps: Step[], t: number): (s: Step) => number {
  const took = steps.filter(isMeasured).slice(-8).map(s => s.b! - s.a!)
  const own = took.length >= 6 && Math.max(...took) <= 3 * Math.min(...took) ? ownPace(steps) : undefined
  return s => (own && statedIn(s.text) === 0 ? Math.min(leastAlone(s, t), Math.max(0, 0.7 * own.of(s) - (s.status === 'now' && s.a !== undefined ? Math.max(0, t - s.a) : 0))) : leastAlone(s, t))
}
const sum = (o: Record<number, number>) => Object.values(o).reduce((s, v) => s + v, 0)
const addsOf = (d: { adds?: Add[] }) => (d.adds ?? []).reduce((s, a) => s + a.ms, 0)
const whole = (ms: number) => (ms < 0.75 * MIN ? ms : Math.max(1, Math.round(ms / MIN)) * MIN)

/**
 * What a card shows at a reading of the clock. Coming steps keep their whole time, whatever the one
 * under way does, so the total is never less than the steps still to do. A step past its time first
 * uses up what was saved for that, and then the total stands still. It never rises by itself.
 */
export function leftOf(d: Due, t: number): Left {
  const todo = sum(d.todo) + addsOf(d)
  // Until this reading the step under way and the time saved for overruns last.
  const due = d.end - todo - t
  // The last thing under way never stands at nothing: it holds at the least it may well still need.
  // With steps to come, their time is that least.
  const keep = todo > 0 ? 0 : d.keep ?? 0
  const own = Math.max(keep, due)
  const steps: Record<number, number> = { ...d.todo }
  if (d.now) steps[d.now.id] = Math.max(Math.min(own, keep), Math.min(own, d.now.end - t))
  const adds: Left['adds'] = {}
  for (const a of d.adds ?? []) adds[a.id] = { ms: a.ms, steps: a.steps ?? [] }
  const total = own + todo
  return { total, isOver: total <= 0, isAbout: todo <= 0 && due <= keep && total > 0, isHeld: due <= 0 && todo > 0, isStepOver: d.now !== undefined && d.now.end <= t, steps, close: own - (d.now ? steps[d.now.id]! : 0), adds }
}

const base = (e: Estimate, kind: Due['kind']) => ({ kind, basis: e.basis, isRough: e.isRough, finished: e.finished, history: e.history })
const edges = (e: Estimate, t: number, end: number) => ({ lo: Math.min(end, t + (e.total?.lo ?? 0)), hi: Math.max(end, t + (e.total?.hi ?? 0)) })

/** A clock for something without steps. */
export function startReply(e: Estimate, t: number, kind: 'reply' | 'jobs' = 'reply', old?: Due, isOnlyAdds = false): Due {
  const kept = carried(old, t)
  // A reply that a demand has started is that demand: its time is there already.
  const left = isOnlyAdds && kept.adds.length > 0 ? 0 : Math.max(MIN, whole(e.within!(ENOUGH.reply)))
  const end = t + left + addsOf(kept)
  return { ...base(e, kind), end, todo: {}, close: left, keep: keepOf(left), ...edges(e, t, end), adds: kept.adds, took: kept.took, plus: kept.adds.length > 0 ? old?.plus : undefined }
}
/** Added demands as they stand at a reading, less the ones the session has just taken over. */
function carried(d: Due | undefined, t: number, take: string[] = []): { adds: Add[]; took: string[] | undefined; freed: number } {
  if (!d?.adds?.length) return { adds: [], took: d?.took, freed: 0 }
  const left = leftOf(d, t).adds
  const at = d.adds.map((a): Add => ({ ...a, ms: left[a.id]!.ms, steps: a.steps && left[a.id]!.steps }))
  const gone = at.filter(a => take.includes(a.id))
  return { adds: at.filter(a => !take.includes(a.id)), took: gone.length ? [...(d.took ?? []), ...gone.map(a => a.id)].slice(-60) : d.took, freed: gone.reduce((s, a) => s + a.ms, 0) }
}

/** Time for each open step, from what each should take, made to fill `total`. */
function shares(steps: Step[], e: Estimate, total: number, t: number): { now?: { id: number; ms: number }; todo: Record<number, number> } {
  const open = steps.filter(s => s.status === 'now' || s.status === 'todo'), leastOf = leastsOf(steps, t)
  const sum = open.reduce((a, s) => a + e.steps[s.id]!.mid, 0)
  const todo: Record<number, number> = {}
  let now: { id: number; ms: number } | undefined
  for (const s of open) {
    const ms = Math.max(leastOf(s), whole((e.steps[s.id]!.mid / sum) * total))
    if (s.status === 'now' && !now) now = { id: s.id, ms }
    else todo[s.id] = ms
  }
  return { now, todo }
}
const build = (e: Estimate, t: number, now: { id: number; ms: number } | undefined, todo: Record<number, number>, close: number, kept: { adds: Add[]; took?: string[] }, plus?: Plus): Due => {
  const end = t + (now?.ms ?? 0) + sum(todo) + close + addsOf(kept)
  return { ...base(e, 'list'), end, now: now && { id: now.id, end: t + now.ms }, todo, close, keep: keepOf((now?.ms ?? 0) + close), ...edges(e, t, end), adds: kept.adds, took: kept.took, plus }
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
 * beside vanished ones are taken as a rewording, and new steps alone as added work. `take`: added
 * demands the session now has; the steps it lists for them use the time they brought, and no more.
 */
export function nextList(d: Due | undefined, before: Step[], steps: Step[], e: Estimate, t: number, mode?: 'cut' | 'more', take: string[] = []): Due {
  const isSplit = mode === 'cut'
  const open = steps.filter(s => s.status === 'now' || s.status === 'todo')
  const isGrown = open.some(s => !before.some(x => x.id === s.id))
  const pool = mode !== 'more' && d?.pool && t - d.pool.at < 2 * MIN ? d.pool.ids : []
  const kept = carried(d, t, isGrown ? take : [])
  // A list may arrive with every step ticked: then only the closing words are left.
  const fresh = () => (e.within ? shares(steps, e, e.within(ENOUGH.list), t) : { now: undefined, todo: {} })
  // One by one, before any of it has begun: still the same plan being written down.
  const isPlanning = before.length > 0 && before.every(s => s.status === 'todo') && steps.length > before.length && !isSplit
  const isShared = kept.freed > 0 || (isGrown && pool.length > 0)
  const mark = (x: Due, ids: number[]): Due => (isShared ? { ...x, pool: { ids, at: t } } : d?.pool && t - d.pool.at < 2 * MIN ? { ...x, pool: d.pool } : x)
  if (d && d.kind !== 'list' && kept.freed > 0 && d.close === 0) {
    // The whole reply is that demand: its list shares out the time it came with.
    const s = shares(steps, e, leftOf(d, t).total - addsOf(kept), t)
    return mark({ ...build(e, t, s.now, s.todo, 0, kept, d.plus) }, open.map(s => s.id))
  }
  if (!d || d.kind !== 'list' || (isPlanning && !isShared)) {
    // The work is known now, where before there was only a guess for the whole reply.
    const s = fresh()
    const next = build(e, t, s.now, s.todo, CLOSING, kept)
    const more = d ? next.end - Math.max(t, d.end) : 0
    const had = d?.plus?.why === 'plan' ? d.plus.ms : 0
    return mark({ ...next, plus: d && more + had > 0.5 * MIN ? { ms: more + had, n: open.length, at: t, why: 'plan' } : kept.adds.length > 0 || kept.freed > 0 ? d?.plus : undefined }, open.filter(s => !before.some(x => x.id === s.id)).map(s => s.id))
  }
  const left = leftOf(d, t)
  const old = new Map(Object.entries(left.steps).map(([id, ms]) => [Number(id), ms]))
  const known = open.filter(s => old.has(s.id))
  const extra = open.filter(s => !old.has(s.id))
  const gone = [...old.keys()].filter(id => !steps.some(s => s.id === id))
  const freed = gone.reduce((s, id) => s + old.get(id)!, 0) + kept.freed
  const time = new Map(known.map(s => [s.id, old.get(s.id)!]))
  const isTaken = isShared
  const same = mode === 'more' && !isTaken && gone.length > 0 ? reworded(extra, before.filter(s => gone.includes(s.id))) : undefined
  // Where you asked for more, only the reworded ones take over old time. The rest is new.
  if (same) for (const s of extra) if (same.has(s.id)) time.set(s.id, freed / same.size)
  const added = same ? extra.filter(s => !same.has(s.id)) : extra
  const isCut = isSplit || isTaken || (gone.length > 0 && !same)
  let plus = d.plus
  if (added.length > 0) {
    const mids = added.reduce((s, x) => s + e.steps[x.id]!.mid, 0)
    // Cut finer: the parts share what the whole had. Steps beyond that are new work.
    let pot = freed
    const mates = isTaken ? known.filter(s => pool.includes(s.id)) : []
    if (isSplit && !isTaken && gone.length === 0) {
      // Old steps were kept beside their parts: they all share the time there was.
      const all = [...time.values()].reduce((s, v) => s + v, 0)
      const k = all / (known.reduce((s, x) => s + e.steps[x.id]!.mid, 0) + mids)
      for (const s of open) time.set(s.id, Math.min(old.get(s.id) ?? Infinity, e.steps[s.id]!.mid * k))
      pot = 0
    } else if (mates.length > 0) {
      const group = [...mates, ...added]
      const all = pot + mates.reduce((s, x) => s + time.get(x.id)!, 0)
      const w = group.reduce((s, x) => s + e.steps[x.id]!.mid, 0)
      for (const s of group) time.set(s.id, (e.steps[s.id]!.mid / w) * all)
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
    const close = Math.max(0, Math.min(left.total - addsOf(kept), Math.max(MIN, left.close)))
    return mark({ ...build(e, t, undefined, {}, close, kept, plus), basis: 'tail' }, [])
  }
  const now = open.find(s => s.status === 'now')
  const todo: Record<number, number> = {}
  for (const s of open) if (s !== now) todo[s.id] = time.get(s.id)!
  let mine = now && { id: now.id, ms: time.get(now.id)! }
  // What a step left unused is kept for the ones that run long.
  let close = Math.max(0, left.total + addedTime(added, time, isCut) - (mine?.ms ?? 0) - sum(todo) - addsOf(kept))
  // Finished steps may show that the rest goes faster too.
  const isDone = steps.some(s => s.status === 'done' && before.find(x => x.id === s.id)?.status !== 'done')
  const soon = isDone ? e.within!(SOONER) + CLOSING : Infinity
  const all = (mine?.ms ?? 0) + sum(todo) + close
  if (soon < all) {
    // What a step states as its length is not cut.
    const leastOf = leastsOf(steps, t), least = new Map(open.map(s => [s.id, Math.min(time.get(s.id)!, leastOf(s))]))
    const fixed = [...least.values()].reduce((a, v) => a + v, 0)
    const k = Math.max(0, Math.min(1, (soon - fixed) / Math.max(1, all - fixed)))
    const cut = (id: number, ms: number) => least.get(id)! + (ms - least.get(id)!) * k
    if (mine) mine = { id: mine.id, ms: cut(mine.id, mine.ms) }
    for (const id of Object.keys(todo)) todo[Number(id)] = cut(Number(id), todo[Number(id)]!)
    close *= k
  }
  return mark(build(e, t, mine, todo, close, kept, plus), [...pool, ...added.map(s => s.id)])
}

/** New work's own time, on top of what the clock held. Parts of an old step bring none. */
const addedTime = (added: Step[], time: Map<number, number>, isCut: boolean) => (isCut ? 0 : added.reduce((s, x) => s + time.get(x.id)!, 0))

/** How this session's measured steps compare with its own guesses: the middle one, kept between half and twice. */
export function paceOf(steps: Step[]): number {
  const r = steps.filter(s => s.status === 'done' && !s.isBatch && s.h && s.a !== undefined && s.b !== undefined && s.b - s.a >= 30_000).map(s => (s.b! - s.a!) / s.h!).sort((a, b) => a - b)
  return r.length < 8 ? 1 : Math.max(0.5, Math.min(2, r[r.length >> 1]!))
}
/**
 * No open step is shown under the session's own guess for it, at the session's measured pace. Steps ticked several
 * at once look instant and would shrink every other one; and since a countdown only falls, it would stay that way.
 */
export function floored(d: Due, steps: Step[], t: number, truth: (guess: number) => number = g => g): Due {
  if (d.kind !== 'list') return d
  // Guesses run long: what one of that length has really meant here counts, and then how this session compares to it.
  const pace = paceOf(steps.map(s => (s.h ? { ...s, h: truth(s.h) } : s)))
  // Three finished steps of this very list say more than every guess: then no floor stands above what they took.
  const own = ownPace(steps)
  const left = leftOf(d, t)
  const todo = { ...d.todo }
  let now = d.now
  let add = 0
  let under = 0
  for (const s of steps) {
    if (!s.h && !(own && s.status === 'now')) continue
    const want = !s.h ? 0.9 * own!.of(s) : own ? Math.min(truth(s.h) * pace, 0.9 * own.of(s)) : truth(s.h) * pace
    if (s.status === 'todo' && todo[s.id] !== undefined && todo[s.id]! < want) {
      add += want - todo[s.id]!
      todo[s.id] = want
    } else if (s.status === 'now' && now?.id === s.id) {
      // Past its guess, a step's own overrun says more than the guess did: a quarter of what has gone by is kept.
      const ran = Math.max(0, t - (s.a ?? t))
      const least = Math.max(want - ran, 0.15 * want, ran > want ? 0.25 * ran : 0)
      const has = left.steps[s.id] ?? 0
      if (has < least) {
        add += least - has
        now = { id: s.id, end: t + least }
        under = least
      }
    }
  }
  if (add === 0) return d
  // A clock that had already run out is set from now, so the raised figures show in full.
  const end = Math.max(d.end + add, under ? t + under + sum(todo) + addsOf(d) : 0)
  return { ...d, todo, now, end, hi: Math.max(d.hi, end), lo: Math.min(end, d.lo + add) }
}

/** The same clock read from another zero, as when a session's file corrects how long it has run. */
export const shifted = (d: Due, by: number): Due => ({ ...d, end: d.end + by, lo: d.lo + by, hi: d.hi + by, now: d.now && { ...d.now, end: d.now.end + by }, plus: d.plus && { ...d.plus, at: d.plus.at + by } })

/**
 * Brings the clock in line with the demands that wait for this session: a new one adds its time at
 * once, its plan corrects that once, a removed one takes it off. The same clock comes back when
 * nothing changed, so the session and every panel can do this and get the same numbers.
 */
export function withDemands(d: Due | undefined, list: Demand[], t: number): Due | undefined {
  const live = list.filter(x => x.ms > 0 && (x.state === 'waiting' || x.state === 'sending' || x.state === 'sent' || x.state === 'taken') && !d?.took?.includes(x.id)).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))
  const had = d?.adds ?? []
  const isSettled = live.length === had.length && live.every(x => { const a = had.find(y => y.id === x.id); return a && (a.steps !== undefined) === (x.steps !== undefined) })
  if (isSettled) return d
  const left = d ? leftOf(d, t) : undefined
  let change = 0
  let n = 0
  const adds = live.map((x): Add => {
    const old = had.find(a => a.id === x.id)
    const planned = x.steps?.map(s => s.ms)
    if (old && (old.steps !== undefined || !planned)) return { ...old, ms: left!.adds[x.id]!.ms, steps: old.steps && left!.adds[x.id]!.steps }
    if (!planned) {
      // Until its plan is there, the demand itself is the added step.
      change += x.ms
      n++
      return { id: x.id, ms: x.ms, first: x.ms }
    }
    // The plan corrects the first figure, as far as that is still to come.
    const all = planned.reduce((s, v) => s + v, 0)
    const was = old ? left!.adds[x.id]!.ms : 0
    const ms = old ? Math.max(0.5 * MIN, was + all - old.first) : all
    change += ms - was
    n += planned.length - (old ? 1 : 0)
    return { id: x.id, ms, first: old?.first ?? x.ms, steps: planned.map(v => (v / all) * ms) }
  })
  const rest = left ? left.total - Object.values(left.adds).reduce((s, a) => s + a.ms, 0) : 0
  const end = t + rest + adds.reduce((s, a) => s + a.ms, 0)
  const isSame = d?.plus?.why === 'demand' && t >= d.plus.at && t - d.plus.at < 5 * MIN
  const isMore = adds.length >= had.length && change !== 0
  const plus: Plus | undefined = isMore ? { ms: Math.max(0, change + (isSame ? d!.plus!.ms : 0)), n: n + (isSame ? d!.plus!.n : 0), at: t, why: 'demand' } : adds.length === 0 && d?.plus?.why === 'demand' ? undefined : d?.plus
  const by = d ? end - d.end : 0
  if (!d) return { kind: 'reply', basis: 'none', isRough: true, finished: 0, history: 0, end, todo: {}, close: 0, lo: end, hi: end, adds, plus }
  const todo: Record<number, number> = {}
  for (const id of Object.keys(d.todo)) todo[Number(id)] = left!.steps[Number(id)]!
  return { ...d, end, todo, close: left!.close, now: d.now, lo: d.lo + by, hi: Math.max(end, d.hi + by), adds, plus }
}

/**
 * The clock of a session whose reply is over while something of its own still runs in the background.
 * That is the first open step at work, so the step lasts at least as long as the job has left.
 * `left`: what the job still needs. Longer than the clock had set aside is new work, and is said as such, unless it
 * is the same job as before (`isSame`).
 */
export function withJob(d: Due, steps: Step[], left: number, t: number, isSame = false): Due {
  const first = steps.find(s => s.status === 'now') ?? steps.find(s => s.status === 'todo')
  if (!first || d.kind !== 'list') return d
  const now = leftOf(d, t)
  const todo = { ...d.todo }
  const own = now.steps[first.id] ?? 0
  delete todo[first.id]
  const ms = Math.max(own, left)
  const end = t + now.total + (ms - own)
  const more = ms - own
  return { ...d, end, now: { id: first.id, end: t + ms }, todo, hi: Math.max(end, d.hi), ...(more > 0.5 * MIN && !isSame ? { plus: { ms: more, n: 0, at: t, why: 'job' as const } } : {}) }
}
