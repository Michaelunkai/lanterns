// The countdown on SYNTHETIC sessions: what a person watching a card would see, sampled every
// five seconds. Fails when a number rises without added work, or a minute passes without a drop
// outside the running-over state. The work is made by a generator that is not the engine's model.
import { emptyLearned, estimate, learnPlan, learnSteps, type Guess, type Learned, type Step } from '../hooks/estimate'
import { ENOUGH, leftOf, nextList, type Due } from '../hooks/due'
import { ticked } from '../hooks/plan'
import { count } from '../hooks/words'

const VERBS: [string, number][] = [['Read', -0.7], ['Investigate', -0.2], ['Design', -0.1], ['Implement', 0.8], ['Fix', 0.4], ['Test', 0.3], ['Build', 0.2], ['Commit', -1.1], ['Document', -0.4], ['Refactor', 0.6]]
const NOUNS = 'panel engine parser login cache schema menu shortcut installer relay updater queue player index search sync theme api worker backup'.split(' ')
function rng(seed: number) { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; let t = s ^ (s >>> 13); t = Math.imul(t, 1540483477); return ((t ^ (t >>> 15)) >>> 0) / 4294967296 } }
/** `even`: early steps are like the rest. `light`: the first third only looks around, and says little about what follows. */
/** `real`: the shape of real use. Many small steps, some ticked together, and now and then one that runs for many minutes or an hour. */
type Shape = 'even' | 'light' | 'fine' | 'real'
export function user(seed: number, shape: Shape, sessions = 30) {
  const r = rng(seed * 7717 + 3)
  const z = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(6.28318 * r())
  const t4 = () => z() / Math.sqrt((z() ** 2 + z() ** 2 + z() ** 2 + z() ** 2) / 4) / 1.41
  const base = Math.log(60_000 * (2 + 5 * r())) - (shape === 'fine' ? 0.9 : 0)
  const verb = new Map(VERBS.map(([v, e]) => [v, e + 0.3 * z()]))
  const noun = new Map(NOUNS.map(n => [n, 0.3 * z()]))
  if (shape === 'real') return Array.from({ length: sessions }, () => {
    const n = 8 + Math.floor(r() * 22)
    const pace = 0.45 * z()
    const extra = r() < 0.25 ? 1 + Math.floor(r() * 3) : 0
    const steps = Array.from({ length: n + extra }, (_, i) => {
      // Whether a step is heavy shows in its words only some of the time.
      const x = r() + (i < n / 4 ? 0.12 : -0.04)
      const isHeavy = x < 0.07, isMid = !isHeavy && x < 0.42
      const [v] = isHeavy && r() < 0.6 ? (r() < 0.6 ? ['Test'] : ['Build']) : VERBS[Math.floor(r() * VERBS.length)]!
      const w = NOUNS[Math.floor(r() * NOUNS.length)]!
      const ms = isHeavy ? 60_000 * Math.exp(Math.log(8) + r() * Math.log(9)) : 60_000 * Math.exp((isMid ? 1 : -0.7) + pace + 0.4 * verb.get(v as string)! + 0.7 * z())
      return { text: `${v} the ${w}`, ms: Math.max(4000, ms), isWith: !isHeavy && i > 0 && r() < 0.2, isLate: false }
    })
    // Ticked together with the one before: its own time went into that one.
    steps.forEach((x, i) => { if (x.isWith) { steps[i - 1]!.ms += x.ms * 0.6; x.ms = 0 } })
    // In some sessions the work of a few steps is done first and then ticked off, a few seconds apart.
    if (r() < 0.45) for (let i = 0; i < steps.length;) {
      const k = Math.min(steps.length - i, 2 + Math.floor(r() * 4))
      const all = steps.slice(i, i + k).reduce((a, x) => a + x.ms, 0)
      steps.slice(i, i + k).forEach((x, j) => { x.ms = j === 0 ? Math.max(4000, all - 6000 * (k - 1)) : 3000 + 5000 * r(); x.isLate = j > 0 })
      i += k
    }
    return { steps, first: n, grow: 1 + Math.floor(r() * n), close: 15_000 + 60_000 * r() }
  })
  return Array.from({ length: sessions }, () => {
    const n = shape === 'fine' ? 14 + Math.floor(r() * 26) : 3 + Math.floor(r() * 10)
    let pace = 0.6 * z()
    const extra = r() < 0.3 ? 1 + Math.floor(r() * 3) : 0
    const steps = Array.from({ length: n + extra }, (_, i) => {
      const [v] = VERBS[Math.floor(r() * VERBS.length)]!
      const w = NOUNS[Math.floor(r() * NOUNS.length)]!
      pace += 0.12 * z()
      const look = shape === 'light' && i < n / 3 ? -1.6 : 0
      return { text: `${v} the ${w}`, ms: Math.max(4000, Math.exp(base + verb.get(v)! + noun.get(w)! + pace + look + (r() < 0.05 ? 1.2 : 0) + 0.6 * t4())) }
    })
    return { steps, first: n, grow: 1 + Math.floor(r() * n), close: 15_000 + 60_000 * r() }
  })
}
const med = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1]! : NaN }
const pct = (v: number) => (100 * v).toFixed(0) + '%'
type Out = { late: number; steps: number; nth: number; startX: number; midX: number; isOver: boolean; over: number; early: number; all: number; rises: number; stuck: number; low: number }
export function watch(l: Learned, s: ReturnType<typeof user>[number], nth: number): { out: Out; l: Learned } {
  const live: Step[] = s.steps.slice(0, s.first).map((x, i) => ({ id: i + 1, text: x.text, status: i === 0 ? 'now' : 'todo', a: i === 0 ? 0 : undefined }))
  const real = s.steps.reduce((a, x) => a + x.ms, 0) + s.close
  let t = 0
  let d: Due | undefined
  let low = 0, late = 0, rises = 0, stuck = 0, over = 0, seen = Infinity, seenAt = 0, startX = 0, midX = 0
  let shown: Record<number, number> = {}
  const guesses: Guess[] = []
  const plan = (before: Step[]) => {
    const e = estimate(live, t, l)
    const isMore = live.length > before.length && before.length > 0
    const old = d
    d = nextList(d, before, live, e, t)
    if (e.total && e.raw) guesses.push({ at: t, raw: e.raw, shown: { ...e.total, mid: leftOf(d, t).total } })
    // Added work is the one thing that may raise a number, and the card has to say so.
    if (isMore) { if (d.plus === old?.plus) rises++; seen = Infinity; shown = {} }
  }
  const look = () => {
    const at = leftOf(d!, t)
    const m = count(at.total)
    if (m > seen) rises++
    if (m < seen) { seen = m; seenAt = t } else if (at.isHeld) seenAt = t
    else if (!at.isOver && m > 1 && t - seenAt > 65_000) stuck++
    if (at.isOver) over += 5000
    // In no state is the total less than the steps it is made of.
    if (Object.values(at.steps).reduce((a, v) => a + v, 0) > at.total + 1 || (at.isOver && live.some(q => q.status === 'todo'))) low++
    for (const [id, ms] of Object.entries(at.steps)) { if (count(ms) > (shown[Number(id)] ?? Infinity)) rises++; shown[Number(id)] = count(ms) }
    if (startX === 0) startX = at.total / real
    if (midX === 0 && t > real / 2) midX = Math.max(30_000, at.total) / (real - t)
  }
  plan([])
  s.steps.forEach((x, i) => {
    const end = t + x.ms
    for (; t < end; t = Math.min(end, t + 5000)) look()
    if (leftOf(d!, t).isStepOver && x.ms > 0) late++
    const before = live.map(q => ({ ...q }))
    live[i] = { ...live[i]!, status: 'done', b: t }
    const got = ticked(before, live, t, x.ms === 0 || (x as { isLate?: boolean }).isLate ? 0 : 3)
    live.splice(0, live.length, ...got)
    if (live[i + 1]) live[i + 1] = { ...live[i + 1]!, status: 'now', a: t }
    plan(before)
    if (i + 1 >= s.grow && live.length < s.steps.length) {
      const was = live.map(q => ({ ...q }))
      s.steps.slice(s.first).forEach((y, j) => live.push({ id: s.first + j + 1, text: y.text, status: 'todo' }))
      if (!live.some(q => q.status === 'now')) { const n = live.findIndex(q => q.status === 'todo'); live[n] = { ...live[n]!, status: 'now', a: t } }
      plan(was)
    }
  })
  for (const end = t + s.close; t < end; t = Math.min(end, t + 5000)) look()
  const at = leftOf(d!, t)
  return { out: { late, steps: s.steps.length, nth, startX, midX, isOver: at.isOver, over, early: at.total, all: real, rises, stuck, low }, l: learnPlan(learnSteps(l, live, nth + 1), guesses, t, s.first, live.length) }
}
export function clocks(from: number, to: number, shape: Shape): Out[] {
  const out: Out[] = []
  for (let u = from; u <= to; u++) {
    let l = emptyLearned()
    user(u, shape).forEach((s, i) => { const r = watch(l, s, i); out.push(r.out); l = r.l })
  }
  return out
}
const line = (name: string, v: Out[]) => console.log(name.padEnd(30), `start off x${Math.exp(med(v.map(o => Math.abs(Math.log(o.startX))))).toFixed(2)} (typically shows ${med(v.map(o => o.startX)).toFixed(2)} of the real time)`, `| middle off x${Math.exp(med(v.map(o => Math.abs(Math.log(o.midX))))).toFixed(2)}`,
  `| ran over ${pct(v.filter(o => o.isOver).length / v.length)}, then for ${pct(med(v.filter(o => o.isOver).map(o => o.over / o.all)))} of the job`, `| done before the clock ${pct(v.filter(o => !o.isOver).length / v.length)}, with ${(med(v.filter(o => !o.isOver).map(o => o.early)) / 60_000).toFixed(1)} min (${pct(med(v.filter(o => !o.isOver).map(o => o.early / o.all)))}) left on it`, `| steps past their time ${pct(v.reduce((s, o) => s + o.late, 0) / v.reduce((s, o) => s + o.steps, 0))} | rises ${v.reduce((s, o) => s + o.rises, 0)}, stuck minutes ${v.reduce((s, o) => s + o.stuck, 0)}, below its steps ${v.reduce((s, o) => s + o.low, 0)}, n ${v.length}`)
if (import.meta.main) {
  const users = process.argv[2] === 'tune' ? [1, 20] : [101, 160]
  console.log('the clock is set so that this share should be enough:', JSON.stringify(ENOUGH))
  for (const [name, shape] of [['typical lists', 'even'], ['quick first steps, then heavy', 'light'], ['finely cut lists', 'fine'], ['the shape of real use', 'real']] as const) {
    const v = clocks(users[0]!, users[1]!, shape)
    line(name, v)
    line('  first session', v.filter(o => o.nth === 0))
    line('  after 10 sessions', v.filter(o => o.nth >= 10))
  }
}
