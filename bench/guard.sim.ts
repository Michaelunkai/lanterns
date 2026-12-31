// The panel is never left dead: a start that fails or hangs is begun anew, a copy whose clocks stopped or that stepped
// back for a copy that never spoke starts again, and a panel that is gone is opened again.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
// The stand-in clock moves only from timer to timer: stepped finely so that waits in between get their turn.
const run = async (w: any, ms: number) => { for (let t = 0; t < ms; t += 250) { await w.advance(250); for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r)) } }
const fresh = (w: World, id: string) => w.now - (w.val('s:' + id)?.at ?? 0)

test('a start that fails three times for another reason than a busy store is begun anew, and the panel opens', async () => {
  const w = new World() as any; w.isHard = true
  const meet = w.meet.bind(w); let bad = 3, seen = false
  w.meet = async (k: string, isWrite: boolean) => { if (k === 'p:a' && bad > 0 && !seen) { seen = true; bad--; w.after(1, () => { seen = false }); throw new Error('the disk said no') } return meet(k, isWrite) }
  const a = await w.boot('a')
  await run(w, 1000); expect(bad).toBeLessThan(3)
  await run(w, 120_000)
  expect(bad).toBe(0); expect(a.panes).toEqual([{ id: 'lanterns' }]); expect(fresh(w, 'a')).toBeLessThan(25_000)
})

test('a start that hangs is given up after 45 s and begun anew, and the panel opens', async () => {
  const w = new World() as any; w.isHard = true
  const meet = w.meet.bind(w); let hung = 0
  w.meet = async (k: string, isWrite: boolean) => { if (k === 'p:a' && hung === 0) { hung++; await new Promise(() => undefined) } return meet(k, isWrite) }
  void w.boot('a'); await run(w, 30_000)
  const a = w.procs.get('a'); expect(w.val('s:a')).toBeUndefined()
  await run(w, 60_000)
  expect(a.panes).toEqual([{ id: 'lanterns' }]); expect(fresh(w, 'a')).toBeLessThan(25_000)
})

test('no window yet for five minutes: the panel opens as soon as one is there', async () => {
  const w = new World() as any; w.noWindow = true
  const a = await w.boot('a'); await run(w, 300_000); expect(a.panes.length).toBe(0)
  w.noWindow = false; await run(w, 12_000); expect(a.panes).toEqual([{ id: 'lanterns' }])
})

test('a panel that is gone though nobody closed it is opened again within ten seconds', async () => {
  const w = new World() as any
  const a = await w.boot('a'); await run(w, 5000); expect(a.panes.length).toBe(1)
  a.panes = []; await run(w, 11_000); expect(a.panes).toEqual([{ id: 'lanterns' }])
})

test('clocks that stopped: the next event starts the copy again and its record is fresh', async () => {
  const w = new World() as any
  const a = await w.boot('a'); await run(w, 5000)
  for (const t of a.mine) t.dead = true
  await run(w, 120_000); expect(fresh(w, 'a')).toBeGreaterThan(100_000)
  void a.say('go on'); await run(w, 8000)
  await run(w, 30_000); expect(fresh(w, 'a')).toBeLessThan(25_000); expect(a.panes).toEqual([{ id: 'lanterns' }])
})

test('stepped back for a copy that never spoke: after 90 s it takes charge again', async () => {
  const w = new World() as any
  const a = await w.boot('a'); await run(w, 5000)
  const v = w.val('v:a'); w.store.set('v:a', { v: { ...v, run: 'someone-else' }, n: 99 })
  await run(w, 60_000); expect(fresh(w, 'a')).toBeGreaterThan(30_000)
  await run(w, 120_000); expect(fresh(w, 'a')).toBeLessThan(25_000); expect(w.val('v:a').run).not.toBe('someone-else')
})
