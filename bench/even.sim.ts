// Time left falls evenly: an overrunning step does not stop it, and a batch of ticks does not drop it in one moment.
import { expect, test } from 'bun:test'
import { even, forgetShown, truthOf, walked } from '../hooks/even'
import { floored, leftOf, type Due } from '../hooks/due'
import { paceOf, type Step } from '../hooks/estimate'
import { World } from './world'
const MIN = 60_000
/** Draws every five seconds and keeps what stood there. */
function play(target: (t: number) => number, minutes: number, n = (_: number) => 5) {
  forgetShown(); const out: number[] = []
  for (let t = 0; t <= minutes * MIN; t += 5000) { const end = t + target(t); const d: Due = { kind: 'list', basis: 'history', isRough: false, finished: 3, history: 99, end, todo: {}, close: 0, keep: 0, lo: end, hi: end, ...(n(t) > 5 ? { plus: { ms: 25 * MIN, n: 4, at: 0, why: 'steps' as const } } : {}) }; out.push(leftOf(even('a', d, t, n(t)), t).total) }
  return out
}
const perMin = (l: number[]) => l.slice(12).map((x, i) => (l[i]! - x) / MIN)
test('on plan it is the plain countdown', () => { const l = play(t => 20 * MIN - t, 15); expect(perMin(l).every(x => Math.abs(x - 1) < 0.02)).toBe(true) })
test('as on 2027-01-01: 20 min, stands at 20 for five minutes, then 6 at once; shown, it falls all the time and never jumps', () => {
  const l = play(t => (t < 6 * MIN ? 20 * MIN : Math.max(0, 6 * MIN - (t - 6 * MIN))), 12), f = perMin(l)
  for (let i = 1; i < l.length; i++) expect(l[i]!).toBeLessThanOrEqual(l[i - 1]!)
  expect(Math.min(...f)).toBeGreaterThan(0.5); expect(Math.max(...l.slice(1).map((x, i) => l[i]! - x))).toBeLessThan(1.3 * MIN)
  // Three minutes after the ticks it says what is true.
  expect(Math.abs(l[9 * 12]! - 3 * MIN)).toBeLessThan(1.1 * MIN)
})
test('behind plan for an hour: it slows down and never claims to be nearly done', () => { const l = play(() => 60 * MIN, 60); expect(l.at(-1)!).toBeGreaterThan(18 * MIN); expect(l[120]!).toBeLessThan(51 * MIN) })
test('added steps lift it at once', () => { const l = play(t => (t < 5 * MIN ? 20 * MIN - t : 45 * MIN - t), 6, t => (t < 5 * MIN ? 5 : 9)); expect(l[60]! - l[59]!).toBeGreaterThan(24 * MIN) })
test('a guess counts as what such guesses have really meant', () => {
  const s = Array.from({ length: 200 }, (_, i) => { const g = (1 + (i % 20)) * MIN; return { h: Math.log(g), y: Math.log(g * 0.3) } }), f = truthOf(s)
  expect(f(10 * MIN) / MIN).toBeCloseTo(3, 0); expect(f(20 * MIN)).toBeGreaterThan(f(10 * MIN)); expect(truthOf(s.slice(0, 10))(10 * MIN)).toBe(10 * MIN)
  const steps = [{ id: 1, text: 'a', status: 'todo', h: 10 * MIN }, { id: 2, text: 'b', status: 'todo', h: 10 * MIN }] as Step[]
  const d: Due = { kind: 'list', basis: 'history', isRough: false, finished: 0, history: 9, end: 1000, todo: { 1: 500, 2: 500 }, close: 0, lo: 0, hi: 0 }
  expect(leftOf(floored(d, steps, 0, f), 0).total / MIN).toBeCloseTo(6, 0)
})
test('it only ever walks', () => { expect(walked(20 * MIN, 5 * MIN, 5000)).toBeGreaterThan(18.5 * MIN); expect(walked(10 * MIN, 10 * MIN, 0)).toBe(10 * MIN) })
test('a list made from your words gives way to the real one: its figures go too, and nothing counts as added', async () => {
  const w = new World(); await w.boot('panel'); const a = await w.boot('a')
  void a.say('Make the title blue and check that it is', 1e9, undefined, true); await w.advance(1500)
  expect(w.val('s:a').steps.every((s: any) => s.isGuess)).toBe(true)
  const todos = Array.from({ length: 8 }, (_, i) => ({ content: `Part ${i + 1} (~1 min)`, status: i === 0 ? 'in_progress' : 'pending' }))
  await a.tool('TodoWrite', { todos }); await w.advance(1500)
  const b = w.val('s:a'); expect(b.steps.length).toBe(8); expect(b.due.plus?.why).not.toBe('steps'); expect(b.shown.total).toBeLessThan(15.5 * MIN)
  await a.tool('TodoWrite', { todos: todos.map((x, i) => ({ ...x, status: i === 0 ? 'completed' : i === 1 ? 'in_progress' : 'pending' })) }); await w.advance(1500)
  expect(w.val('s:a').shown.total).toBeLessThan(15.5 * MIN)
})
test('as on 2027-01-01: 608 open steps read 1 h 39 min while they needed 6 h 35 min: put right within half a minute, once, with its reason', () => {
  forgetShown(); const H = 60 * MIN, out: number[] = []; let why = ''
  for (let t = 0; t <= 60 * MIN; t += 5000) {
    const need = t < 60_000 ? 1.7 * H : 6.6 * H, end = t + need, d: Due = { kind: 'list', basis: 'session', isRough: false, finished: 7, history: 500, end, todo: { 1: need - 60_000 }, close: 0, keep: 0, lo: end, hi: end }
    const e = even('a', d, t, 608); out.push(leftOf(e, t).total); if (e.plus && t === 2 * MIN) why = e.plus.why
  }
  expect(out[18]! / H).toBeGreaterThan(6.4); expect(why).toBe('long')
  // It rises that one time, and then never stands under four fifths of what the steps need.
  expect(out.slice(1).filter((x, i) => x > out[i]! + 1000).length).toBe(1); expect(Math.min(...out.slice(18))).toBeGreaterThan(0.79 * 6.6 * H)
})
test('a short swing of the estimate lifts nothing', () => { const l = play(t => (t > 5 * MIN && t < 5 * MIN + 15_000 ? 60 * MIN : 20 * MIN - t), 12); for (let i = 1; i < l.length; i++) expect(l[i]!).toBeLessThanOrEqual(l[i - 1]! + 1) })
test('a peak of the estimate while it is being put right is not taken: the least of that time is', () => {
  const H = 60 * MIN, l = play(t => (t < 60_000 ? 2 * H : t > 70_000 && t < 90_000 ? 11 * H : 5 * H), 4); expect(Math.max(...l) / H).toBeLessThan(5.1); expect(l.at(-1)! / H).toBeGreaterThan(4.5)
})
test('600 steps ahead: three long ones among the last eight do not double the pace', () => {
  const S = (i: number, ms: number): Step => ({ id: i, text: 'Step ' + i, status: 'done', a: i * 1e7, b: i * 1e7 + ms }), ahead = Array.from({ length: 600 }, (_, i) => ({ id: 1000 + i, text: 'Later ' + i, status: 'todo' }) as Step)
  const calm = Array.from({ length: 40 }, (_, i) => S(i, 30_000)), loud = calm.map((s, i) => (i > 34 ? S(i, 600_000) : s)); const of = (l: Step[]) => paceOf([...l, ...ahead])!.of(ahead[0]!)
  expect(of(loud) / of(calm)).toBeLessThan(1.3)
})
