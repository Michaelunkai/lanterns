// How soon a moved figure shows: an answer brings the next ask of the app forward, and an app that says "not just now" is asked again within a minute.
import { expect, test } from 'bun:test'
import { after, isOvertaken, TURN, type Asking } from '../hooks/limits'
import { World } from './world'

const iso = (t: number) => new Date(t).toISOString()

test('nothing runs, then one answer: every panel has the app\'s own figure in seconds, not at the next minute', async () => {
  const w = new World(); const r = iso(w.now + 4e8); let pct = 30
  w.usage = () => [{ label: 'Weekly · all models', percentUsed: pct, resetsAt: r }]
  const panels = [await w.boot('panel'), await w.boot('p2'), await w.boot('p3')]; const a = await w.boot('a')
  const took: number[] = []
  for (let i = 0; i < 8; i++) {
    await w.advance(90_000 + i * 7000)
    // The answer carries the figure cut to a whole percent, a point under the app's.
    pct++; a.limits = [{ kind: 'seven_day', percentUsed: pct - 1, resetsAt: r }]
    const at = w.now; void a.say('Go', 1); await w.advance(1000); await a.finish('Done.')
    const left = new Set(panels)
    while (left.size) { for (const p of [...left]) if ((await p.text()).includes(`${pct}% used, ${100 - pct}% left`)) left.delete(p); if (!left.size) break; await w.advance(500); if (w.now - at > 70_000) break }
    took.push(w.now - at)
  }
  console.log(`after an answer the app's figure is in all of 3 panels within ${Math.max(...took) / 1000} s`)
  expect(Math.max(...took)).toBeLessThanOrEqual(13_000)
}, 60_000)

test('at work, with an app that needs 8 seconds: a moved figure still shows within half a minute', async () => {
  const w = new World(); const r = iso(w.now + 4e8); let pct = 30; w.usageMs = 8000
  w.usage = () => [{ label: 'Weekly · all models', percentUsed: pct, resetsAt: r }]
  const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Go'); await w.advance(1000); await a.tool('TodoWrite', { todos: [{ content: 'Do it', status: 'in_progress' }] }); await w.advance(30_000)
  const took: number[] = []
  for (let i = 0; i < 8; i++) {
    await w.advance(30_000 + i * 3000); pct++; a.limits = [{ kind: 'seven_day', percentUsed: pct - 1, resetsAt: r }]; const at = w.now; await a.speak('On it')
    while (!(await panel.text()).includes(`${pct}% used`) && w.now - at < 70_000) await w.advance(500)
    took.push(w.now - at)
  }
  console.log(`at work with a slow app, at most ${Math.max(...took) / 1000} s`)
  expect(Math.max(...took)).toBeLessThanOrEqual(35_000)
}, 60_000)

test('no 5-hour window in the app\'s answer: the answers carry it, to every panel, used and left', async () => {
  const w = new World(); const r = iso(w.now + 9e6)
  w.usage = () => [{ label: 'Weekly · all models', percentUsed: 28, resetsAt: r }]
  const panels = [await w.boot('panel'), await w.boot('p2'), await w.boot('p3')]; const a = await w.boot('a'); await w.advance(20_000)
  for (const five of [41, 43]) {
    a.limits = [{ kind: 'five_hour', percentUsed: five, resetsAt: r }]; void a.say('Go', 1); await w.advance(1000); await a.finish('Done.'); await w.advance(1500)
    for (const p of panels) { const t = await p.text(); expect(t).toContain(`${five}% used, ${100 - five}% left`); expect(t).toContain('28% used, 72% left') }
  }
}, 60_000)

test('"unavailable" is asked again within a minute, a refusal ever less often', () => {
  let a: Asking | undefined, b: Asking | undefined
  for (let i = 0; i < 8; i++) { a = after(a, 0, 2000, true, 'unavailable'); b = after(b, 0, 2000, true, 'rate limited') }
  expect(a!.next).toBe(60_000); expect(b!.next).toBe(300_000)
})

test('an answer brings the next ask forward, but not on top of one under way, of a failing app, or within 10 seconds', () => {
  const a: Asking = { at: 100_000, took: 2000, next: 160_000, pace: 15_000 }
  expect(isOvertaken(a, 99_000, 111_000)).toBe(true)
  expect(isOvertaken(a, 97_000, 111_000)).toBe(false)
  expect(isOvertaken(a, 105_000, 108_000)).toBe(false)
  expect(isOvertaken({ ...a, no: 'unavailable' }, 105_000, 111_000)).toBe(false)
  expect(isOvertaken({ ...a, next: a.at! + TURN }, 105_000, 111_000)).toBe(false)
  expect(isOvertaken(a, undefined, 111_000)).toBe(false)
})
