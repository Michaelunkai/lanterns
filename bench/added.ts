// How far off an added demand's time is, on SYNTHETIC work: the figure at the key press, which knows
// only the words, and the one from its planned steps. The plan here names the steps that are then
// really done, or misses one or two of them; a real plan can be further off than that.
import { emptyLearned, learnSteps, learnTurn, type Learned, type Step } from '../hooks/estimate'
import { firstFigure, timePlan } from '../hooks/demand'
import { user } from './clock'
const med = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s[s.length >> 1]! }
type Row = { nth: number; real: number; first: number; plan: number; short: number }
const rows: Row[] = []
for (let u = 101; u <= 160; u++) {
  let l: Learned = emptyLearned()
  user(u, 'even', 30).forEach((s, nth) => {
    // The last one to six steps of each session were added to it in the middle of the work.
    const k = 1 + ((u * 7 + nth * 3) % 6), n = Math.max(2, s.steps.length - k)
    const extra = s.steps.slice(n)
    let t = 0
    const live: Step[] = s.steps.slice(0, n).map((x, i) => { const a = t; if (i < n / 2) t += x.ms; return i < n / 2 ? { id: i + 1, text: x.text, status: 'done', a, b: t } : { id: i + 1, text: x.text, status: 'todo' } })
    if (extra.length > 0) {
      const sum = (names: string[]) => timePlan(names, live, t, l).reduce((a, x) => a + x.ms, 0)
      const plan = sum(extra.map(x => x.text))
      const cut = extra.length > 2 ? extra.slice(0, -1 - (nth % 2)) : extra
      rows.push({ nth, real: extra.reduce((a, x) => a + x.ms, 0), first: firstFigure(extra.map(x => x.text).join(' and '), l), plan, short: sum(cut.map(x => x.text)) })
      l = { ...l, asks: [...(l.asks ?? []), Math.log(plan)].slice(-12) }
    }
    let q = 0
    const done = s.steps.map((x, i): Step => { const a = q; q += x.ms; return { id: i + 1, text: x.text, status: 'done', a, b: q } })
    l = learnTurn(learnSteps(l, done, nth + 1), q, s.steps[0]!.text)
  })
}
const say = (name: string, r: Row[]) => {
  const x = (g: (r: Row) => number) => 'x' + Math.exp(med(r.map(r => Math.abs(Math.log(g(r) / r.real))))).toFixed(2)
  const m = (g: (r: Row) => number) => (med(r.map(r => Math.abs(g(r) - r.real))) / 60_000).toFixed(1) + ' min'
  console.log(name.padEnd(22), `at the press off ${x(r => r.first)}, ${m(r => r.first)} | planned off ${x(r => r.plan)}, ${m(r => r.plan)} | plan short of a step or two off ${x(r => r.short)} | n ${r.length}`)
}
say('very first session', rows.filter(r => r.nth === 0))
say('sessions 2 to 10', rows.filter(r => r.nth > 0 && r.nth < 10))
say('after 10 sessions', rows.filter(r => r.nth >= 10))
