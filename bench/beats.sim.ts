// Each session's record in a file of its own: every panel shows every session, also beside sessions of versions
// that know only the store, and nothing of a dead session is left in either place.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
import { fresher, overlaid } from '../hooks/fresh'
import { isNews } from '../hooks/limits'
setDefaultTimeout(60_000)
const plan = (p: any) => p.tool('TodoWrite', { todos: [{ content: 'Read it', status: 'completed' }, { content: 'Build the scanner', status: 'in_progress' }, { content: 'Test it', status: 'pending' }] })
const busy = async (w: World, id: string) => { const p = await w.boot(id); void p.say('Do ' + id, 1e9); await w.advance(2000); await plan(p); return p }
const file = (id: string) => `/c/lanterns/beats/s-${id}.json`
/** Counts what is written to the store under s: from now on. */
const counting = (w: World) => { const n = { s: 0 }; const set = w.store.set.bind(w.store); w.store.set = (k: string, v: any) => { if (k.startsWith('s:')) n.s++; return set(k, v) }; return n }
/** A session of a version before this one: its record is in the store alone, renewed every ten seconds. */
const older = (w: World, id: string) => { const beat = () => w.store.set('s:' + id, { v: { v: 1, ver: 3, app: '0.12.7@1', id, title: 'Older ' + id, folder: 'x', cwd: 'C:\\x\\' + id, state: 'work', isMid: true, at: w.now, moved: w.now, startedAt: 0, ms: 60_000, since: w.now, turn: 0, steps: [{ id: 1, text: 'Old step', status: 'now' }], first: 1, helpers: 0 }, n: (w.store.get('s:' + id)?.n ?? 0) + 1 }); beat(); return w.after(10_000, beat, 10_000) }
/** What a panel of an older version finds there. */
const inStore = (w: World, id: string) => w.store.get('s:' + id)?.v

test('beside a session of an older version: this panel shows it, and the store has a copy of every session that such a panel still counts as alive', async () => {
  const w = new World(); older(w, 'o'); const panel = await w.boot('panel'); await busy(w, 'a'); await busy(w, 'b'); await w.advance(5000)
  expect(await panel.text()).toContain('Older o')
  for (let i = 0; i < 60; i++) {
    await w.advance(10_000); await panel.tree()
    for (const id of ['a', 'b', 'panel']) { const b = inStore(w, id); expect(w.now - b.at).toBeLessThan(60_000); expect(Array.isArray(b.steps)).toBe(true) }
  }
  expect(inStore(w, 'a').steps.length).toBe(3); expect(inStore(w, 'a').state).toBe('work'); expect(await panel.text()).toContain('Older o')
})
test('what others act on is in that copy at once: a pause, a resume', async () => {
  const w = new World(); older(w, 'o'); const panel = await w.boot('panel'); await busy(w, 'a'); await w.advance(200_000)
  await panel.press('hold-a'); await w.advance(3000); expect(inStore(w, 'a').hold.isStopped).toBe(true)
  await panel.press('hold-a'); await w.advance(3000); expect(inStore(w, 'a').hold).toBeUndefined()
})
test('with no older version left the store is no longer written for it, and every panel shows every session', async () => {
  const w = new World(); const o = older(w, 'o'); const panel = await w.boot('panel'), other = await w.boot('other'); for (const id of ['a', 'b', 'c']) await busy(w, id)
  await w.advance(30_000); o.dead = true; await w.advance(300_000)
  const n = counting(w); const before = w.beatWrites; await w.advance(600_000)
  // Six sessions, one copy each in five minutes.
  expect(n.s).toBeLessThanOrEqual(12); expect(w.beatWrites - before).toBeGreaterThan(100)
  for (const p of [panel, other]) for (const id of ['a', 'b', 'c']) expect(await p.has('card-' + id)).toBe(true)
  // One comes back: the copies are fresh again within seconds.
  older(w, 'o2'); await w.advance(40_000); for (const id of ['a', 'b', 'c']) expect(w.now - inStore(w, id).at).toBeLessThan(45_000)
})
test('a session that no longer runs and that the app does not know leaves nothing, in neither place', async () => {
  const w = new World(); const panel = await w.boot('panel')
  const dead = { v: 1, ver: 3, id: 'dead', title: 'Dead one', folder: 'x', state: 'work', isMid: true, at: w.now - 400_000, moved: 0, startedAt: 0, ms: 0, turn: 0, steps: [], first: 0, helpers: 0 }
  w.store.set('s:dead', { v: dead, n: 1 }); w.beats.set(file('dead'), { v: JSON.stringify({ at: dead.at, value: dead }), m: 1 }); w.beats.set('/c/lanterns/beats/p-dead.poke', { v: '1', m: 1 }); w.beats.set('/c/lanterns/beats/s-dead.json.zz.tmp', { v: '{', m: 1 })
  await w.advance(10_000); await panel.tree(); await w.advance(10_000)
  expect(w.store.has('s:dead')).toBe(false); expect([...w.beats.keys()].filter(k => k.includes('dead'))).toEqual([]); expect(await panel.text()).not.toContain('Dead one')
})
test('archived: the record goes from both places, and Undo brings it back', async () => {
  const w = new World(); const panel = await w.boot('panel'); await busy(w, 'a'); await busy(w, 'b'); await w.advance(9000)
  await panel.press('arch-a'); await w.advance(9000); expect(w.beats.has(file('a'))).toBe(false); expect(w.store.has('s:a')).toBe(false)
  await panel.press('undo'); await w.advance(6000); expect(w.back).toEqual(['a']); expect(w.val('s:a').steps.length).toBe(3)
})
test('a file that cannot be read, or a folder that cannot be written: the store carries the records as before', async () => {
  const w = new World(); const panel = await w.boot('panel'); await busy(w, 'a'); await w.advance(9000)
  w.beats.set(file('a'), { v: '{"at":1,"va', m: w.now + 0.5 }); expect(await panel.has('card-a')).toBe(true); await w.advance(5000); expect(await panel.has('card-a')).toBe(true)
  const v = new World(); v.noBeats = true; const p2 = await v.boot('panel'), q2 = await v.boot('q'); await busy(v, 'a'); await v.advance(9000)
  expect(v.beats.size).toBe(0); expect(inStore(v, 'a').steps.length).toBe(3); for (const p of [p2, q2]) expect(await p.has('card-a')).toBe(true)
  await p2.press('hold-a'); await v.advance(4000); expect(inStore(v, 'a').hold.isStopped).toBe(true)
})
test('closed and opened again it takes up its own file, however old the copy in the store is', async () => {
  const w = new World(); await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(400_000)
  await a.tool('TodoWrite', { todos: [{ content: 'Read it', status: 'completed' }, { content: 'Build the scanner', status: 'completed' }, { content: 'Test it', status: 'in_progress' }, { content: 'Ship it', status: 'pending' }] }); await w.advance(4000)
  a.kill(); await w.advance(3000); await w.boot('a'); await w.advance(1000)
  expect(w.val('s:a').steps.map((s: any) => s.text)).toEqual(['Read it', 'Build the scanner', 'Test it', 'Ship it']); expect(w.val('s:a').steps.filter((s: any) => s.status === 'done').length).toBe(2)
})
test('with many sessions about, a press reaches its session within a second and a half', async () => {
  const w = new World(); const panel = await w.boot('panel'); const all = []; for (let i = 0; i < 9; i++) all.push(await busy(w, 's' + i)); await w.advance(30_000)
  for (const p of all.slice(0, 5)) { await panel.tree(); await panel.press('hold-' + p.id); const at = w.now; while (!w.val('s:' + p.id).hold && w.now - at < 10_000) await w.advance(100); expect(w.now - at).toBeLessThanOrEqual(1500) }
})

test('plain: newer files take the place of what is in memory, and only living strangers come in', () => {
  const b = (id: string, at: number) => ({ id, at, steps: [] }) as any
  expect(fresher([b('a', 5), b('b', 9)], [b('a', 7), b('b', 8), b('c', 99_990), b('d', 1)], 100_000).map(x => x.id + x.at)).toEqual(['a7', 'b9', 'c99990'])
})
test('plain: a demand as the press left it covers the one in the store', () => {
  const d = (id: string, state: string, at = 1) => ({ id, sid: 'a', state, at }) as any
  const got = overlaid(new Map([['a', [d('1', 'failed'), d('2', 'waiting')]]]), new Map([['1', d('1', 'waiting')], ['2', undefined], ['3', d('3', 'waiting', 2)]]))
  expect(got.get('a')!.map(x => x.id + x.state)).toEqual(['1waiting', '3waiting'])
})
test('plain: the same limit again is no news for half a minute, a moved one is', () => {
  const l = (pct: number, at: number) => [{ kind: 'seven_day', pct, at }]
  expect([isNews(l(3, 0), l(3, 9000)), isNews(l(3, 0), l(4, 9000)), isNews(l(3, 0), l(3, 30_000)), isNews([], l(3, 0))]).toEqual([false, true, true, true])
})
