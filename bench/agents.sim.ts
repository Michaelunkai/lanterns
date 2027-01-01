// Sub-agents: a number per session and for all, heard once, and Stop agents that ends them all and lets the session go on.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World, type Opt } from './world'
import { nameOf, numberText, orderFor, pressed, stopText, wordDue } from '../hooks/agents'
import { wordSteps } from '../hooks/plan'
setDefaultTimeout(60_000)

const plan = (p: any) => p.tool('TodoWrite', { todos: [{ content: 'Read it', status: 'completed' }, { content: 'Build the scanner', status: 'in_progress' }, { content: 'Test it', status: 'pending' }] })
const world = () => { const w = new World(); w.isOwn = (f: string) => f.includes('/lanterns/queue/') || f.endsWith('/lanterns/agents.txt'); return w }
const busy = async (w: World, id: string, o?: Opt) => { const p = await w.boot(id, o); void p.say('Do ' + id); await w.advance(2000); await plan(p); return p }
/** A sub-agent as the app starts it: the mod hears its turn begin. */
const help = (p: any, id: string) => { p.helper(id); void p.fire('turn.start', { agentId: id, turnId: 'h' + id, text: '' }, async (e: any) => ({ turnId: e.turnId })) }
/** What it was told about sub-agents, beside results, prompts, or as a message of its own. */
const heard = (p: any, what = /run up to \d+ sub-agent|use no sub-agents|stopped (your|the use of) sub-agents/) => [...p.notes, ...p.submits].filter((x: string) => what.test(x))
const NUMBER = /run up to (\d+) sub-agent/, STOP = /stopped (your|the use of) sub-agents/

test('plain: the newer of the two numbers holds, and the latest Stop of either', () => {
  expect(orderFor({ n: 2, at: 5, by: '' }, { n: 4, at: 9, by: '' })!.n).toBe(4)
  expect(orderFor({ n: 2, at: 12, by: '' }, { n: 0, at: 9, by: '', stopAt: 9 })).toMatchObject({ n: 2, stopAt: 9 })
  expect(pressed({ n: 0, at: 1, by: '' }, { by: -1 }, 5, '').n).toBe(0)
  expect(pressed({ n: 98, at: 1, by: '' }, { by: 5 }, 5, '').n).toBe(103)
  expect(wordDue({ n: 0, at: 5, by: '' }, {}, 0)).toBeUndefined()
  expect(wordDue({ n: 0, at: 5, by: '', stopAt: 5 }, {}, 9)).toBeUndefined()
  expect(wordDue({ n: 0, at: 5, by: '', stopAt: 5 }, {}, 1)).toBe('stop')
})
test('plain: its words are never taken for steps, and a name is clear words, never an id or a cut word', () => {
  for (const t of [numberText(3), numberText(0), stopText(['Step 2: build', 'Step 3: test'], 0), stopText([], 2)]) expect(wordSteps(t)).toEqual([])
  expect(nameOf('step 4:  read the   scanner')).toBe('Step 4: read the scanner')
  expect(nameOf('a1b2c3d4e5f6a7b8', 'Explore')).toBe('Explore sub-agent')
  expect(nameOf('', 'general-purpose')).toBe('Sub-agent')
  const long = nameOf('Look through every file of the scanner and write down which of them still use the old way of reading')
  expect(long.length).toBeLessThanOrEqual(60); expect('Look through every file of the scanner and write down which of them'.startsWith(long)).toBe(true)
})

test('a number is there at once, reaches the session once at its next action, and not again after a reload', async () => {
  const w = world(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(3000)
  for (let i = 0; i < 3; i++) await panel.press('crew-more-a')
  expect(await panel.text()).toContain('It hears this at its next action')
  expect(w.val('ag:a').n).toBe(3)
  const turn = a.turn
  await w.advance(20_000)
  expect(heard(a).length).toBe(1); expect(NUMBER.exec(heard(a)[0])![1]).toBe('3')
  expect(a.turn).toBe(turn); expect(a.prompts.length).toBe(1)
  await a.update('../hooks'); await w.advance(30_000)
  expect(heard(a).length).toBe(1)
  expect(await panel.text()).toContain('Up to 3 at once, a step each')
  await panel.press('crew-five-a'); await w.advance(20_000)
  expect(heard(a).length).toBe(2); expect(NUMBER.exec(heard(a)[1])![1]).toBe('8')
  await a.compact(); await w.advance(20_000)
  expect(heard(a).length).toBe(3)
})
test('results that come in together carry it once', async () => {
  const w = world(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(3000)
  await panel.press('crew-more-a'); await w.advance(100); w.toolMs = 60_000; await w.advance(3000)
  await Promise.all([1, 2, 3, 4].map(() => a.tool('Bash', { command: 'ls' })))
  expect(heard(a).length).toBe(1)
})
test('0 means none: said once, and nothing is said where nothing was set', async () => {
  const w = world(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(3000)
  await panel.press('crew-more-a'); await panel.press('crew-less-a'); await w.advance(20_000)
  expect(heard(a)).toEqual([])
  await panel.press('crew-more-a'); await w.advance(20_000); await panel.press('crew-less-a'); await w.advance(20_000)
  expect(heard(a).length).toBe(2); expect(heard(a)[1]).toContain('use no sub-agents')
  expect(await panel.has('crew-stop-a')).toBe(false)
})
test('Stop agents ends every one within a second, the main reply runs on, and it is told once', async () => {
  const w = world(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(3000)
  for (let i = 0; i < 3; i++) await panel.press('crew-more-a')
  await w.advance(12_000); for (const h of ['h1', 'h2', 'h3']) a.helper(h)
  await a.shell('b1', 'npm run dev'); await w.advance(9000)
  expect(w.val('s:a').kids.filter((k: any) => k.kind === 'agent')).toMatchObject([{ id: 'h1', name: 'Helper h1', state: 'work' }, { id: 'h2' }, { id: 'h3' }])
  expect(w.val('s:a').kids.find((k: any) => k.kind === 'job')).toMatchObject({ id: 'b1', name: 'Npm run dev', state: 'work' })
  expect(await panel.text()).toContain('3 running')
  const turn = a.turn
  await panel.press('crew-stop-a'); await w.advance(1000)
  expect(a.agents.size).toBe(0); expect(a.bg.size).toBe(1); expect(a.turn).toBe(turn); expect(turn.isAborted).toBeFalsy()
  await w.advance(20_000)
  expect(a.turn).toBe(turn)
  expect(heard(a, STOP).length).toBe(1); for (const h of ['Helper h1', 'Helper h2', 'Helper h3', 'go on with their steps yourself']) expect(heard(a, STOP)[0]).toContain(h)
  expect(w.val('ag:a').n).toBe(0)
  expect(w.val('s:a').kids.filter((k: any) => k.kind === 'agent').map((k: any) => k.state)).toEqual(['stopped', 'stopped', 'stopped'])
  await a.update('../hooks'); await w.advance(30_000); expect(heard(a, STOP).length).toBe(1)
  await w.advance(200_000); expect((w.val('s:a').kids ?? []).filter((k: any) => k.kind === 'agent')).toEqual([])
})
test('a session that stood waiting for its sub-agents goes on by itself after Stop, by one message', async () => {
  const w = world(); w.store.set('goon', { v: false, n: 1 }); const panel = await w.boot('panel'); const a = await busy(w, 'a')
  help(a, 'h1'); help(a, 'h2'); await w.advance(1000); await a.finish('They work on it now.'); await w.advance(6000)
  expect(a.turn).toBeUndefined()
  const n = a.submits.length
  await panel.press('crew-stop-a'); await w.advance(6000)
  expect(a.agents.size).toBe(0)
  expect(a.submits.slice(n).filter((t: string) => STOP.test(t)).length).toBe(1)
  expect(a.turn).toBeDefined()
  await w.advance(30_000); expect(heard(a, STOP).length).toBe(1)
  expect(w.val('s:a').steps.map((s: any) => s.text)).toEqual(['Read it', 'Build the scanner', 'Test it'])
})
test('the same while going on by itself is on: told once, whichever of the two messages comes first', async () => {
  const w = world(); const panel = await w.boot('panel'); const a = await busy(w, 'a')
  help(a, 'h1'); await a.finish('It works on it now.'); await panel.press('crew-stop-a'); await w.advance(60_000)
  expect(a.agents.size).toBe(0); expect(a.turn).toBeDefined(); expect(heard(a, STOP).length).toBe(1)
})
test('one it starts before it has heard of the Stop is not started, and says why', async () => {
  const w = world(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); help(a, 'h1'); await w.advance(4000); w.toolMs = 60_000; await w.advance(5000)
  await panel.press('crew-stop-a'); await w.advance(600)
  const r = await a.tool('Agent', { description: 'Step 2', prompt: 'x' })
  expect(r.deny).toContain('stopped your sub-agents')
  expect((await a.tool('Agent', { description: 'Step 2', prompt: 'x' })).deny).toBeUndefined()
  expect(heard(a, STOP).length).toBe(0)
})
test('one the app does not end sends no further request', async () => {
  const w = world(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); help(a, 'h1'); await w.advance(5000)
  // The app forgets how to stop it: it stays in the list and its loop runs on.
  const g = a.agents.get('h1'); g.kill = () => 0; const old = a.agents.delete.bind(a.agents); a.agents.delete = (k: string) => (k === 'h1' ? true : old(k))
  await panel.press('crew-stop-a'); await w.advance(12_000)
  let asked = 0
  const gen = a.fire('turn.step', { turnId: 'hh1', index: 9, agentId: 'h1' }, async function* () { asked++; return { toolUses: [] } })
  let r = await gen.next(); while (!r.done) r = await gen.next()
  expect(asked).toBe(0)
})
test('for all at once: the number and the Stop reach every session; one without Lanterns is skipped, with a word', async () => {
  const w = world(); const panel = await w.boot('panel'); const s = [await busy(w, 'a'), await busy(w, 'b')]
  const x = w.plain('x'); void x.say('Do x'); await w.advance(6000)
  await panel.press('crew-more-all'); await panel.press('crew-more-all'); await w.advance(20_000)
  for (const p of s) { expect(heard(p).length).toBe(1); expect(NUMBER.exec(heard(p)[0])![1]).toBe('2') }
  await panel.press('crew-more-all'); expect(await panel.text()).toMatch(/Skipped: ".*x.*" runs without Lanterns/)
  await panel.press('crew-more-a'); await w.advance(20_000)
  expect(NUMBER.exec(heard(s[0]).at(-1))![1]).toBe('4'); expect(NUMBER.exec(heard(s[1]).at(-1))![1]).toBe('3')
  for (const p of s) { p.helper('h' + p.id); p.helper('k' + p.id) }
  await w.advance(6000)
  await panel.press('crew-stop-all'); await w.advance(1000)
  for (const p of s) { expect(p.agents.size).toBe(0); expect(p.turn).toBeDefined() }
  await w.advance(20_000)
  for (const p of s) expect(heard(p, STOP).length).toBe(1)
  expect(x.turn).toBeDefined(); expect(w.stops).toEqual([]); expect(w.revived).toEqual([])
  await panel.press('crew-more-app:local_x'); await w.advance(100)
  expect(await panel.text()).toContain('it was skipped')
  // One that begins later has nothing to be told of that Stop.
  const late = await busy(w, 'late'); await w.advance(20_000); expect(heard(late)).toEqual([])
})
test('a number set on one card alone: Stop agents on top is there too, and ends it', async () => {
  const w = world(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await busy(w, 'b'); await w.advance(3000)
  expect(await panel.has('crew-stop-all')).toBe(false)
  await panel.press('crew-more-a'); await w.advance(12_000); a.helper('h1'); await w.advance(3000)
  expect(await panel.text()).toContain('1 session has a number of its own')
  await panel.press('crew-stop-all'); await w.advance(1000)
  expect(a.agents.size).toBe(0); expect(orderFor(w.val('ag:a'), w.val('ag:all'))!.n).toBe(0)
  await w.advance(20_000); expect(heard(a, STOP).length).toBe(1)
  expect(await panel.has('crew-stop-all')).toBe(false); expect(await panel.has('crew-stop-a')).toBe(false)
})
test('a paused session keeps still, and a store that is busy loses no press', async () => {
  const w = world(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(3000)
  await panel.press('hold-a'); await w.advance(3000); const used = a.requests
  await panel.press('crew-more-a'); await w.advance(20_000); expect(a.requests).toBe(used); expect(heard(a)).toEqual([])
  await panel.press('hold-a'); await w.advance(20_000); expect(heard(a, NUMBER).length).toBe(1)
  let n = 0; w.isLocked = () => n++ % 2 === 0
  for (let i = 0; i < 4; i++) await panel.press('crew-more-a')
  await w.advance(30_000)
  expect(w.val('ag:a').n).toBe(5); expect(NUMBER.exec(heard(a, NUMBER).at(-1))![1]).toBe('5')
})
test('a sub-agent row says what it does and how far its own list is', async () => {
  const w = world(); await w.boot('panel'); const a = await busy(w, 'a'); help(a, 'h1'); await w.advance(3000)
  await a.tool('TodoWrite', { agentId: 'h1', todos: [{ content: 'One', status: 'completed' }, { content: 'Two', status: 'in_progress' }] })
  await a.tool('Read', { agentId: 'h1', file_path: 'C:/x/scanner.ts' }); await w.advance(300)
  await w.advance(3500)
  expect(w.val('s:a').kids[0]).toMatchObject({ id: 'h1', kind: 'agent', done: 1, of: 2 })
  expect(w.val('s:a').kids[0].doing).toBeTruthy()
  expect(w.val('s:a').steps.length).toBe(3)
})

test('for all sessions: one at work, one that waits for its own job and one at rest with open steps are all told, each once; a finished one is not woken', async () => {
  const w = world(); const panel = await w.boot('panel'); await w.advance(3000); await panel.press('goon').catch(() => 0)
  const a = await busy(w, 'a'), b = await busy(w, 'b'), c = await busy(w, 'c'), d = await busy(w, 'd')
  await b.shell('s1', 'restore everything'); await b.finish('I wait for the restore.'); await c.finish('That was part one.')
  await d.tool('TodoWrite', { todos: [{ content: 'Read it', status: 'completed' }] }); await d.finish('All done.'); await w.advance(5000)
  await panel.press('crew-five-all'); await w.advance(20_000)
  for (const p of [a, b, c]) { expect([p.id, heard(p, NUMBER).length]).toEqual([p.id, 1]); expect(NUMBER.exec(heard(p, NUMBER)[0])![1]).toBe('5') }
  expect(b.turn).toBeDefined(); expect(heard(d)).toEqual([])
})
test('told beside a result of a reply you then stopped: it is told again with your next message, and a stopped session is not started by it', async () => {
  const w = world(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(3000)
  await panel.press('crew-more-a'); await w.advance(8000); expect(heard(a, NUMBER).length).toBe(1)
  await a.stop(); await w.advance(60_000); expect(heard(a, NUMBER).length).toBe(1); expect(a.turn).toBeUndefined()
  void a.say('Go on', 1e9, undefined, true); await w.advance(8000); expect(heard(a, NUMBER).length).toBe(2)
})
