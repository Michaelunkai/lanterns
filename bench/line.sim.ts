// The queue, over whole sessions: never more at work than the number, none left out, none started twice, no standstill.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { deal, empty, move, setMost, spotOf, type Line, type Place } from '../hooks/line'
import { World } from './world'
setDefaultTimeout(60_000)
const names = (n: number) => Array.from({ length: n }, (_, i) => `Part ${i + 1}`)
const list = (p: any, n: number, done: number) => p.tool('TodoWrite', { todos: names(n).map((content, i) => ({ content, status: i < done ? 'completed' : i === done ? 'in_progress' : 'pending' })) })
/** Works through its steps like a model does, two actions a step, and may end its reply early. */
function works(p: any, steps: number, perTurn = 1000) {
  let acts = 0, inTurn = 0
  p.done ??= 0
  p.brain = async () => {
    if (!p.isListed) { p.isListed = true; await list(p, steps, p.done) }
    acts++; inTurn++
    if (acts >= 2 && p.done < steps) { acts = 0; p.done++; await list(p, steps, p.done) }
    if (p.done >= steps || inTurn >= perTurn) { inTurn = 0; p.isEnding = true; p.saying = p.done >= steps ? 'All of it is done.' : 'Some parts are done.' }
  }
}
type Log = { id: string; at: number; n: number }
/** A world that notes at every request how many sessions are in a reply that has reached the model. */
function watched(most: () => number) {
  const w = new World(), log: Log[] = [], over: Log[] = []
  const boot = w.boot.bind(w)
  const eye = (p: any) => {
    let n = p.requests
    Object.defineProperty(p, 'requests', { get: () => n, set: (v: number) => {
      n = v
      if (p.turn) p.turn.isIn = true
      const at = [...w.procs.values()].filter(q => q.alive && q.turn?.isIn && !q.turn.isAborted && !q.isAsked).length
      log.push({ id: p.id, at: w.now, n: at }); if (at > most()) over.push({ id: p.id, at: w.now, n: at })
    } })
  }
  w.boot = async (id: any, o: any) => {
    const old = w.procs.get(id); const p: any = await boot(id, o); eye(p)
    if (old?.plan) { p.plan = old.plan; p.done = old.done; p.isListed = old.isListed; works(p, p.plan[0], p.plan[1]) }
    return p
  }
  return { w, log, over }
}
const start = async (w: World, id: string, steps = 4, perTurn = 1000) => { const p = await w.boot(id); p.plan = [steps, perTurn]; works(p, steps, perTurn); void p.say('Do ' + id, 1e9, undefined, true); await w.advance(50); return p }
const line = (w: World): Line => w.val('line')
const states = (w: World) => Object.fromEntries((line(w)?.list ?? []).map((p: Place) => [p.id, p.state]))
const until = async (w: World, f: () => boolean, ms: number) => { const end = w.now + ms; while (!f() && w.now < end) await w.advance(1000); return f() }
const firsts = (log: Log[]) => [...new Set(log.map(x => x.id))]
const on = async (panel: any, w: World, more = 0) => { await panel.press('line'); await w.advance(200); for (let i = 0; i < more; i++) { await panel.press('line-more'); await w.advance(200) } }

test('the record: places in order, a smaller number stops the last ones first, and moves', () => {
  const P = (id: string, state: Place['state'] = 'wait'): Place => ({ id, title: id, at: 0, since: 0, state })
  const l: Line = { ...empty(), isOn: true, most: 2, list: ['a', 'b', 'c', 'd'].map(x => P(x)) }
  expect(empty()).toEqual({ isOn: false, most: 1, list: [] })
  deal(l, 1); expect(l.list.map(p => p.state)).toEqual(['run', 'run', 'wait', 'wait'])
  setMost(l, 1, 2); expect(l.list.map(p => p.state)).toEqual(['run', 'stop', 'wait', 'wait'])
  deal(l, 3); expect(l.list.map(p => p.state)).toEqual(['run', 'stop', 'wait', 'wait'])
  move(l, 'd', 'up'); expect(l.list.map(p => p.id)).toEqual(['a', 'b', 'd', 'c']); expect(spotOf(l, 'c')).toBe(2)
  move(l, 'c', 'first'); expect(l.list.map(p => p.id)).toEqual(['a', 'b', 'c', 'd']); move(l, 'a', 'down'); expect(l.list[0]!.id).toBe('a')
  setMost(l, 0, 4); expect(l.most).toBe(1)
})
test('installed and not switched on, it holds nothing and writes nothing', async () => {
  const { w, log } = watched(() => 99); const panel = await w.boot('panel'); const s = [await start(w, 'a'), await start(w, 'b'), await start(w, 'c')]
  await w.advance(3000); expect(await panel.text()).toContain('Queue: 1 at a time'); expect(await panel.text()).toContain('Off.')
  expect(Math.max(...log.map(x => x.n))).toBe(3)
  await w.advance(200_000); expect(s.map(p => [p.done, p.prompts.length])).toEqual([[4, 1], [4, 1], [4, 1]])
  expect([w.val('line'), w.val('lineAt')]).toEqual([undefined, undefined])
})
for (const most of [1, 2, 3]) test(`${most} at a time: new sessions line up in order, waiting ones send nothing, each runs once`, async () => {
  const { w, log, over } = watched(() => most); const panel = await w.boot('panel'); await on(panel, w, most - 1); expect(line(w).most).toBe(most)
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'], s: any[] = []
  for (const id of ids) s.push(await start(w, id))
  await w.advance(8000); s.forEach((p, i) => expect([p.id, p.requests > 0]).toEqual([p.id, i < most]))
  expect(w.val('s:f').hold.by).toBe('line'); expect(await panel.text()).toContain('In the queue')
  expect(await until(w, () => s.every(p => p.done === 4 && !p.turn), 1_200_000)).toBe(true); await w.advance(10_000)
  expect(over).toEqual([]); expect(firsts(log)).toEqual(ids)
  s.forEach((p, i) => expect([p.id, p.prompts.length]).toEqual([p.id, i < most ? 1 : 2]))
  expect(s.at(-1).prompts[1]).toContain("this session's turn now in the queue"); expect(s.at(-1).prompts[1]).toContain('Answer them now')
  // The next one starts within three seconds of the one before finishing.
  if (most === 1) for (let i = 1; i < ids.length; i++) { const last = log.filter(x => x.id === ids[i - 1]).at(-1)!.at, first = log.find(x => x.id === ids[i])!.at; expect(first - last).toBeLessThan(w.stepMs + 3500) }
  expect(line(w).list).toEqual([]); const n = s.map(p => p.requests); await w.advance(3_600_000); expect(s.map(p => p.requests)).toEqual(n)
})
test('switched on over sessions at work: the first goes on, the others stop and carry on in turn', async () => {
  const { w, log, over } = watched(() => 1); const panel = await w.boot('panel'); const s = [await start(w, 'a', 8), await start(w, 'b', 8), await start(w, 'c', 8)]
  await w.advance(12_000); await on(panel, w); await w.advance(2000); over.length = 0
  expect(states(w)).toEqual({ a: 'run', b: 'wait', c: 'wait' }); expect([s[1].turn, s[2].turn]).toEqual([undefined, undefined])
  const used = s[2].requests; await w.advance(20_000); expect(s[2].requests).toBe(used)
  expect(await until(w, () => s.every(p => p.done === 8 && !p.turn), 1_200_000)).toBe(true)
  expect(over).toEqual([]); expect(s.map(p => p.prompts.length)).toEqual([1, 2, 2]); expect(s[1].prompts[1]).toContain('Carry on exactly where you left off'); expect(firsts(log)).toEqual(['a', 'b', 'c'])
})
test('the order can be changed, the number too, and switched off everything goes on', async () => {
  const { w, over } = watched(() => 2); const panel = await w.boot('panel'); await on(panel, w, 1)
  const s: any[] = []; for (const id of ['a', 'b', 'c', 'd', 'e']) s.push(await start(w, id, 12))
  await w.advance(3000); await panel.press('line-up-e'); await w.advance(1200); expect(line(w).list.map(p => p.id)).toEqual(['a', 'b', 'c', 'e', 'd'])
  await panel.press('hold-d'); await w.advance(1200); expect(line(w).list.map(p => p.id)).toEqual(['a', 'b', 'd', 'c', 'e']); expect(s[3].requests).toBe(0)
  await panel.press('line-less'); await w.advance(3000); expect(states(w)).toMatchObject({ a: 'run', b: 'wait', d: 'wait' }); expect(s[1].turn).toBeUndefined()
  await panel.press('line-more'); await w.advance(6000); expect(states(w)).toMatchObject({ a: 'run', b: 'run' }); expect(s[1].turn).toBeDefined(); expect(over).toEqual([])
  await panel.press('line'); await w.advance(8000); expect(s.every(p => p.turn)).toBe(true); expect(line(w).isOn).toBe(false)
  expect(await until(w, () => s.every(p => p.done === 12 && !p.turn), 900_000)).toBe(true)
})
test('a session that ends its replies early is taken to its last step before the next one starts', async () => {
  const { w, log, over } = watched(() => 1); const panel = await w.boot('panel'); await on(panel, w)
  const a = await start(w, 'a', 9, 3), b = await start(w, 'b', 4)
  expect(await until(w, () => a.done === 9 && b.done === 4 && !b.turn, 900_000)).toBe(true)
  expect(over).toEqual([]); expect(log.filter(x => x.id === 'a').at(-1)!.at).toBeLessThan(log.find(x => x.id === 'b')!.at)
})
test('paused by you: the next starts, Resume lines it up again, Pause all stops the queue and Resume all keeps its order', async () => {
  const { w, over } = watched(() => 1); const panel = await w.boot('panel'); await on(panel, w)
  const a = await start(w, 'a', 6), b = await start(w, 'b', 12), c = await start(w, 'c', 4); await w.advance(6000)
  await panel.press('hold-a'); await w.advance(6000); expect(states(w)).toEqual({ a: 'away', b: 'run', c: 'wait' }); expect(b.turn).toBeDefined()
  await panel.press('hold-a'); await w.advance(6000); expect(states(w)).toEqual({ a: 'wait', b: 'run', c: 'wait' }); expect(a.turn).toBeUndefined()
  await panel.press('all'); await w.advance(6000); const n = [a, b, c].map(p => p.requests); await w.advance(1_800_000); expect([a, b, c].map(p => p.requests)).toEqual(n)
  expect(states(w)).toEqual({ a: 'away', b: 'away', c: 'away' })
  await panel.press('all'); await w.advance(9000); expect(states(w)).toEqual({ a: 'run', b: 'wait', c: 'wait' })
  expect(await until(w, () => a.done === 6 && b.done === 12 && c.done === 4 && !c.turn, 900_000)).toBe(true); expect(over).toEqual([])
})
test('one that waits for you gives its place away, and is next once you have answered', async () => {
  const { w, over } = watched(() => 1); const panel = await w.boot('panel'); await on(panel, w)
  const a = await start(w, 'a', 5), b = await start(w, 'b', 30), c = await start(w, 'c', 3); await w.advance(8000)
  a.saying = 'Which disk shall I use?'; a.isEnding = true; await until(w, () => !a.turn, 20_000)
  await w.advance(60_000); expect(b.requests).toBe(0); await w.advance(90_000); expect(states(w)).toEqual({ a: 'away', b: 'run', c: 'wait' })
  void a.say('The second one', 1e9, undefined, true); const n = a.requests; await w.advance(3000); expect(a.requests).toBe(n); expect(states(w)).toEqual({ a: 'wait', b: 'run', c: 'wait' })
  expect(await until(w, () => a.done === 5 && b.done === 30 && c.done === 3 && !c.turn && !a.turn, 1_800_000)).toBe(true); expect(over).toEqual([])
})
test('no standstill: the running one crashes, is archived, or is stopped by you', async () => {
  for (const how of ['crash', 'quit', 'archive', 'archive hard', 'stop']) {
    const { w, over } = watched(() => 1); const panel = await w.boot('panel'); await on(panel, w)
    const a = await start(w, 'a', 6), b = await start(w, 'b', 4); await w.advance(9000)
    if (how === 'crash') a.kill()
    if (how === 'quit') await a.quit()
    if (how === 'archive') await panel.press('arch-a')
    if (how === 'archive hard') await w.archive('a', true)
    if (how === 'stop') await a.stop()
    expect([how, await until(w, () => b.done === 4 && !b.turn, 900_000)]).toEqual([how, true]); await w.advance(20_000)
    // One that broke off is opened again, once, and finishes first. Yours to end stays ended.
    const isBack = how === 'crash' || how === 'quit'
    expect([how, w.revived.length, w.procs.get('a').done === 6]).toEqual([how, isBack ? 1 : 0, isBack]); expect(over).toEqual([]); expect(line(w).list.filter(p => p.state !== 'away')).toEqual([])
  }
})
test('a limit keeps the place, so the others do not run into it one after another', async () => {
  const { w, log, over } = watched(() => 1); const panel = await w.boot('panel'); await on(panel, w)
  const a = await start(w, 'a', 6), b = await start(w, 'b', 4); await w.advance(9000); a.failure = { error: 'rate_limit', times: 2 }
  expect(await until(w, () => b.done === 4 && !b.turn, 1_800_000)).toBe(true); expect(a.done).toBe(6); expect(over).toEqual([])
  expect(log.filter(x => x.id === 'a').at(-1)!.at).toBeLessThan(log.find(x => x.id === 'b')!.at)
})
test('everything closed at once: opened again in turn, each once; one the app cannot open is set aside and tried again', async () => {
  const { w, over } = watched(() => 1); let panel = await w.boot('panel'); await on(panel, w)
  const ids = ['a', 'b', 'c']; for (const id of ids) await start(w, id, 6); await w.advance(12_000)
  for (const id of [...ids, 'panel']) w.procs.get(id).kill(); await w.advance(600_000)
  panel = await w.boot('panel'); w.refuse = true; await w.advance(200_000); expect(w.revived).toEqual([]); expect(Object.values(states(w))).toEqual(['away', 'away', 'away']); expect(await panel.text()).toContain('could not open it')
  w.refuse = false; expect(await until(w, () => ids.every(id => w.procs.get(id).done === 6 && !w.procs.get(id).turn), 3_600_000)).toBe(true)
  await w.advance(60_000); expect(w.revived.sort()).toEqual(ids); expect(over).toEqual([])
})
test('sessions without the mod take part: held by the app, started in turn', async () => {
  const { w } = watched(() => 1); const panel = await w.boot('panel'); await on(panel, w); const a = await start(w, 'a', 6)
  const p = w.plain('p'); void p.say('Do p'); await w.advance(25_000); expect(p.turn).toBeUndefined(); expect(states(w)['app:local_p']).toBe('wait'); const n = p.requests; await w.advance(10_000); expect(p.requests).toBe(n)
  expect(await until(w, () => p.turn !== undefined, 300_000)).toBe(true); expect(a.done).toBe(6); expect(p.prompts.length).toBe(2)
  const b = await start(w, 'b', 3); await w.advance(20_000); expect(b.requests).toBe(0); p.turn.isAborted = true; p.turn = undefined
  expect(await until(w, () => b.done === 3, 300_000)).toBe(true); await w.advance(30_000); expect(line(w).list).toEqual([])
})
test('a command left running goes on while its session waits; a finished one with a server running does not block', async () => {
  const { w, over } = watched(() => 1); const panel = await w.boot('panel'); await on(panel, w); const a = await start(w, 'a', 3); await w.advance(6000); await a.shell('s1', 'npm run dev')
  const b = await start(w, 'b', 20); expect(await until(w, () => b.turn !== undefined, 200_000)).toBe(true); expect(a.done).toBe(3)
  void a.say('One more thing', 1e9, undefined, true); await w.advance(3000); expect(a.bg.size).toBe(1); expect(w.val('s:a').hold.by).toBe('line'); expect(over).toEqual([])
})
test('handoff on a waiting session runs at once, takes a place meanwhile, and leaves the row', async () => {
  const { w } = watched(() => 1); const panel = await w.boot('panel'); await on(panel, w); await start(w, 'a', 30); const b = await start(w, 'b', 4), c = await start(w, 'c', 3); await w.advance(3000)
  b.brain = undefined; await panel.press('hand-b'); await w.advance(60_000); expect(b.ranCommands).toEqual(['handoff']); expect(states(w)).toEqual({ a: 'run', c: 'wait' }); expect(c.requests).toBe(0)
})
test('on trial it takes in test sessions only', async () => {
  const { w } = watched(() => 9); const panel = await w.boot('panel'); const a = await start(w, 'a', 20), b = await start(w, 'b', 20); await w.advance(3000)
  const l: Line = { isOn: true, most: 1, isTrial: true, list: [] }; w.store.set('line', { v: l, n: 1 })
  const x = await w.boot('x'), y = await w.boot('y'); for (const p of [x, y]) { p.title = 'Lanterns test ' + p.id; works(p, 4) } await w.advance(8000)
  void x.say('Do x', 1e9, undefined, true); void y.say('Do y', 1e9, undefined, true); await w.advance(20_000)
  expect(states(w)).toEqual({ x: 'run', y: 'wait' }); expect(y.requests).toBe(0); expect([a.turn, b.turn].every(Boolean)).toBe(true); expect(await panel.text()).toContain('test sessions only')
  expect(await until(w, () => y.done === 4 && !y.turn && a.done === 20 && b.done === 20, 900_000)).toBe(true); expect([a.prompts.length, b.prompts.length, y.prompts.length]).toEqual([1, 1, 2])
})
test('the trial file switches it on for test sessions, never touches a queue of yours, and is taken once', async () => {
  const { w } = watched(() => 9); const panel = await w.boot('panel'); const a = await start(w, 'a', 30)
  const x = await w.boot('x'), y = await w.boot('y'); for (const p of [x, y]) { p.title = 'Lanterns test ' + p.id; works(p, 9); void p.say('Do ' + p.id, 1e9, undefined, true) } await w.advance(9000)
  const dir = '/c/lanterns/try'; let files: Record<string, string> = {}; const disk = w.disk.bind(w), ls = w.dir.bind(w)
  w.disk = f => (f === dir ? '' : f.startsWith(dir + '/') ? files[f.slice(dir.length + 1)] : disk(f)); w.dir = f => (f === dir ? Object.keys(files).map(name => ({ kind: 'file', name })) : ls(f))
  const put = async (name: string, j: any) => { files = { [name]: JSON.stringify(j) }; await w.advance(6000) }
  await put('q1.json', { do: 'queue', value: 'on' }); expect([line(w).isOn, line(w).isTrial, states(w)]).toEqual([true, true, { x: 'run', y: 'wait' }]); expect(a.turn).toBeDefined(); expect(a.prompts.length).toBe(1)
  await put('q2.json', { do: 'queue', value: 'more' }); expect(line(w).most).toBe(2); expect(y.turn).toBeDefined()
  await put('q3.json', { do: 'queue', value: 'off' }); expect(line(w).isOn).toBe(false)
  await panel.press('line'); await w.advance(500); await put('q4.json', { do: 'queue', value: 'off' }); expect([line(w).isOn, line(w).isTrial]).toEqual([true, undefined])
})
for (const from of [3, 19, 73, 211]) for (const goon of [false, true]) test(`random arrivals, crashes, errors and reloads from ${from}${goon ? ', going on switched on' : ''}: never too many, all finish`, async () => {
  let seed = from; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  for (let round = 0; round < 2; round++) {
    const most = 1 + round, { w, over } = watched(() => most); w.isLocked = k => k.startsWith('line') && Math.random() < 0.3; if (goon) w.store.set('goon', { v: true, n: 1 }); const panel = await w.boot('panel'); await on(panel, w, most - 1)
    const ids: string[] = []
    for (let i = 0; i < 16; i++) {
      if (ids.length < 6) { const id = 's' + ids.length; ids.push(id); await start(w, id, 3 + Math.floor(rnd() * 4), rnd() < 0.4 ? 3 : 1000) }
      await w.advance(500 + rnd() * 15_000)
      const p = w.procs.get(ids[Math.floor(rnd() * ids.length)]!), x = rnd()
      if (x < 0.2) p.kill(); else if (x < 0.3) p.failure = { error: 'server_error', times: 1 }; else if (x < 0.45 && p.alive) await p.update(process.env.HOOKS ?? '../hooks')
    }
    const left = () => ids.filter(id => w.procs.get(id).done < w.procs.get(id).plan[0] || w.procs.get(id).turn)
    await until(w, () => left().length === 0, 2 * 3_600_000)
    expect([from, most, left(), left().length ? JSON.stringify(line(w)) : '']).toEqual([from, most, [], '']); expect(over).toEqual([])
    await w.advance(30_000); expect(line(w).list).toEqual([])
    const n = ids.map(id => w.procs.get(id).requests); await w.advance(1_800_000); expect(ids.map(id => w.procs.get(id).requests)).toEqual(n)
  }
})
