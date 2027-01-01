// Many demands typed for one session at the same moment, from several panels: every one arrives, each once.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
const count = (p: any, t: string) => [...p.messages, ...p.notes].filter((x: any) => String(x?.text ?? x).includes(t)).length
for (const mood of ['at work', 'at rest'] as const) for (const [panels, each] of [[1, 12], [4, 3], [6, 5]] as const)
  test(`${panels * each} demands from ${panels} panels within a second, ${mood}: all arrive, each once`, async () => {
    const w = new World() as any
    const a = await w.boot('a'); const ps: any[] = []
    for (let i = 0; i < panels; i++) { const p = await w.boot('p' + i); void p.say('work'); ps.push(p) }
    void a.say('Do it', mood === 'at rest' ? 2 : 1e9); await w.advance(mood === 'at rest' ? 4000 : 9000)
    if (mood === 'at rest') { void a.say('And then', 1); }
    const names: string[] = []
    if (panels > 1) for (const p of ps) await p.press('card-a')
    await Promise.all(ps.map(async (p, i) => { for (let n = 0; n < each; n++) { const t = `Demand no ${i}-${n} of the burst`; names.push(t); await p.type('a', t) } }))
    await w.advance(180_000)
    const got = names.map(t => count(a, t))
    expect(got.filter(n => n === 0).length).toBe(0); expect(Math.max(...got)).toBe(1)
  })
test('the store is locked for twenty seconds: what you typed goes in by itself once it is free, each once', async () => {
  const w = new World() as any
  const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Do it'); await w.advance(6000)
  w.isLocked = (k: string) => k.startsWith('d:') || k.startsWith('a:')
  await panel.type('a', 'First thing while locked'); await panel.type('a', 'Second thing while locked'); await w.advance(20_000)
  expect(count(a, 'thing while locked')).toBe(0)
  w.isLocked = () => false; await w.advance(60_000)
  expect(count(a, 'First thing while locked')).toBe(1); expect(count(a, 'Second thing while locked')).toBe(1)
  expect(await panel.has('resave-a')).toBe(false)
})
