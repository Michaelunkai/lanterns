// Going on: at once, once, never into your typing or a hand-off.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { counted, decide, fresh } from '../hooks/going'
import { newState, sendOn } from '../hooks/keeper'
import { World } from './world'
setDefaultTimeout(120_000)
const on = (w: World): World => { w.store.set('goon', { v: true, n: 1 }); return w }
const list = (p: any, n: number, done: number) => p.tool('TodoWrite', { todos: Array.from({ length: n }, (_, i) => ({ content: `Part ${i + 1}`, status: i < done ? 'completed' : i === done ? 'in_progress' : 'pending' })) })
const until = async (w: World, ok: () => boolean, most: number) => { let t = 0; for (; !ok() && t < most; t += 100) await w.advance(100); return t }
const goes = (p: any) => p.prompts.filter((t: string) => t.includes('(lanterns-go)')).length

test('F6: the next message follows a reply within 3 seconds, 20 times, also with a slow or refusing store', async () => {
  const took: number[] = []
  for (const [lag, isLocked] of [[0, false], [100, false], [300, false], [0, true]] as const) {
    const w = on(new World()); await w.boot('panel'); const a = await w.boot('a'); void a.say('Do it', 1e9, undefined, true); await w.advance(2000); await list(a, 12, 1)
    for (let i = 0; i < 5; i++) {
      await until(w, () => a.turn !== undefined, 30_000)
      await w.advance(2000); await list(a, 12, i + 2)
      w.lag = lag; if (isLocked) w.isLocked = (k: string) => !k.startsWith('v:')
      a.saying = 'Part done.'; a.isEnding = true
      await until(w, () => a.turn === undefined, 30_000)
      const n = goes(a)
      took.push(await until(w, () => goes(a) > n, 30_000))
      w.lag = 0; w.isLocked = () => false
    }
    expect([lag, isLocked, goes(a)]).toEqual([lag, isLocked, 5])
  }
  console.log('delays ms', took.join(' '))
  expect(took.length).toBe(20); expect(Math.max(...took)).toBeLessThan(3000)
})

test('F6: a reload at any moment around the send gives one message, not two', async () => {
  for (let at = 0; at <= 2400; at += 300) {
    const w = on(new World()); await w.boot('panel'); const a = await w.boot('a'); void a.say('Do it', 1e9, undefined, true); await w.advance(2000); await list(a, 6, 1); await a.finish('One part done.')
    const n = goes(a); await w.advance(at); await a.update(w.dirOf('a')); await w.advance(8000)
    expect([at, n <= 1, goes(a)]).toEqual([at, true, 1])
  }
})

// ---- the send alone, against a stand-in ----
let nth = 0
function desk() {
  const id = 'u' + ++nth, store = new Map<string, { v: any; n: number }>(), sent: string[] = [], timers: { at: number; done: () => void }[] = []
  const d: any = { now: 1_000_000, box: '', isTaken: false, turn: undefined, refuse: false, answer: 'hang', onSave: () => {} }
  const me: any = { id, steps: [{ id: 1, text: 'x', status: 'todo' }, { id: 2, text: 'y', status: 'todo' }], state: 'rest', go: { ...fresh(), end: { at: d.now - 5000, why: 'answer' } } }
  const $: any = {
    clock: { now: async () => d.now, sleep: (ms: number) => new Promise<void>(done => { timers.push({ at: ms, done }) }), after: () => {} },
    store: {
      get: async (k: string, o?: any) => { const c = store.get(k); return o?.isVersioned ? (c ? { value: c.v, version: c.n } : undefined) : c?.v },
      set: async (k: string, v: any, o?: any) => { if (d.refuse) throw new Error('refused'); const c = store.get(k); if (o?.ifVersion !== undefined && o.ifVersion !== (c?.n ?? 0)) return { isSet: false }; store.set(k, { v, n: (c?.n ?? 0) + 1 }); return { isSet: true } },
      delete: async (k: string) => { store.delete(k); return { isDeleted: true } },
    },
    prompt: { read: async () => ({ text: d.box, cursor: 0 }), submit: ({ text }: any) => { sent.push(text); return d.answer === 'drop' ? Promise.resolve({ drop: 'not now' }) : new Promise(() => {}) } },
  }
  const copy = (mine = me) => ({ k: newState(), me: () => mine, turnId: () => d.turn, isHeld: () => false, isOrdered: async () => false, isTaken: () => d.isTaken, jobs: new Map(), helpers: new Set<string>(), waits: new Set<string>(), limits: () => [], wokeAt: () => 0, loadedAt: () => 0, save: async () => { d.onSave() }, close: async () => {}, say: () => {} })
  const tick = () => new Promise(r => setImmediate(r))
  return { d, me, $, sent, copy, send: async (seat: any) => { await sendOn($, seat); await tick(); await tick() } }
}

test('F6: one message for one ending: a message not yet answered, two copies, a store that refuses', async () => {
  const a = desk(), s = a.copy()
  await a.send(s); for (const ms of [500, 70_000, 200_000]) { a.d.now += ms; await a.send(s) }
  expect(a.sent.length).toBe(1)
  const b = desk(), other = JSON.parse(JSON.stringify(b.me))
  await Promise.all([b.send(b.copy()), b.send(b.copy(other))])
  expect(b.sent.length).toBe(1)
  const c = desk(); c.d.refuse = true; const t = c.copy()
  await c.send(t); c.d.now += 500; await c.send(t)
  expect(c.sent.length).toBe(1)
})

test('F6: a demand or a reply that arrives in the same moment, and your typing, hold it back and spend nothing', async () => {
  for (const how of ['demand', 'reply']) {
    const a = desk(); a.me.state = 'ask'; a.me.go.end.at = a.d.now - 130_000
    a.d.onSave = () => { if (how === 'demand') a.d.isTaken = true; else a.d.turn = 't' }
    await a.send(a.copy())
    expect([how, a.sent.length, a.me.go.asked ?? 0, a.me.go.sent]).toEqual([how, 0, 0, undefined])
  }
  const b = desk(), s = b.copy(); b.d.box = 'Please al'
  await b.send(s); b.d.now += 30_000; b.d.box = 'Please also'; await b.send(s); b.d.now += 59_000; await b.send(s)
  expect(b.sent.length).toBe(0)
  b.d.now += 2000; await b.send(s); expect(b.sent.length).toBe(1)
  // Turned down by the app: the one message for the question is not used up.
  const c = desk(); c.me.state = 'ask'; c.me.go.end.at = c.d.now - 130_000; c.d.answer = 'drop'
  await c.send(c.copy()); expect([c.sent.length, c.me.go.asked ?? 0]).toEqual([1, 0])
})

test('F9b: a session that has handed off is never sent on, also when you wrote in it during the hand-off; what you write after it sets it going again', async () => {
  for (const when of ['during', 'after']) {
    const w = on(new World()); w.files = ['/c/skills/handoff/SKILL.md']; const panel = await w.boot('panel'), a = await w.boot('a')
    void a.say('Do it', 1e9, undefined, true); await w.advance(2000); await list(a, 6, 1); await a.finish('One part done.')
    await w.advance(5000); await a.finish('Two parts done.')
    void a.say('/handoff', 1e9, undefined, true); await w.advance(2000)
    if (when === 'after') await a.finish('Saved.')
    else { a.turn.isAborted = true; a.turn.stop?.(); a.turn = undefined; await w.advance(100) }
    void a.say('one more thing', 1e9, undefined, true); await w.advance(2000); await list(a, 6, 2); await a.finish('Did that.')
    const n = goes(a); await w.advance(3 * 3_600_000)
    if (when === 'during') expect([when, goes(a) - n, w.val('s:a').go.handed]).toEqual([when, 0, true])
    else { expect(goes(a) - n).toBeGreaterThan(0); expect(w.val('s:a').go.handed).toBeUndefined() }
  }
})

test('aside: the message to work beside a job comes at most once in 10 minutes unless a job ended, and free steps are not left lying', () => {
  const steps = (done: number) => Array.from({ length: 9 }, (_, i) => ({ id: i, text: 'p', status: i < done ? 'done' : 'todo' })) as any
  const beat = (done: number) => ({ id: 'a', state: 'rest', steps: steps(done) }) as any
  const facts = (jobIds: string[]) => ({ isOn: true, isAwaited: true, hasJob: true, jobIds, limits: [] })
  const after = { ...fresh(), asideAt: 0, asideJobs: ['j1'], done: 1, open: 8, isOn: true }
  // The reply beside the job finished a step: steps are free, and it gets the short message.
  const moved = { ...counted(after, steps(2), 3), end: { at: 60_000, why: 'answer' as const } }
  const w1: any = decide(beat(2), moved, facts(['j1']), 62_000)
  expect([w1.do, !!w1.isAside, w1.isPlain, w1.why]).toEqual(['go', false, true, 'Going on'])
  // That one only waits: no failure, and nothing more until the ten minutes are over.
  const waits = { ...counted({ ...moved, isOn: true, wasAside: true }, steps(2), 0), end: { at: 120_000, why: 'answer' as const } }
  expect(waits.idle).toBe(0)
  const w2: any = decide(beat(2), waits, facts(['j1']), 130_000)
  expect([w2.do, w2.isAside, w2.at]).toEqual(['later', true, 600_000])
  expect((decide(beat(2), waits, facts(['j1']), 600_000) as any).do).toBe('go')
  // A job has ended since: said at once.
  const w3: any = decide(beat(2), waits, facts(['j2']), 130_000)
  expect([w3.do, w3.isAside, !!w3.isPlain]).toEqual(['go', true, false])
})

test('aside, in a session: three steps finished in two minutes beside a job bring one such message', async () => {
  const w = on(new World()); await w.boot('panel'); const a = await w.boot('a'); void a.say('Do it', 1e9, undefined, true); await w.advance(2000); await list(a, 9, 1); await a.shell('s1', 'cargo run --bin full_run')
  for (let i = 2; i < 6; i++) { await until(w, () => a.turn !== undefined, 30_000); await w.advance(1000); await a.tool('Bash', { command: 'npm test' }); await list(a, 9, i); await a.finish('Part done.') }
  await until(w, () => a.turn !== undefined, 30_000)
  expect(a.prompts.filter((t: string) => t.includes('a background job of yours is still running')).length).toBe(1)
  // Every finished step left free work, so it was never left sitting.
  expect(goes(a)).toBeGreaterThanOrEqual(4)
})
