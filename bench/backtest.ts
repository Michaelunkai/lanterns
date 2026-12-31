// Back-test on SYNTHETIC sessions (no real transcripts were at hand).
// The generator is not the engine's own model: heavy tails, pace that drifts inside a
// session, steps that stall, lists that grow, batch tick-offs. Constants were chosen on
// users 1-20; the figures printed are for users 101-160, which were never tuned on.
import { emptyLearned, estimate, isMeasured, kindOf, learnPlan, learnSteps, estimateTurn, learnTurn, wordsOf, type Guess, type Learned, type Step } from '../hooks/estimate'

const VERBS: [string, number][] = [['Read', -0.7], ['Investigate', -0.2], ['Design', -0.1], ['Implement', 0.8], ['Fix', 0.4], ['Test', 0.3], ['Build', 0.2], ['Commit', -1.1], ['Document', -0.4], ['Refactor', 0.6]]
const NOUNS = 'panel engine parser login cache schema menu shortcut installer relay updater queue player index search sync theme api worker backup'.split(' ')
function rng(seed: number) { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; let t = s ^ (s >>> 13); t = Math.imul(t, 1540483477); return ((t ^ (t >>> 15)) >>> 0) / 4294967296 } }
function user(seed: number, noise: number, sessions = 45) {
  const r = rng(seed * 7717 + 3)
  const z = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(6.28318 * r())
  const t4 = () => z() / Math.sqrt((z() ** 2 + z() ** 2 + z() ** 2 + z() ** 2) / 4) / 1.41
  const base = Math.log(60_000 * (2 + 5 * r()))
  const verb = new Map(VERBS.map(([v, e]) => [v, e + 0.3 * z()]))
  const noun = new Map(NOUNS.map(n => [n, 0.3 * z()]))
  return Array.from({ length: sessions }, () => {
    const n = 3 + Math.floor(r() * 9)
    let pace = 0.6 * z()
    const extra = r() < 0.35 ? 1 + Math.floor(r() * 3) : 0
    const steps = Array.from({ length: n + extra }, () => {
      const [v] = VERBS[Math.floor(r() * VERBS.length)]!
      const w = NOUNS[Math.floor(r() * NOUNS.length)]!
      pace += 0.12 * z()
      const stall = r() < 0.05 ? 1.2 : 0
      return { text: `${v} the ${w}`, ms: Math.max(4000, Math.exp(base + verb.get(v)! + noun.get(w)! + pace + stall + noise * t4())), batch: r() < 0.08 }
    })
    return { steps, first: n, grow: 1 + Math.floor(r() * n) }
  })
}
type Row = { real: number; ours?: { lo: number; mid: number; hi: number }; mean?: number; median?: number; hist?: number }
const med = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1]! : NaN }
function run(seed: number, noise: number) {
  let l: Learned = emptyLearned()
  const rows: (Row & { nth: number; frac: number; isStart: boolean })[] = []
  user(seed, noise).forEach((s, si) => {
    let now = 0
    const live: Step[] = s.steps.slice(0, s.first).map((x, i) => ({ id: i + 1, text: x.text, status: 'todo' }))
    const all = s.steps.reduce((a, x) => a + x.ms, 0)
    const guesses: Guess[] = []
    s.steps.forEach((x, i) => {
      if (i >= s.grow && live.length < s.steps.length) s.steps.slice(s.first).forEach((y, j) => live.push({ id: s.first + j + 1, text: y.text, status: 'todo' }))
      live[i] = { ...live[i]!, status: 'now', a: now }
      for (const f of [0, 0.5]) {
        const t = now + f * x.ms
        const e = estimate(live, t, l)
        const d = live.filter(isMeasured).map(q => q.b! - q.a!)
        const left = live.length - i
        const spent = t - now
        const sub = (m: number) => Math.max(m - spent, m * 0.1) + m * (left - 1)
        const hist = l.steps.length >= 3 ? med(l.steps.map(q => Math.exp(q.y))) : undefined
        rows.push({ nth: si, frac: t / all, isStart: i === 0 && f === 0, real: all - t, ours: e.total, mean: d.length ? sub(d.reduce((a, b) => a + b, 0) / d.length) : undefined, median: d.length ? sub(med(d)) : undefined, hist: hist ? sub(hist) : undefined })
        if (e.total) guesses.push({ at: t, raw: e.raw!, shown: e.total })
      }
      now += x.ms
      live[i] = { ...live[i]!, status: 'done', b: now, isBatch: x.batch }
    })
    l = learnPlan(learnSteps(l, live, si + 1), guesses, now, s.first, live.length)
  })
  return rows
}
const users = process.argv[2] === 'tune' ? [1, 20] : [101, 160]
const pct = (v: number) => (100 * v).toFixed(0) + '%'
const report = (name: string, rows: ReturnType<typeof run>) => {
  // Same moments for every method: only where all of them give a number.
  const same = rows.filter(r => r.ours && r.mean && r.median && r.hist)
  const f = (g: (r: Row) => number) => Math.exp(med(same.map(r => Math.abs(Math.log(g(r) / r.real)))))
  const held = rows.filter(r => r.ours)
  console.log(name.padEnd(26), 'ours x' + f(r => r.ours!.mid).toFixed(2), '| median step x' + f(r => r.median!).toFixed(2), '| average step x' + f(r => r.mean!).toFixed(2), '| history median x' + f(r => r.hist!).toFixed(2),
    '| range held', pct(held.filter(r => r.real >= r.ours!.lo && r.real <= r.ours!.hi).length / held.length), '| hi/lo x' + med(held.map(r => r.ours!.hi / r.ours!.lo)).toFixed(1), '| n', same.length, '| no number', pct(1 - held.length / rows.length))
}
for (const [name, noise] of [['steady work', 0.35], ['typical work', 0.6], ['erratic work', 0.95]] as const) {
  const rows: ReturnType<typeof run> = []
  for (let u = users[0]!; u <= users[1]!; u++) rows.push(...run(u, noise))
  report(name, rows)
  if (name === 'typical work') {
    report('  first 5 sessions', rows.filter(r => r.nth < 5))
    report('  after 20 sessions', rows.filter(r => r.nth >= 20))
    report('  last third of the work', rows.filter(r => r.frac > 0.67))
  }
}

// How far off at each point of a list: every moment counts, also before the first finished step.
const off = (rows: { real: number; ours?: { lo: number; mid: number; hi: number } }[]) =>
  `off x${Math.exp(med(rows.map(r => Math.abs(Math.log(r.ours!.mid / r.real))))).toFixed(2)}, by ${(med(rows.map(r => Math.abs(r.ours!.mid - r.real))) / 60_000).toFixed(1)} min, range held ${pct(rows.filter(r => r.real >= r.ours!.lo && r.real <= r.ours!.hi).length / rows.length)}, n ${rows.length}`
const typical: ReturnType<typeof run> = []
for (let u = users[0]!; u <= users[1]!; u++) typical.push(...run(u, 0.6))
console.log('\nlists, typical work, by moment (every moment has a number: ' + typical.every(r => r.ours) + ')')
for (const [name, is] of [['very first session', (n: number) => n === 0], ['after 20 sessions', (n: number) => n >= 20]] as const) {
  const mine = typical.filter(r => is(r.nth))
  console.log(name.padEnd(22), 'start:', off(mine.filter(r => r.isStart)), '| middle:', off(mine.filter(r => r.frac > 0.35 && r.frac < 0.65)), '| last tenth:', off(mine.filter(r => r.frac > 0.9)))
}
// Replies with no step list: length depends on what was asked, with heavy tails.
type Reply = { nth: number; at: string; real: number; ours: { lo: number; mid: number; hi: number }; plain: number }
const replies: Reply[] = []
for (let u = users[0]!; u <= users[1]!; u++) {
  const r = rng(u * 911 + 5)
  const z = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(6.28318 * r())
  const base = Math.log(60_000 * (1.5 + 7 * r()))
  const noun = new Map(NOUNS.map(n => [n, 0.4 * z()]))
  let l = emptyLearned()
  for (let i = 0; i < 80; i++) {
    const [v, e] = VERBS[Math.floor(r() * VERBS.length)]!
    const w = NOUNS[Math.floor(r() * NOUNS.length)]!
    const asked = `${v} the ${w} please`
    const ms = Math.max(5000, Math.exp(base + e + noun.get(w)! + 0.8 * z() + (r() < 0.06 ? 1.3 : 0)))
    const avg = l.turns.length ? l.turns.reduce((a, y) => a + Math.exp(y), 0) / l.turns.length : 5 * 60_000
    for (const [at, f] of [['start', 0], ['middle', 0.5], ['last tenth', 0.92]] as const)
      replies.push({ nth: i, at, real: ms * (1 - f), ours: estimateTurn(ms * f, l, { k: kindOf(asked), w: wordsOf(asked) }).total!, plain: Math.max(avg - ms * f, avg * 0.1) })
    l = learnTurn(l, ms, asked)
  }
}
console.log('\nreplies with no step list')
for (const [name, is] of [['first three replies', (n: number) => n < 3], ['after 20 replies', (n: number) => n >= 20]] as const)
  console.log(name.padEnd(22), (['start', 'middle', 'last tenth'] as const).map(at => { const v = replies.filter(r => r.at === at && is(r.nth)); return `${at}: ${off(v)} (average reply x${Math.exp(med(v.map(r => Math.abs(Math.log(r.plain / r.real))))).toFixed(2)})` }).join(' | '))
