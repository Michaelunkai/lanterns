// The limits at the top of the panel: which figure counts, how soon a change shows in every open panel, and what a refusal does.
import { expect, test } from 'bun:test'
import { merged, type Limit } from '../hooks/limits'
import { World } from './world'

const iso = (t: number) => new Date(t).toISOString()
const weekly = (w: World, pct: () => number, resets = w.now + 4e8) => () => [{ label: 'Weekly · all models', percentUsed: pct(), resetsAt: iso(resets), resetsIn: '4d 5h' }, { label: 'Weekly · Other', percentUsed: 12, resetsAt: iso(resets) }]
const busy = async (w: World, id: string) => { const p = await w.boot(id); void p.say('Go'); await w.advance(1000); await p.tool('TodoWrite', { todos: [{ content: 'Do it', status: 'in_progress' }, { content: 'Then this', status: 'pending' }] }); return p }

test('the app shows a point more than the answers carry: the app\'s figure stands, and an answer never takes it back', async () => {
  const w = new World(); const resets = w.now + 4e8; w.usage = weekly(w, () => 26, resets)
  const panel = await w.boot('panel'); const a = await busy(w, 'a'); a.limits = [{ kind: 'seven_day', percentUsed: 25, resetsAt: iso(resets) }]
  await w.advance(3000); expect(await panel.text()).toContain('26% used, 74% left')
  for (let i = 0; i < 40; i++) { await a.speak('On it'); await w.advance(20_000); const t = await panel.text(); expect(t).toContain('26% used, 74% left'); expect(t).not.toContain('last checked') }
})
test('how long a change takes to show, in every open panel, with an app that needs 2 seconds to answer', async () => {
  const w = new World(); let pct = 20; w.usage = weekly(w, () => pct); w.usageMs = 2000
  const panels = [await w.boot('panel'), await w.boot('p2'), await w.boot('p3')]; await busy(w, 'a'); await w.advance(20_000)
  const took: number[] = []; let seed = 7
  for (let i = 0; i < 40; i++) {
    seed = (seed * 16807) % 2147483647; await w.advance(20_000 + (seed % 30_000)); pct++; const at = w.now
    for (const p of panels) p.saw = undefined
    while (panels.some(p => p.saw === undefined)) { await w.advance(250); for (const p of panels) if (p.saw === undefined && (await p.text()).includes(`${pct}% used`)) p.saw = w.now - at; if (w.now - at > 120_000) throw new Error('never') }
    took.push(Math.max(...panels.map(p => p.saw)))
  }
  took.sort((x, y) => x - y); console.log(`a change in the app shows in all of 3 panels after ${took[20]! / 1000} s at the middle, ${took.at(-1)! / 1000} s at most`)
  expect(took.at(-1)!).toBeLessThanOrEqual(21_000)
}, 60_000)
test('one panel asks for all of them, less often once nothing runs', async () => {
  const w = new World(); w.usage = weekly(w, () => 30)
  // Going on by itself off: with it on, a session with open steps starts again after its reply, and something does run.
  w.store.set('goon', { v: false, n: 1 }); for (const id of ['panel', 'p2', 'p3', 'p4']) await w.boot(id); const a = await busy(w, 'a')
  await w.advance(30_000); w.usageBy = []; await w.advance(600_000); const n = w.usageBy.length; expect(n).toBeGreaterThan(30); expect(n).toBeLessThanOrEqual(41)
  await a.finish('Done.'); await w.advance(60_000); w.usageBy = []; await w.advance(600_000); expect(w.usageBy.length).toBeLessThanOrEqual(11); expect(w.usageBy.length).toBeGreaterThan(8)
}, 60_000)
test('an app that refuses is asked ever less, the answers still count, an old figure says its age, and it recovers', async () => {
  const w = new World(); const resets = w.now + 4e8; w.usage = weekly(w, () => 40, resets); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(20_000)
  w.usage = 'rate limited'; w.usageBy = []; await w.advance(1_200_000); expect(w.usageBy.length).toBeLessThan(10)
  let t = await panel.text(); expect(t).toContain('40% used'); expect(t).toMatch(/last checked \d+ min ago/)
  a.limits = [{ kind: 'seven_day', percentUsed: 42, resetsAt: iso(resets) }]; await a.speak('More'); await w.advance(1500); t = await panel.text(); expect(t).toContain('42% used'); expect(t).not.toContain('last checked')
  w.usage = weekly(w, () => 43, resets); await w.advance(660_000); expect(await panel.text()).toContain('43% used'); w.usageBy = []; await w.advance(1_800_000); expect(w.usageBy.length).toBeGreaterThan(60)
}, 60_000)
test('the panel that was asking is closed in the middle of it: another takes over', async () => {
  const w = new World(); let pct = 50; w.usage = weekly(w, () => pct); w.usageMs = 3000; await w.boot('panel'); const p2 = await w.boot('p2'); await busy(w, 'a'); await w.advance(20_000)
  while (w.store.get('limask')!.v.next - w.now < 40_000) await w.advance(200)
  w.procs.get(w.usageBy.at(-1)!)!.kill(); pct = 51; const left = [...w.procs.values()].find(p => p.alive && (p.id === 'panel' || p.id === 'p2')); void p2; await w.advance(50_000); expect(await left.text()).toContain('51% used')
}, 60_000)
test('the window begins anew: the new figure is asked for at once and the old one is gone', async () => {
  const w = new World(); const end = w.now + 300_000; w.usage = () => (w.now < end ? weekly(w, () => 91, end)() : weekly(w, () => 0, end + 6e8)()); const panel = await w.boot('panel'); await w.advance(290_000); expect(await panel.text()).toContain('91% used')
  await w.advance(13_000); expect(await panel.text()).toContain('0% used, 100% left')
}, 60_000)
test('the 5-hour limit goes the same way, and one model\'s own week is not taken for the whole', async () => {
  const w = new World(); const r = iso(w.now + 9e6); w.usage = () => [{ label: '5-hour limit', percentUsed: 61, resetsAt: r }, { label: 'Weekly · Other', percentUsed: 99, resetsAt: r }, { label: 'Weekly · all models', percentUsed: 7, resetsAt: r }]
  const panel = await w.boot('panel'); await w.advance(3000); const t = await panel.text(); expect(t).toContain('61% used, 39% left'); expect(t).toContain('7% used, 93% left'); expect(t).not.toContain('99%')
})
test('no older figure ever wins, in any order; a limit reset early does come down', () => {
  const R = 1e12; const l = (pct: number, at: number, resets = R): Limit => ({ kind: 'seven_day', pct, at, resets })
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let k = 0; k < 2000; k++) {
    // A figure that grows; sources lag by up to 100 s and cut to whole percents.
    let have: Limit[] = [], best = 0
    for (let t = 0; t < 3_000_000; t += 1 + rnd() * 60_000) { const seen = 10 + Math.max(0, t - rnd() * 100_000) / 100_000; const pct = rnd() < 0.5 ? Math.floor(seen) : Math.round(seen); have = merged(have, [l(pct, t)]); best = Math.max(best, pct); if (have[0]!.pct !== best) throw new Error(`${have[0]!.pct} for ${best}`) }
  }
  let x = merged([], [l(80, 0)]); x = merged(x, [l(3, 10_000)]); expect(x[0]!.pct).toBe(80); x = merged(x, [l(80, 20_000)]); x = merged(x, [l(3, 100_000)]); x = merged(x, [l(3, 250_000)]); expect(x[0]!.pct).toBe(80); x = merged(x, [l(4, 290_000)]); expect(x[0]!.pct).toBe(4)
  // The figure of a window that is over says nothing about this one.
  expect(merged([l(5, 0, R)], [l(95, 9, R - 6e8)])[0]!.pct).toBe(5); expect(merged([l(95, 0, R)], [l(1, 9, R + 6e8)])[0]!.pct).toBe(1)
})
