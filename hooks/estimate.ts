// The time-left engine. Pure functions over plain data: no model calls, no network.
//
// How long a step takes is modelled in log-time, on three levels:
//   1. the kind of work and its words, learned from your own finished steps
//   2. this session's own pace: how its finished steps compared with (1)
//   3. the step itself, given the time it has already taken
// The levels are combined by simulating the rest of the list a few hundred times,
// so a range is a real spread of outcomes and not a fixed percentage around a guess.
// Past predictions are scored against what really happened, and that score widens,
// narrows or shifts the next ones.

import { statedIn } from './stated'
import { talkPrior, type Asked, type Talk } from './talks'

export type Step = {
  id: number
  text: string
  status: 'todo' | 'now' | 'done' | 'skip'
  /** Active ms on the session's working clock when it began and ended. */
  a?: number
  b?: number
  /** Ticked off together with others: its time is a share, not a measurement. */
  isBatch?: boolean
  /** Steps that share one stretch of time carry the same number. */
  g?: number
  /** How long the session itself expects it to take, where its list says so. */
  h?: number
  /** Taken from the words of your prompt, until the session writes its own list. */
  isGuess?: boolean
}
/** One finished step to learn from. Words are kept as numbers, never as text. */
export type Sample = { k: number; w: number[]; y: number; g: number; /** 1 to 3: early, middle or late in its list. */ p?: number; /** How many steps its list had. */ n?: number; /** Log of the time the session gave it beforehand. */ h?: number }
/** One scored prediction. `c`, `s`: log error and spread before correction, which the next
 * corrections are built from. `e`, `h`: log error and whether it was done by then, of what was on screen. */
export type Score = { c: number; s: number; e: number; h: 0 | 1 }
export type Learned = {
  v: 1
  steps: Sample[]
  /** Log active ms of whole turns, for sessions without a step list. */
  turns: number[]
  /** The same, with what was asked: words as numbers, never as text. */
  replies?: Sample[]
  /** Past predictions, scored once their list was finished. */
  scores: Score[]
  /** Steps lists had at first, and steps added to them later. */
  first: number
  added: number
  /** Log ms that your added demands came to once planned, for the first figure of the next one. */
  asks?: number[]
  /** Finished background jobs: what they were, as numbers, and their log length. */
  jobs?: Sample[]
  /** Finished replies with what was known when each was asked for. */
  talks?: Talk[]
}
export const emptyLearned = (): Learned => ({ v: 1, steps: [], turns: [], scores: [], first: 0, added: 0 })

export type Range = { lo: number; mid: number; hi: number }
/** What an estimate rests on. `guess`: nothing of yours yet, only a common length for such work.
 * `tail`: every step is ticked and the reply is being finished. `none`: nothing is left to time. */
export type Basis = 'session' | 'history' | 'turns' | 'tail' | 'guess' | 'none'
export type Estimate = {
  basis: Basis
  total?: Range
  /** The total before past errors corrected it. */
  raw?: Range
  /** By step id: time left for the current step, whole time for the coming ones. */
  steps: Record<number, Range>
  finished: number
  history: number
  /** Little or nothing of yours behind it: shown as a first guess. */
  isRough: boolean
  /** The current step has run past what 9 in 10 like it take. */
  isLong: boolean
  /** The time that is enough in a share `q` of cases, after past errors corrected it. */
  within?: (q: number) => number
}

const MIN = 60_000
const MU0 = Math.log(4 * MIN)
const KEEP = 500

// ---- small maths ----

function phi(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x))
  const d = 0.3989423 * Math.exp((-x * x) / 2)
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))
  return x > 0 ? 1 - p : p
}
/** Inverse of the normal curve (Acklam). */
function probit(p: number): number {
  p = Math.min(1 - 1e-9, Math.max(1e-9, p))
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239]
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572]
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783]
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416]
  const tail = (q: number) =>
    (((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) / ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1)
  if (p < 0.02425) return tail(Math.sqrt(-2 * Math.log(p)))
  if (p > 0.97575) return -tail(Math.sqrt(-2 * Math.log(1 - p)))
  const q = p - 0.5
  const r = q * q
  return (((((a[0]! * r + a[1]!) * r + a[2]!) * r + a[3]!) * r + a[4]!) * r + a[5]!) * q / (((((b[0]! * r + b[1]!) * r + b[2]!) * r + b[3]!) * r + b[4]!) * r + 1)
}
/** A fixed stream of numbers, so the same facts always give the same estimate. */
function stream(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const at = (sorted: number[], q: number) => {
  const i = q * (sorted.length - 1)
  const l = Math.floor(i)
  return sorted[l]! + (sorted[Math.min(l + 1, sorted.length - 1)]! - sorted[l]!) * (i - l)
}
const up = (v: number[]) => [...v].sort((x, y) => x - y)

// ---- words and kinds ----

const KINDS: RegExp[] = [
  /\b(tests?|spec|verify|validate|qa|check|confirm|prove)\b/i,
  /\b(build|compile|bundle|package|install|render)\b/i,
  /\b(commit|push|pr|pull request|merge|release|publish|deploy|ship)\b/i,
  /\b(read|research|explore|investigate|survey|look|find|understand|inspect|audit|review)\b/i,
  /\b(design|plan|outline|decide|sketch)\b/i,
  /\b(fix|debug|repair|resolve|patch|solve)\b/i,
  /\b(docs?|readme|document|changelog|report|summar\w+)\b/i,
  /\b(write|implement|add|create|refactor|update|change|wire|make)\b/i,
]
export function kindOf(text: string): number {
  const i = KINDS.findIndex(r => r.test(text))
  return i < 0 ? KINDS.length : i
}
const DROP = new Set('a an the and or to of for in on with it its this that all every each from into by is are be'.split(' '))
export function wordsOf(text: string): number[] {
  const out = new Set<number>()
  for (let w of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (w.length < 2 || DROP.has(w)) continue
    w = w.replace(/(ing|ed|es|s)$/, '')
    let h = 2166136261
    for (let i = 0; i < w.length; i++) h = Math.imul(h ^ w.charCodeAt(i), 16777619)
    out.add((h >>> 0) % 1_000_003)
    if (out.size >= 10) break
  }
  return [...out]
}

// ---- what past steps say ----

/** Where a step stands in its list. The first ones are mostly looking around, and shorter for it. */
export const placeOf = (i: number, n: number) => (n < 4 ? 2 : i < n / 3 ? 1 : i < (2 * n) / 3 ? 2 : 3)
/** What is assumed of early, middle and late steps before your own have shown it. */
const PLACE0 = [0, -0.45, 0.2, 0.2]
/** A list cut finer has shorter steps: half again as many take about a twelfth less each. */
const FINE = 0.2
const fineness = (n: number | undefined) => -FINE * Math.log(Math.min(80, Math.max(3, n ?? 8)) / 8)

type Prior = { mean: (k: number, w: number[]) => number; place: (p: number) => number; between: number; within: number; n: number }

const cache = new WeakMap<Learned, Prior>()
export function priorOf(l: Learned): Prior {
  const hit = cache.get(l)
  if (hit) return hit
  // How much shorter early steps run than others of their kind, learned beside everything else.
  const shifts = [...PLACE0]
  const plain = l.steps.map(x => ({ ...x, y: x.y - fineness(x.n) }))
  const known = plain.filter(x => x.p)
  if (known.length > 0) {
    const m = known.reduce((s, x) => s + x.y, 0) / known.length
    const sums = new Map<number, { n: number; y: number }>()
    for (const x of known) { const g = sums.get(x.k) ?? { n: 0, y: 0 }; g.n++; g.y += x.y; sums.set(x.k, g) }
    const usual = (k: number) => { const g = sums.get(k)!; return (g.y + 5 * m) / (g.n + 5) }
    for (const p of [1, 2, 3]) {
      const mine = known.filter(x => x.p === p)
      shifts[p] = (mine.reduce((s, x) => s + x.y - usual(x.k), 0) + 15 * PLACE0[p]!) / (mine.length + 15)
    }
  }
  const all = plain.map(x => ({ ...x, y: x.y - (x.p ? shifts[x.p]! : 0) }))
  const n = all.length
  const mu = (4 * MU0 + all.reduce((s, x) => s + x.y, 0)) / (4 + n)
  const kinds = new Map<number, { n: number; sum: number }>()
  for (const x of all) {
    const g = kinds.get(x.k) ?? { n: 0, sum: 0 }
    g.n++
    g.sum += x.y
    kinds.set(x.k, g)
  }
  const kindMean = (k: number) => {
    const g = kinds.get(k)
    return g ? (g.sum + 5 * mu) / (g.n + 5) : mu
  }
  const index = new Map<number, number[]>()
  all.forEach((x, i) => x.w.forEach(w => (index.get(w) ?? index.set(w, []).get(w)!).push(i)))
  const mean = (k: number, w: number[]) => {
    const share = new Map<number, number>()
    for (const one of w) {
      const list = index.get(one) ?? []
      // A word found in many steps says less than a rare one.
      const weight = 1 / Math.sqrt(list.length)
      for (const i of list) share.set(i, (share.get(i) ?? 0) + weight)
    }
    let top = 2 * kindMean(k)
    let low = 2
    for (const [i, v] of share) {
      const g = Math.min(1, v / Math.max(1, w.length) * 2)
      top += g * all[i]!.y
      low += g
    }
    return top / low
  }
  // How much sessions differ from each other, and steps within one session.
  const groups = new Map<number, number[]>()
  for (const x of all) (groups.get(x.g) ?? groups.set(x.g, []).get(x.g)!).push(x.y - kindMean(x.k))
  let sw = 0, dw = 0, sb = 0, nb = 0
  for (const g of groups.values()) {
    const m = g.reduce((s, v) => s + v, 0) / g.length
    if (g.length > 1) {
      for (const v of g) sw += (v - m) ** 2
      dw += g.length - 1
      sb += m * m - 0
      nb++
    }
  }
  const within2 = (sw + 12 * 0.85 ** 2) / (dw + 12)
  const size = nb > 0 ? [...groups.values()].filter(g => g.length > 1).reduce((s, g) => s + g.length, 0) / nb : 1
  const between2 = (Math.max(0.04 * nb, sb - (nb * within2) / size) + 4 * 0.6 ** 2) / (nb + 4)
  const p = { mean, place: (i: number) => shifts[i] ?? 0, between: Math.sqrt(between2), within: Math.sqrt(within2), n }
  cache.set(l, p)
  return p
}

/** How the times a session writes beside its steps compare with what those steps took. At first they are taken as twice too long. */
function hints(l: Learned): { shift: number; sd: number } {
  const d = l.steps.filter(x => x.h !== undefined).map(x => x.y - x.h!)
  const shift = (d.reduce((a, v) => a + v, 0) - 0.5 * 10) / (d.length + 10)
  return { shift, sd: Math.sqrt((d.reduce((a, v) => a + (v - shift) ** 2, 0) + 10 * 0.9 ** 2) / (d.length + 10)) }
}

/** Ranges start this much wider, until enough of them have been checked. */
const UNPROVEN = 1.35

/** How past predictions did: a shift for the middle and a factor for the spread. */
export function calibration(l: Learned): { shift: number; stretch: number; n: number } {
  const n = l.scores.length
  if (n < 8) return { shift: 0, stretch: UNPROVEN, n }
  const trust = n / (n + 25)
  // The last sixty only: how fast work goes changes. On real lists this brought shown against real from 1.4 to 1.05.
  // Finished lists are the shorter ones, so it may lower figures by half at most.
  const shift = Math.max(-Math.LN2, trust * at(up(l.scores.slice(-60).map(x => x.c)), 0.5))
  const z = up(l.scores.map(x => Math.abs(x.c - shift) / Math.max(0.05, x.s)))
  const stretch = Math.exp((1 - trust) * Math.log(UNPROVEN) + trust * Math.log(Math.min(2.5, Math.max(0.55, at(z, 0.8) / 1.2816))))
  return { shift, stretch, n }
}

const DRAWS = 300
/** So many finished steps of one list say as much about its guesses as all lists before it. */
const LEAN = 2
const spreadOf = (v: number[]): Range => {
  const s = up(v)
  return { lo: at(s, 0.1), mid: at(s, 0.5), hi: at(s, 0.9) }
}
function adjust(r: Range, c: { shift: number; stretch: number }, gain = 1): Range {
  const m = Math.log(Math.max(1000, r.mid))
  const mid = m + c.shift * gain
  return {
    lo: Math.exp(mid - (m - Math.log(Math.max(500, r.lo))) * c.stretch),
    mid: Math.exp(mid),
    hi: Math.exp(mid + (Math.log(Math.max(1000, r.hi)) - m) * c.stretch),
  }
}

/** A finished step with a time to learn from: its own, or its share of a stretch that covered several. */
export const isMeasured = (s: Step) => s.status === 'done' && s.a !== undefined && s.b !== undefined && s.b - s.a >= 3000

/**
 * Time left for a list of steps at `now` on the session's working clock.
 * Always gives numbers while a step is open. `isRough` says when little is behind them.
 */
/**
 * The estimate with a floor under every open step, so a list is never said to need less than its steps do.
 * A step with the session's own figure is not put below six tenths of it, less what it has run already; one
 * without a figure not below 45 seconds. Steps ticked seconds apart would otherwise teach that steps take seconds.
 */
/** So much of a step's figure comes from the session's own finished steps, by how many there are. */
const OWN = (n: number) => OWN_MOST * (n / (n + 1))
const OWN_MOST = 0.9, TAIL = 1.1, SELF = 0.6
/** How long the next steps take by how this session's own last ones went. Unknown before three of them are done. */
export function paceOf(steps: Step[]): { n: number; of: (s: Step) => number } | undefined {
  // For hundreds of steps to come, eight that are done say too little: a few long ones would double the whole. One in ten of those ahead, forty at most.
  const ahead = steps.reduce((n, s) => n + (s.status === 'todo' ? 1 : 0), 0)
  const done = steps.filter(isMeasured).slice(-Math.max(8, Math.min(40, Math.ceil(ahead / 10)))), log = (s: Step) => Math.log(s.b! - s.a!)
  if (done.length < 3) return undefined
  const usual = at(up(done.map(log)), 0.5)
  const guessed = done.filter(s => s.h), off = guessed.length < 3 ? undefined : at(up(guessed.map(s => log(s) - Math.log(s.h!))), 0.5)
  const of = (s: Step) => Math.exp(s.h && off !== undefined ? SELF * usual + (1 - SELF) * (Math.log(s.h) + off) : usual)
  const k = slower(steps, of)
  return { n: done.length, of: s => of(s) * k }
}
/** The last hour of work, or its last eight steps where those took longer. */
const HOUR = 60 * MIN, AT_LEAST = 8
/**
 * How many times longer the last hour really took than this pace says of the steps done in it. Steps ticked in
 * bunches (20 at once after an hour of tests) make the usual step look like seconds: the hour itself tells the truth.
 */
function slower(steps: Step[], of: (s: Step) => number): number {
  const done = steps.filter(isMeasured).sort((a, b) => a.b! - b.b!), end = done.at(-1)?.b ?? 0
  let i = done.length
  while (i > 0 && (done.length - i < AT_LEAST || end - done[i - 1]!.b! < HOUR)) i--
  const last = done.slice(i)
  if (last.length < AT_LEAST) return 1
  const from = i > 0 ? done[i - 1]!.b! : Math.min(...last.map(s => s.a!))
  return Math.max(1, Math.min(10, (end - from) / Math.max(1, last.reduce((n, s) => n + of(s), 0))))
}
export function estimate(steps: Step[], now: number, l: Learned): Estimate {
  const e = estimate0(steps, now, l)
  if (!e.total) return e
  const out = { ...e.steps }
  let add = 0
  const own = paceOf(steps)
  for (const s of steps) {
    if (s.status !== 'now' && s.status !== 'todo') continue
    const r = out[s.id]
    if (!r) continue
    const ran = s.status === 'now' && s.a !== undefined ? Math.max(0, now - s.a) : 0
    let mid: number
    if (own && statedIn(s.text) === 0) {
      // Once three of its steps are done, the session's own pace says more about the next one than anything else: over
      // real lists it misses by a fifth, the session's guesses by seven tenths.
      const whole = own.of(s), model = Math.log(Math.max(1000, r.mid))
      const m = Math.exp(OWN(own.n) * Math.log(Math.max(1000, s.status === 'now' ? Math.max(whole - ran, 0.25 * whole, ran > whole ? 0.25 * ran : 0) : whole)) + (1 - OWN(own.n)) * model)
      mid = Math.max(m, 3000)
    } else {
      const floor = s.h ? Math.max(0.6 * s.h - ran, s.status === 'now' ? 0.15 * s.h : 0) : s.status === 'now' ? Math.max(15_000, 45_000 - ran) : 45_000
      mid = Math.max(r.mid, floor)
    }
    if (mid === r.mid) continue
    add += mid - r.mid
    const k = mid / Math.max(1, r.mid)
    out[s.id] = { lo: Math.min(mid, r.lo * k), mid, hi: Math.max(mid, r.hi * k) }
  }
  if (add === 0) return e
  // What the whole had on top of its steps shrinks and grows with them.
  const was = Object.values(e.steps).reduce((n, r) => n + r.mid, 0), is = Object.values(out).reduce((n, r) => n + r.mid, 0)
  if (own && was > 0) {
    const k = Math.max(0.02, (is * TAIL) / Math.max(1, e.total.mid))
    return { ...e, steps: out, total: { lo: e.total.lo * k, mid: e.total.mid * k, hi: e.total.hi * k }, ...(e.within ? { within: (q: number) => e.within!(q) * k } : {}) }
  }
  const within = e.within
  return { ...e, steps: out, total: { lo: e.total.lo + 0.6 * add, mid: e.total.mid + add, hi: e.total.hi + 1.8 * add }, ...(within ? { within: (q: number) => within(q) + add } : {}) }
}
function estimate0(steps: Step[], now: number, l: Learned): Estimate {
  const p = priorOf(l)
  const done = steps.filter(isMeasured)
  const open = steps.filter(s => s.status === 'now' || s.status === 'todo')
  const none: Estimate = { basis: 'none', steps: {}, finished: done.length, history: p.n, isRough: false, isLong: false }
  if (open.length === 0) return none

  // This session's pace, from its own finished steps. Later ones count a little more,
  // and one extreme step cannot drag it far.
  const live = steps.filter(s => s.status !== 'skip')
  const expect = (s: Step) => p.mean(kindOf(s.text), wordsOf(s.text)) + p.place(placeOf(live.indexOf(s), live.length)) + fineness(live.length)
  const vw = p.within ** 2
  const vb = p.between ** 2
  // A time the session wrote beside a step says most about the odd long one. It counts by how well such times have held.
  const said = hints(l)
  // How far its guesses in this very list have been off, beyond what such guesses usually are.
  const off = done.filter(s => s.h).slice(-8).map(s => Math.log((s.b! - s.a!) / s.h!) - said.shift)
  const lean = off.length === 0 ? 0 : (off.length / (off.length + LEAN)) * at(up(off), 0.5)
  const blend = (s: Step) => {
    if (!s.h) return { m: 0, k: 0, sd: p.within }
    const k = vw / (vw + said.sd ** 2)
    return { m: Math.log(s.h) + said.shift + lean, k, sd: Math.sqrt(1 / (1 / vw + 1 / said.sd ** 2)) }
  }
  let sum = 0
  let weight = 0
  done.forEach((s, i) => {
    const r = Math.log(s.b! - s.a!) - expect(s)
    // A quick look-around says little about heavy work, so the first steps count for less.
    const w = 0.93 ** (done.length - 1 - i) * (placeOf(live.indexOf(s), live.length) === 1 && live.length >= 4 ? 0.35 : 1)
    const held = Math.max(-2 * p.within - 1, Math.min(2 * p.within + 1, r))
    sum += w * held
    weight += w
  })
  const paceVar = 1 / (weight / vw + 1 / vb)
  const pace = (sum / vw) * paceVar
  const paceSd = Math.sqrt(paceVar)

  const mean = open.map(expect)
  const own = open.map(blend)
  // A length the step states is the least it takes. The rest of it is small beside that.
  const stated = open.map(s => statedIn(s.text) * 1.05)
  const rnd = stream(steps.length * 7919 + open.length * 104729 + 17)
  const each: number[][] = open.map(() => [])
  const totals: number[] = []
  let longP = 0
  // A step that has run long already says this session is slower than its first steps looked.
  const running = open.findIndex(s => s.status === 'now')
  const gone = running < 0 ? 0 : Math.max(0, now - (open[running]!.a ?? now))
  const grid = Array.from({ length: 60 }, (_, d) => pace + paceSd * probit((d + 0.5) / 60))
  const odds = grid.map(u => (gone > 1000 ? 1 - phi((Math.log(gone) - mean[running]! - u) / p.within) + 1e-4 : 1))
  const mass = odds.reduce((s, v) => s + v, 0)
  let cell = 0
  let sofar = odds[0]!
  for (let d = 0; d < DRAWS; d++) {
    while (sofar < ((d + 0.5) / DRAWS) * mass && cell < 59) sofar += odds[++cell]!
    const u = grid[cell]!
    let t = 0
    open.forEach((s, i) => {
      const { k, sd } = own[i]!
      const m = (1 - k) * (mean[i]! + u) + k * own[i]!.m
      const spent = s.status === 'now' ? Math.max(0, now - (s.a ?? now)) : 0
      let left: number
      const least = stated[i]!
      if (least > 0) {
        const more = Math.exp(m + sd * probit(rnd()))
        left = Math.max(1000, k > 0 && Math.exp(own[i]!.m) > least ? more - spent : 0, least + 0.25 * more - spent)
      } else if (spent > 1000) {
        const passed = phi((Math.log(spent) - m) / sd)
        longP += passed / DRAWS
        left = Math.exp(m + sd * probit(Math.min(0.9999, passed + (1 - passed) * rnd()))) - spent
        // Far past anything seen before, what is left grows with what has gone by.
        left = Math.max(left, passed > 0.99 ? spent * 0.3 * rnd() : 1000)
      } else left = Math.exp(m + sd * probit(rnd()))
      each[i]!.push(left)
      t += left
    })
    totals.push(t)
  }
  const c = calibration(l)
  const out: Record<number, Range> = {}
  open.forEach((s, i) => (out[s.id] = adjust(spreadOf(each[i]!), { shift: c.shift, stretch: 1 }, 0.5)))
  const raw = spreadOf(totals)
  const sorted = up(totals)
  const mid = Math.log(Math.max(1000, raw.mid))
  return {
    basis: done.length > 0 ? 'session' : p.n >= 3 ? 'history' : 'guess',
    total: adjust(raw, c),
    raw,
    steps: out,
    finished: done.length,
    history: p.n,
    isRough: done.length + p.n / 5 < 2,
    isLong: open.some(s => s.status === 'now') && longP > 0.9,
    within: q => Math.exp(mid + c.shift + (Math.log(Math.max(1000, at(sorted, q))) - mid) * (c.n < 8 ? 1 : c.stretch)),
  }
}

/** What is left of something whose log length is around `m`, give or take `sd`, after `spent`. It never reaches zero. */
function rest(spent: number, m: number, sd: number): Range & { within: (q: number) => number } {
  const passed = spent > 1000 ? Math.min(0.9995, phi((Math.log(spent) - m) / sd)) : 0
  const left = (q: number) => Math.max(5000, passed > 0.99 ? spent * 0.3 * q : 0, Math.exp(m + sd * probit(passed + (1 - passed) * q)) - Math.max(0, spent))
  return { lo: left(0.1), mid: left(0.5), hi: left(0.9), within: left }
}
const REPLY0 = Math.log(5 * MIN)
const replyCache = new WeakMap<Learned, { mean: (k: number, w: number[]) => number; sd: number; n: number }>()
function replyPrior(l: Learned) {
  const hit = replyCache.get(l)
  if (hit) return hit
  const all = l.replies ?? []
  // Lengths learned before the words were kept still say how long your replies run.
  const y = all.length >= l.turns.length ? all.map(x => x.y) : l.turns
  const n = y.length
  const mu = (6 * REPLY0 + y.reduce((s, v) => s + v, 0)) / (6 + n)
  const near = (k: number, w: number[]) => {
    let top = 6 * mu
    let low = 6
    for (const x of all) {
      const shared = w.length ? x.w.filter(v => w.includes(v)).length / Math.sqrt(w.length * Math.max(1, x.w.length)) : 0
      const g = 2 * shared * shared + (x.k === k ? 0.15 : 0)
      top += g * x.y
      low += g
    }
    return top / low
  }
  const p = { mean: near, sd: Math.sqrt((8 * 1.2 ** 2 + y.reduce((s, v) => s + (v - mu) ** 2, 0)) / (8 + n)), n }
  replyCache.set(l, p)
  return p
}

/** Time left in a reply with no step list, from how long replies to similar requests ran. */
export function estimateTurn(spent: number, l: Learned, asked: Asked = { k: -1, w: [] }): Estimate {
  // A message whose length was not noted is timed by its words alone.
  const t = asked.n === undefined ? undefined : talkPrior(l, REPLY0)
  const own = replyPrior(l)
  const n = t?.n ?? own.n
  const { within, ...total } = rest(spent, t ? t.mean(asked) : own.mean(asked.k, asked.w), t?.sd ?? own.sd)
  return { basis: n >= 3 ? 'turns' : 'guess', steps: {}, finished: 0, history: n, isRough: n < 12, isLong: false, total, within }
}

/** Every step is ticked and the reply still runs: the checks and the last words. */
export function estimateTail(since: number, finished: number): Estimate {
  const { within, ...total } = rest(since, Math.log(1.2 * MIN), 1); return { basis: 'tail', steps: {}, finished, history: 0, isRough: true, isLong: false, total, within }
}

// ---- learning ----

/** Adds a session's newly finished steps. */
export function learnSteps(l: Learned, steps: Step[], group: number, all: Step[] = steps): Learned {
  const list = all.filter(s => s.status !== 'skip')
  const fresh = steps.filter(isMeasured).map(s => ({ k: kindOf(s.text), w: wordsOf(s.text), y: Math.log(s.b! - s.a!), g: group, p: placeOf(Math.max(0, list.findIndex(x => x.id === s.id)), list.length), n: list.length, ...(s.h ? { h: Math.log(s.h) } : {}) }))
  return fresh.length === 0 ? l : { ...l, steps: [...l.steps, ...fresh].slice(-KEEP) }
}
export function learnTurn(l: Learned, ms: number, asked = ''): Learned {
  if (ms < 3000) return l
  const y = Math.log(ms)
  return { ...l, turns: [...l.turns, y].slice(-300), replies: [...(l.replies ?? []), { k: kindOf(asked), w: wordsOf(asked), y, g: 0 }].slice(-300) }
}
const JOB0 = Math.log(8 * MIN)
/** How long a background job lasts: as the session says, or as long as the same command took before, or a common length. */
export function jobLength(what: string, l: Learned, said?: number): { ms: number; from: 'said' | 'before' | 'guess' } {
  const w = wordsOf(what)
  const near = (l.jobs ?? []).map(x => ({ y: x.y, like: x.w.filter(v => w.includes(v)).length / Math.max(1, Math.sqrt(w.length * x.w.length)) })).filter(x => x.like >= 0.6)
  if (said) return { ms: said, from: 'said' }
  if (near.length > 0) return { ms: Math.exp(near.reduce((a, x) => a + x.like * x.y, 0) / near.reduce((a, x) => a + x.like, 0)), from: 'before' }
  const all = (l.jobs ?? []).map(x => x.y)
  return { ms: Math.exp((4 * JOB0 + all.reduce((a, v) => a + v, 0)) / (4 + all.length)), from: 'guess' }
}
export const learnJob = (l: Learned, what: string, ms: number): Learned => (ms < 5000 ? l : { ...l, jobs: [...(l.jobs ?? []), { k: kindOf(what), w: wordsOf(what), y: Math.log(ms), g: 0 }].slice(-120) })

const UNIT: Record<string, number> = { s: 1000, m: MIN, h: 60 * MIN }
/** The longest time a text gives for something that runs or is waited for, such as "about 70 minutes". */
export function statedTime(text: string): number | undefined {
  let best: number | undefined
  for (const line of text.split(/(?<=[.!?:;])\s+|\n+/)) {
    if (!/\b(run|runs|running|under way|takes?|wait\w*|finish\w*|background|until|eta|left|remain\w*|expect\w*|test\w*|build\w*)\b/i.test(line) || /\b(took|ago|after|earlier|every\s+(?:few\s+|other\s+)?(?:\d|min|hour|sec)|timeout)/i.test(line)) continue
    for (const m of line.matchAll(/(\d+(?:\.\d+)?)(?:\s*(?:-|to|–)\s*(\d+(?:\.\d+)?))?[\s-]*(s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?)\b/gi)) {
      const ms = Number(m[2] ?? m[1]) * UNIT[m[3]![0]!.toLowerCase()]!
      if (ms >= 60_000 && ms <= 24 * 60 * MIN) best = Math.max(best ?? 0, ms)
    }
  }
  return best
}

export type Guess = { at: number; raw: Range; shown: Range }
/** Scores the predictions made along the way, once the whole list is finished. */
export function learnPlan(l: Learned, guesses: Guess[], end: number, first: number, count: number): Learned {
  const scores = guesses
    .filter(g => end - g.at > 5000)
    .map((g): Score => {
      const real = end - g.at
      return {
        c: Math.log(real / g.raw.mid),
        s: Math.max(0.05, Math.log(g.raw.hi / g.raw.lo) / 2 / 1.2816),
        e: Math.log(real / g.shown.mid),
        h: real <= g.shown.mid ? 1 : 0,
      }
    })
  return {
    ...l,
    scores: [...l.scores, ...scores].slice(-200),
    first: l.first + first,
    added: l.added + Math.max(0, count - first),
  }
}
/** Measured on your own finished lists: typical error as a factor, and how often it was done by the time shown. */
export function record(l: Learned): { factor: number; held: number; n: number } | undefined {
  const n = l.scores.length
  if (n < 8) return undefined
  return {
    n,
    factor: Math.exp(at(up(l.scores.map(x => Math.abs(x.e))), 0.5)),
    held: l.scores.reduce((a, x) => a + x.h, 0) / n,
  }
}

/** When the last of several sessions running side by side finishes. */
export function lastOf(all: Range[]): Range | undefined {
  if (all.length === 0) return undefined
  const rnd = stream(all.length * 31 + 5)
  const v: number[] = []
  for (let d = 0; d < DRAWS; d++) {
    let m = 0
    for (const r of all) {
      const z = probit(rnd())
      const side = z < 0 ? Math.log(r.mid / r.lo) : Math.log(r.hi / r.mid)
      m = Math.max(m, r.mid * Math.exp((z / 1.2816) * side))
    }
    v.push(m)
  }
  return spreadOf(v)
}
