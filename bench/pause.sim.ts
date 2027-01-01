import { expect, test } from 'bun:test'
import { World, type Opt } from './world'
import { setDefaultTimeout } from 'bun:test'
setDefaultTimeout(60_000)
const plan = (p: any) => p.tool('TodoWrite', { todos: [{ content: 'Read it', status: 'completed' }, { content: 'Build the scanner', status: 'in_progress' }, { content: 'Test it', status: 'pending' }] })
const busy = async (w: World, id: string, o?: Opt) => { const p = await w.boot(id, o); void p.say('Do ' + id); await w.advance(2000); await plan(p); return p }

test('pause stops a session at once, helpers and background too, and uses nothing until resume', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a')
  a.helper('h1'); await a.shell('b1', 'npm run dev'); await w.advance(20_000)
  expect(a.requests).toBeGreaterThan(3)
  await panel.press('hold-a'); await w.advance(1000)
  const used = a.requests, ran = a.ran
  expect(w.val('s:a').hold.isStopped).toBe(true)
  expect([a.turn, a.agents.size, a.bg.size]).toEqual([undefined, 0, 0])
  await w.advance(3_600_000 * 5)
  expect(a.requests).toBe(used); expect(a.ran).toBe(ran)
  await w.advance(3000); expect(await panel.text()).toContain('Paused')
  await panel.press('hold-a'); await w.advance(6000)
  expect(a.requests).toBeGreaterThan(used)
  const said = a.prompts.at(-1)
  for (const s of ['Carry on exactly where you left off', 'step 2 of 3: Build the scanner', 'npm run dev', 'Helper h1']) expect(said).toContain(s)
  expect(a.prompts.length).toBe(2)
  expect(w.val('s:a').hold).toBeUndefined()
})
test('pause all, resume all, one button by state', async () => {
  const w = new World(); const panel = await w.boot('panel'); const s = [await busy(w, 'a'), await busy(w, 'b'), await busy(w, 'c')]
  await w.advance(4000); expect(await panel.text()).toContain('Pause all 3')
  await panel.press('all'); await w.advance(4000)
  const used = s.map(p => p.requests)
  expect(await panel.text()).toContain('Resume all 3')
  await w.advance(3_600_000); expect(s.map(p => p.requests)).toEqual(used)
  await panel.press('all'); await w.advance(9000)
  s.forEach((p, i) => { expect(p.requests).toBeGreaterThan(used[i]!); expect(p.prompts.length).toBe(2) })
  expect(await panel.text()).toContain('Pause all 3')
})
test('a restart in between: paused stays paused, resume all reopens every one exactly once', async () => {
  const w = new World(); let panel = await w.boot('panel'); const a = await busy(w, 'a'); const b = await busy(w, 'b')
  await w.advance(4000); await panel.press('all'); await w.advance(3000)
  await a.quit(); b.kill(); panel.kill(); await w.advance(3_600_000 * 30)
  panel = await w.boot('panel'); await w.advance(4000)
  expect(await panel.text()).toContain('Resume all 2')
  await panel.press('all'); await w.advance(12_000)
  expect(w.revived.sort()).toEqual(['a', 'b'])
  for (const id of ['a', 'b']) { const p = w.procs.get(id); expect(p.requests).toBeGreaterThan(0); expect(p.prompts.length).toBe(2); expect(p.prompts[1]).toContain('Claude was closed in between'); expect(w.val('s:' + id).steps.length).toBe(3) }
})
test('cut off by a reboot without a pause: resume brings it back too', async () => {
  const w = new World(); let panel = await w.boot('panel'); const a = await busy(w, 'a'); const b = await busy(w, 'b'); await w.advance(30_000)
  a.kill(); await b.quit(); panel.kill(); await w.advance(600_000)
  panel = await w.boot('panel'); await w.advance(4000)
  await panel.press('all'); await w.advance(9000)
  expect(w.revived.sort()).toEqual(['a', 'b'])
  expect(w.procs.get('a').prompts[1]).toContain('cut off')
})
test('one reopened by hand while paused still uses nothing, and a message waits unread', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(4000)
  await panel.press('hold-a'); await w.advance(2000); a.kill(); await w.advance(100_000)
  const a2 = await w.boot('a'); void a2.say('are you there?'); await w.advance(60_000)
  expect(a2.requests).toBe(0); expect(w.val('s:a').hold.isStopped).toBe(true); expect(w.toasts.join()).toContain('paused')
  await panel.press('hold-a'); await w.advance(6000)
  expect(a2.requests).toBeGreaterThan(0); expect(a2.prompts.at(-1)).toContain('still unanswered')
})
test('a session that ignores the first stop is not called paused until it stops', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a', { stubborn: 3 }); await w.advance(4000)
  const orig = a.turn; await panel.press('hold-a'); await w.advance(500)
  expect(w.val('s:a').hold.isStopped).toBe(false)
  await w.advance(3000); expect(orig.isAborted || a.turn === undefined).toBe(true); expect(w.val('s:a').hold.isStopped).toBe(true)
})
test('one that waits for your answer: the question is asked again', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a')
  a.ask('Which colour?'); await w.advance(500); expect(w.val('s:a').state).toBe('ask')
  await panel.press('hold-a'); await w.advance(1500)
  const used = a.requests; await w.advance(600_000); expect(a.requests).toBe(used)
  await panel.press('hold-a'); await w.advance(3000)
  expect(a.prompts.at(-1)).toContain('Which colour?')
})
test('one with nothing under way resumes without a word', async () => {
  const w = new World(); const a = await w.boot('a'); w.store.set('p:a', { v: { want: 'pause', at: w.now }, n: 1 }); await w.advance(1000)
  expect(w.val('s:a').hold.isStopped).toBe(true)
  w.store.set('p:a', { v: { want: 'run', at: w.now }, n: 2 }); await w.advance(3000)
  expect(a.prompts.length).toBe(0); expect(a.requests).toBe(0); expect(w.val('s:a').hold).toBeUndefined()
})
test('when the app will not reopen a session it stays paused and says so', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(4000); await panel.press('hold-a'); await w.advance(2000); a.kill(); await w.advance(100_000)
  w.refuse = true; await panel.press('hold-a'); await w.advance(4000)
  expect(w.toasts.at(-1)).toContain('could not be opened'); expect(await panel.text()).toContain('Paused')
})
test('pause and resume of the session you are in, and quick presses', async () => {
  const w = new World(); const a = await busy(w, 'a'); await w.advance(4000)
  await a.press('hold-a'); await w.advance(1000); expect(a.turn).toBeUndefined()
  await a.press('hold-a'); await w.advance(1000); expect(a.turn).toBeDefined(); await a.press('hold-a'); await w.advance(1500)
  const used = a.requests; await w.advance(60_000); expect(a.requests).toBe(used)
})
test('a session on the old version has both buttons, and a press says what is needed', async () => {
  const w = new World(); const panel = await w.boot('panel')
  w.store.set('s:old', { v: { v: 1, id: 'old', title: 'Old', folder: 'x', state: 'work', at: w.now, moved: w.now, startedAt: 0, ms: 0, turn: 0, steps: [], first: 0, helpers: 0 }, n: 1 }); await w.advance(4000)
  expect(await panel.has('hand-old')).toBe(true); await panel.press('hold-old'); await w.advance(1000); const t = await panel.text(); expect(t).toContain('was not paused'); expect(t).not.toContain('Paused')
})

test('reopened under a new id, a session keeps its pause, its steps and its place', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(4000)
  await panel.press('hold-a'); await w.advance(2000); a.kill(); await w.advance(200_000)
  const z = await w.boot('z', { lid: 'local_a' }); await w.advance(3000)
  expect(w.val('s:a')).toBeUndefined(); expect(w.val('s:z').steps.length).toBe(3); expect(w.val('s:z').hold.isStopped).toBe(true)
  await w.advance(3000); await panel.press('hold-z'); await w.advance(3000); expect(z.requests).toBeGreaterThan(0); expect(z.prompts.at(-1)).toContain('Build the scanner')
})

test('handoff ends the reply under way, runs the command once in that session only, and reads as handed off', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); const b = await busy(w, 'b'); await w.advance(6000)
  await panel.press('hand-a'); await w.advance(60_000)
  expect(a.ranCommands).toEqual(['handoff']); expect(b.ranCommands).toEqual([]); expect(b.turn).toBeDefined()
  expect(w.val('s:a').handoff.state).toBe('done'); expect(await panel.has('hold-a')).toBe(false); expect(await panel.has('hand-a')).toBe(false)
  const used = a.requests; await w.advance(600_000); expect(a.requests).toBe(used)
})
test('handoff on a paused session runs, then it is paused again', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(6000)
  await panel.press('hold-a'); await w.advance(4000); const used = a.requests
  await panel.press('hand-a'); await w.advance(60_000)
  expect(a.ranCommands).toEqual(['handoff']); expect(a.requests).toBe(used + 3)
  expect(w.val('s:a').hold.isStopped).toBe(true); expect(await panel.text()).toContain('Handed off, still paused')
  void a.say('hello'); await w.advance(30_000); expect(a.requests).toBe(used + 3)
})
test('a session closed by its own handoff is not offered for resume', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(6000)
  await panel.press('hand-a'); await w.advance(4000); a.kill(); await w.advance(200_000); expect(await panel.has('hold-a')).toBe(false); expect(await panel.has('all')).toBe(false)
})
// Since 0.12.1 one press runs the command at once; a second press within three seconds is the same click.
test('handall and alloff run at one press, once, in the session you clicked in', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(4000)
  for (const cmd of ['handall', 'alloff']) {
    await panel.press('all-' + cmd); await panel.press('all-' + cmd); await w.advance(60_000)
    expect(panel.ranCommands.filter((x: string) => x === cmd).length).toBe(1)
  }
  expect(a.ranCommands).not.toContain('handall'); expect(a.ranCommands).not.toContain('alloff')
})
test('a command that does not exist is said so, and nothing goes to Claude', async () => {
  const w = new World(); w.commands = []; const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(4000)
  await panel.press('all-alloff'); await w.advance(1000); await panel.press('all-alloff'); expect(await panel.text()).toContain('There is no /alloff command'); expect(panel.requests).toBe(0)
  const n = a.prompts.length; await panel.press('hand-a'); await w.advance(4000); expect(await panel.text()).toContain('There is no /handoff command here'); expect(a.prompts.length).toBe(n); expect(a.turn).toBeDefined()
})
test('it finds a command that a plugin brings under its own name', async () => {
  const w = new World(); w.commands = ['anthropic-skills:handoff']; const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(4000)
  await panel.press('hand-a'); await w.advance(60_000); expect(a.ranCommands).toEqual(['anthropic-skills:handoff'])
})

const twice = async (w: World, p: any, cmd: string) => { await p.press('all-' + cmd); await w.advance(900); await p.press('all-' + cmd) }
test('alloff: one run hands off every running session, this one too, and leaves idle ones alone', async () => {
  const w = new World(); const panel = await busy(w, 'panel'); const a = await busy(w, 'a'); const b = await w.boot('b'); await b.shell('job', 'npm run dev'); const c = await w.boot('c'); await w.advance(6000)
  await twice(w, panel, 'alloff'); await w.advance(90_000)
  expect([panel, a, b, c].map(p => p.ranCommands)).toEqual([['alloff'], [], [], []]); expect(panel.routes).toEqual(['plain'])
  for (const id of ['panel', 'a', 'b']) expect(w.val('s:' + id).handoff?.state).toBe('done')
  expect(w.val('s:c').handoff).toBeUndefined(); expect(await panel.has('hold-a')).toBe(false); expect(await panel.has('hand-a')).toBe(false)
  const used = [panel, a, b, c].map(p => p.requests); await w.advance(600_000); expect([panel, a, b, c].map(p => p.requests)).toEqual(used)
})
test('handall never cuts a running reply, so the app still takes the turn for yours', async () => {
  const w = new World(); w.files = ['/c/skills/handall/SKILL.md']; const panel = await busy(w, 'panel'); const a = await busy(w, 'a'); await w.advance(6000)
  const turn = panel.turn
  await twice(w, panel, 'handall'); await w.advance(30_000)
  expect(panel.turn).toBe(turn); expect(panel.ranCommands).toEqual(['handall']); expect([w.started, w.refusals]).toEqual([3, 0])
  expect(panel.entered.at(-1)).toContain('Read /c/skills/handall/SKILL.md in full'); expect(panel.entered.at(-1)).toContain('$ARGUMENTS is empty')
  expect(a.turn).toBeDefined(); expect(a.ranCommands).toEqual([]); expect(w.val('s:panel').handoff).toBeUndefined()
})
test('handall in an idle session runs as the command you would type, with nothing sent beside it', async () => {
  const w = new World(); const panel = await w.boot('panel'); await twice(w, panel, 'handall'); await w.advance(60_000)
  expect(panel.ranCommands).toEqual(['handall']); expect(panel.routes).toEqual(['plain']); expect(panel.submits).toEqual([]); expect([w.started, w.refusals]).toEqual([3, 0])
})
test('a handall the reply did not take up runs as the command once it ends, once', async () => {
  const w = new World(); const panel = await w.boot('panel'); panel.isDeaf = true; void panel.say('Do panel', 8); await w.advance(6000)
  await twice(w, panel, 'handall'); await w.advance(300_000)
  expect(panel.ranCommands).toEqual(['handall']); expect(panel.routes.at(-1)).toBe('plain')
})
test('a handall still waiting when the reply ends arrives by itself and is not run a second time', async () => {
  const w = new World(); const panel = await w.boot('panel'); panel.isSlow = true; void panel.say('Do panel', 8); await w.advance(6000)
  await twice(w, panel, 'handall'); await w.advance(300_000)
  expect(panel.routes).not.toContain('plain'); expect(panel.prompts.filter((x: string) => x.startsWith('I pressed handall')).length).toBe(1)
})
test('a command that is on the disk but not in the list still runs, and your own wins over a plugin copy', async () => {
  const w = new World(); w.commands = ['handoff:handoff']; w.files = ['/c/skills/handoff/SKILL.md', '/c/skills/alloff/SKILL.md', '/c/skills/handall/SKILL.md']
  const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(4000); await panel.press('hand-a'); await w.advance(60_000); expect(a.ranCommands).toEqual(['handoff'])
  for (const cmd of ['alloff', 'handall']) { await twice(w, panel, cmd); expect(await panel.text()).not.toContain('There is no'); await w.advance(60_000); expect(panel.ranCommands).toContain(cmd) }
  const v = new World(); v.commands = ['anthropic-skills:handoff', '/Handoff']; v.files = []; const q = await v.boot('q'); const d = await busy(v, 'd'); await v.advance(4000); v.commands.push('Handoff'); await q.press('hand-d'); await v.advance(60_000); expect(d.ranCommands).toEqual(['Handoff'])
})
test('typed by hand it reads as handed off too, and a wake-up that does nothing leaves it so', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); a.turn.isAborted = true; a.turn.stop?.(); await w.advance(1000)
  void a.typed('handoff'); await w.advance(60_000); expect(w.val('s:a').handoff.state).toBe('done')
  void a.say('a job ended', 0); await w.advance(5000); expect(w.val('s:a').handoff.state).toBe('done'); expect(await panel.has('hand-a')).toBe(false)
  void a.say('carry on', 2); await w.advance(60_000); expect(w.val('s:a').handoff).toBeUndefined()
})
test('alloff leaves a paused session paused', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(6000); await panel.press('hold-a'); await w.advance(4000); const used = a.requests
  await twice(w, panel, 'alloff'); await w.advance(60_000); expect(a.requests).toBe(used); expect(w.val('s:a').hold.isStopped).toBe(true)
})

// ---- only what runs is shown ----
const cards = async (p: any) => { const out: string[] = []; const f = (x: any): void => { const k = String(x?.props?.key ?? ''); if (k.startsWith('box-')) out.push(k.slice(4).replace(/^app:local_/, '')); (x?.children ?? []).forEach?.(f) }; f(await p.tree()); return out.sort() }
/** Both buttons, on each card. */
const bare = async (p: any, cols = 60) => { const bad: string[] = []; const f = (x: any): void => { const k = String(x?.props?.key ?? ''); if (k.startsWith('box-')) { const s = JSON.stringify(x, (q, v) => (q === 'source' ? undefined : v)); for (const b of ['hold-', 'hand-']) if (!s.includes(`"key":"${b}${k.slice(4)}"`)) bad.push(b + k.slice(4)) } (x?.children ?? []).forEach?.(f) }; f(await p.tree(cols)); return bad }
test('an archived session goes within seconds, and does not come back when the app has 2000 others in its archive', async () => {
  const w = new World(); const panel = await busy(w, 'panel'); await busy(w, 'a'); await busy(w, 'b'); await busy(w, 'c'); await busy(w, 'd'); await w.advance(6000)
  expect(await cards(panel)).toEqual(['a', 'b', 'c', 'd', 'panel'])
  await panel.press('hold-c'); await panel.press('hold-d'); await w.advance(4000)
  for (const [id, isHard] of [['a', false], ['b', true], ['c', true]] as const) await w.archive(id, isHard)
  await w.procs.get('d').quit(); w.procs.get('d').isDeleted = true
  await w.advance(6000); expect(await cards(panel)).toEqual(['panel'])
  w.oldOnes = Array.from({ length: 2000 }, (_, i) => ({ id: 'z' + i, lid: 'local_z' + i, isArchived: true, last: w.now + i }))
  await w.advance(120_000); expect(await cards(panel)).toEqual(['panel'])
  w.isMute = true; await w.advance(200_000); expect(await cards(panel)).toEqual(['panel'])
  const later = await w.boot('later'); await w.advance(6000); expect(await cards(later)).toEqual(['panel'])
})
test('the last other session, archived: the app then answers in words, and its card still goes', async () => {
  const w = new World(); const panel = await w.boot('panel'); await busy(w, 'a'); await w.advance(6000); expect(await cards(panel)).toEqual(['a'])
  await w.archive('a', true); await w.advance(6000); expect(await cards(panel)).toEqual([]); expect(await panel.text()).toContain('Nothing is running')
})
test('finished, resting and closed sessions are not shown', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('go', 2); await w.advance(1000)
  await a.tool('TodoWrite', { todos: [{ content: 'One', status: 'in_progress' }] }); await a.tool('TodoWrite', { todos: [{ content: 'One', status: 'completed' }] }); await w.advance(3000); expect(await cards(panel)).toEqual(['a'])
  await w.advance(30_000); expect(await cards(panel)).toEqual([])
  const b = await busy(w, 'b'); b.turn.isAborted = true; b.turn.stop?.(); await w.boot('c'); await w.advance(9000); expect(await cards(panel)).toEqual([])
  const d = await busy(w, 'd'); await w.advance(6000); expect(await cards(panel)).toEqual(['d']); void d.quit(); d.isArchived = true; await w.advance(6000); expect(await cards(panel)).toEqual([])
})
test('a session that waits for you stays, and so does one with work in the background', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); a.ask('Which one?'); const b = await w.boot('b'); await b.shell('s1', 'npm run dev'); await w.advance(9000)
  expect(await cards(panel)).toEqual(['a', 'b']); expect(await panel.text()).toContain('Waits for its background job: npm run dev'); expect(await bare(panel)).toEqual([])
})
test('while the app gives no list: running and paused ones stay, one it had archived does not return', async () => {
  const w = new World(); const panel = await w.boot('panel'); await busy(w, 'a'); await busy(w, 'b'); await busy(w, 'x'); await w.advance(6000); await panel.press('hold-b'); await w.advance(4000)
  await w.archive('x', true); await w.advance(6000); w.isMute = true; await w.advance(150_000); expect(await cards(panel)).toEqual(['a', 'b'])
  w.isMute = false; await w.advance(6000); expect(await cards(panel)).toEqual(['a', 'b'])
})
test('a session that never learned its id in the app has one card, and it goes with it', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await w.boot('a', { noSelf: true } as any); void a.say('Do a'); await w.advance(9000); expect(await cards(panel)).toEqual(['a'])
  await w.archive('a', true); await w.advance(90_000); expect(await cards(panel)).toEqual([])
})
// ---- both buttons, on every card ----
test('every card carries both buttons, in every state and width', async () => {
  const w = new World(); const panel = await busy(w, 'panel'); const a = await busy(w, 'a'); await busy(w, 'b'); await busy(w, 'c'); const d = await busy(w, 'd'); d.ask('Which?'); await busy(w, 'e', { stubborn: 99 }); const p = w.plain('p'); void p.say('x'); await busy(w, 'cut')
  // A panel somebody looks at: with five sessions alive it reads the others' records every few seconds, and only while drawn.
  await w.advance(9000); await look(w, panel); await look(w, panel); await panel.press('hold-b'); await panel.press('hold-e'); await panel.press('hand-c'); w.procs.get('cut').kill()
  for (let i = 0; i < 40; i++) { await w.advance(700); for (const cols of [30, 38, 62, 110]) expect(await bare(panel, cols)).toEqual([]) }
  await w.advance(100_000); expect(await bare(panel)).toEqual([]); expect(await cards(panel)).toContain('cut'); void a
})
test('a session without this mod: Pause really stops it, Resume sets it going, handoff reaches it', async () => {
  const w = new World(); const panel = await w.boot('panel'); const p = w.plain('p'); void p.say('x'); await w.advance(9000); expect(await cards(panel)).toEqual(['p'])
  await panel.press('hold-app:local_p'); await w.advance(1000); expect(p.turn).toBeUndefined(); expect(await panel.text()).toContain('Paused')
  const used = p.requests; await w.advance(300_000); expect(p.requests).toBe(used); expect(await cards(panel)).toEqual(['p'])
  await panel.press('hold-app:local_p'); await w.advance(3000); expect(p.turn).toBeDefined(); expect(p.prompts.at(-1)).toContain('Carry on exactly where you left off'); expect(await panel.text()).not.toContain('Paused')
  await panel.press('hand-app:local_p'); await w.advance(3000); expect(p.prompts.at(-1)).toContain('/handoff'); expect(w.stops).toEqual(['p', 'p'])
  w.refuse = true; await w.advance(9000); await panel.press('hold-app:local_p'); await w.advance(1000); const t = await panel.text(); expect(t).toContain('was not paused: not allowed'); expect(t).not.toContain('Paused'); expect(p.turn).toBeDefined()
})
test('paused through the app, it stays paused when it opens again with this mod in it', async () => {
  const w = new World(); const panel = await w.boot('panel'); const p = w.plain('p'); void p.say('x'); await w.advance(9000); await panel.press('hold-app:local_p'); await w.advance(2000); p.kill()
  const q = await w.boot('p'); await w.advance(6000); void q.say('hello'); await w.advance(20_000); expect(q.requests).toBe(0); expect(await cards(panel)).toEqual(['p']); expect(await panel.text()).toContain('Paused')
  await panel.press('hold-p'); await w.advance(9000); expect(q.requests).toBeGreaterThan(0)
})
test('one that ignores Pause is stopped by the app, and only then called paused', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a', { isDeaf: true } as any); await w.advance(6000); await panel.press('hold-a'); await w.advance(3000); expect(await panel.text()).not.toContain('Paused'); expect(a.turn).toBeDefined()
  await w.advance(16_000); expect(w.stops).toEqual(['a']); expect(a.turn).toBeUndefined(); expect(await panel.text()).toContain('Paused')
})
// ---- a number for everything ----
const numbers = async (p: any) => { const bad: string[] = []; const f = (x: any): void => { const k = String(x?.props?.key ?? ''); if (k.startsWith('box-')) { const s = JSON.stringify(x, (q, v) => (q === 'source' ? undefined : v)); if (!/\b\d+ (min|h)\b|under 1 min/.test(s)) bad.push(k) } (x?.children ?? []).forEach?.(f) }; f(await p.tree()); return bad }
test('every running session has minutes from its first second to its last, with or without steps or this mod', async () => {
  const waits: number[] = []
  for (let k = 0; k < 10; k++) for (const kind of ['a', 'p']) {
    const w = new World(); const panel = await w.boot('panel'); const x = kind === 'a' ? await w.boot('a') : w.plain('p'); await w.advance(10_000 + k * 430); void x.say('Fix the login'); let t = 0
    const id = kind === 'a' ? 'box-a' : 'box-app:local_p'
    while (t < 9000 && !((await cards(panel)).includes(kind) && !(await numbers(panel)).includes(id))) { await w.advance(100); t += 100 }
    waits.push(t); expect(t).toBeLessThanOrEqual(kind === 'a' ? 2000 : 6000); if (k === 9) console.log(kind === 'a' ? 'with the mod' : 'app only', 'first number after', Math.min(...waits.filter((_, i) => i % 2 === (kind === 'a' ? 0 : 1))), 'to', Math.max(...waits.filter((_, i) => i % 2 === (kind === 'a' ? 0 : 1))), 'ms')
  }
  const w = new World(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Fix the login'); const p = w.plain('p'); void p.say('x'); await w.advance(6000)
  for (let i = 0; i < 60; i++) { await w.advance(20_000); expect(await numbers(panel)).toEqual([]) }
  await plan(a); await w.advance(3000); expect(await numbers(panel)).toEqual([]); expect(await panel.text()).toContain('Test it')
  await a.tool('TodoWrite', { todos: [{ content: 'Read it', status: 'completed' }, { content: 'Build the new scanner', status: 'in_progress' }, { content: 'Test it', status: 'pending' }, { content: 'Ship it', status: 'pending' }] })
  for (let i = 0; i < 200; i++) { await w.advance(60_000); if (i % 20 === 0) expect(await numbers(panel)).toEqual([]) }
  await a.tool('TodoWrite', { todos: ['Read it', 'Build the new scanner', 'Test it', 'Ship it'].map(content => ({ content, status: 'completed' })) }); await w.advance(9000); expect(await numbers(panel)).toEqual([])
  a.ask('Which?'); await w.advance(9000); expect(await numbers(panel)).toEqual([])
})

// ---- the countdown, as drawn ----
const card = async (p: any, id: string, cols = 60) => { let out: any; const f = (x: any): void => { if (x?.props?.key === 'box-' + id) out = x; (x?.children ?? []).forEach?.(f) }; f(await p.tree(cols)); return out }
const words = (x: any): string => (typeof x === 'string' ? x : (x?.children ?? []).map(words).join('\n'))
const mins = (t: string) => (/under 1 min/.test(t) ? 1 : /(\d+) h(?: (\d+) min)?/.test(t) ? Number(RegExp.$1) * 60 + Number(RegExp.$2 || 0) : Number(/(\d+) min/.exec(t)?.[1] ?? NaN))
/** The big number of a card, its steps' numbers, and whether it says that work was added or runs over. */
const shown = async (p: any, id: string) => {
  const c = await card(p, id); if (!c) return undefined
  const t = words(c); const head = words(c.children[0]).split('\n')
  const steps: Record<string, number> = {}, sure: Record<string, number> = {}
  const f = (x: any): void => { if (String(x?.props?.key ?? '').startsWith('s-')) { const w = words(x).split('\n'); if (/min|h/.test(w.at(-1)!)) { steps[w[1]!] = mins(w.at(-1)!); sure[w[1]!] = /under 1 min/.test(w.at(-1)!) ? 0 : mins(w.at(-1)!) } } (x?.children ?? []).forEach?.(f) }; f(c)
  return { total: mins(head.find(l => /^(~?\d+ (min|h)|under 1 min)/.test(l)) ?? ''), steps, sure, plus: /\+\d+ min, .*/.exec(t)?.[0], isOver: /^(finishing|at least|about)$/m.test(head.join('\n')) || /at least|finishing/.test(head.join(' ')), t }
}
test('ten reads nine a minute later, on every panel, with no event from the session; it stands still while it waits or is paused', async () => {
  const w = new World(); const panel = await w.boot('panel'); const other = await w.boot('other'); const a = await busy(w, 'a'); await w.advance(3000)
  let last = (await shown(panel, 'a'))!; const t0 = w.now
  expect(last.total).toBeGreaterThan(4)
  for (let i = 1; i <= 3; i++) {
    await w.advance(60_000); const now = (await shown(panel, 'a'))!
    expect(now.total).toBe(last.total - 1); expect((await shown(other, 'a'))!.total).toBe(now.total)
    expect(await panel.text()).toMatch(new RegExp(`in ${now.total} min`)); last = now
  }
  a.ask('Which?'); await w.advance(2000); const still = (await shown(panel, 'a'))!.total; await w.advance(600_000); expect((await shown(panel, 'a'))!.total).toBe(still); expect((await shown(panel, 'a'))!.t).toContain('once you answer')
  await panel.press('hold-a'); await w.advance(3000); await w.advance(3_600_000); expect(mins(/(\d+ (?:min|h).*) left/.exec((await shown(panel, 'a'))!.t)![1]!)).toBe(still)
  a.kill(); await w.advance(200_000); await w.boot('a'); await w.advance(3000); expect(mins(/(\d+ (?:min|h).*) left/.exec((await shown(panel, 'a'))!.t)![1]!)).toBe(still); void t0
})
test('over many sessions no drawn number ever rises without added work, and none stands still for more than a minute', async () => {
  let rises = 0, stuck = 0, looks = 0, plusses = 0
  for (let k = 0; k < 14; k++) {
    let seed = k * 77 + 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    const w = new World(); const panel = await w.boot('panel'); const isPlain = k % 7 === 6; const x = isPlain ? w.plain('a') : await w.boot('a'); void x.say('Fix the thing')
    const id = isPlain ? 'app:local_a' : 'a'
    let names = Array.from({ length: 3 + Math.floor(rnd() * 8) }, (_, i) => `${['Read', 'Fix', 'Test', 'Build'][i % 4]} part ${i} of ${k}`); let at = 0; let next = w.now + 8000; let grow = rnd() < 0.5 ? 2 : -1
    const put = () => !isPlain && k % 7 !== 5 && x.tool('TodoWrite', { todos: names.map((content, i) => ({ content, status: i < at ? 'completed' : i === at ? 'in_progress' : 'pending' })) })
    let seen: any; let since = w.now
    for (let i = 0; i < 420 && at <= names.length; i++) {
      if (w.now >= next) { await put(); next = w.now + Math.exp(Math.log(90_000) + 1.1 * (rnd() * 4 - 2)) ; at++; if (at === grow) { names = [...names, 'Ship ' + k, 'Tell them ' + k]; grow = -1 } }
      await w.advance(4000); const now = await shown(panel, id); if (!now || !Number.isFinite(now.total)) continue
      looks++
      const isMore = now.plus !== undefined && now.plus !== seen?.plus
      if (isMore) plusses++
      if (seen && !isMore) { if (now.total > seen.total) { rises++; console.log('rise', k, seen.total, now.total, now.plus) } for (const [n, m] of Object.entries(now.steps)) if (seen.steps[n] !== undefined && m > seen.steps[n] + 1) { rises++; console.log('step rise', k, n, seen.steps[n], m) } }
      if (!seen || now.total !== seen.total || isMore || seen.isOver) since = w.now
      else if (!now.isOver && now.total > 2 && w.now - since > 130_000) { stuck++; console.log('stuck', k, now.total, now.t) }
      seen = now
    }
  }
  console.log(`drawn numbers looked at ${looks} times: ${rises} rises without added work, ${stuck} minutes without a drop, ${plusses} raises with their reason shown`)
  expect([rises, stuck]).toEqual([0, 0]); expect(plusses).toBeGreaterThan(0)
}, 240_000)
test('work past its time holds under a minute and says so; splitting steps adds nothing, a demand does', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(3000); const before = (await shown(panel, 'a'))!.total
  a.notes.length = 0
  await a.tool('TodoWrite', { todos: ['Read it', 'Build the scanner core', 'Build the scanner menu', 'Test it on one page', 'Test it on ten pages'].map((content, i) => ({ content, status: i === 0 ? 'completed' : i === 1 ? 'in_progress' : 'pending' })) }); await w.advance(1000)
  const cut = (await shown(panel, 'a'))!; expect(cut.total).toBeLessThanOrEqual(before); expect(cut.t).toContain('Test it on one page')
  await panel.type('a', 'Also add a dark theme'); await w.advance(20_000)
  await a.tool('TodoWrite', { todos: ['Read it', 'Build the scanner core', 'Build the scanner menu', 'Test it on one page', 'Test it on ten pages', 'Add a dark theme', 'Check the dark theme'].map((content, i) => ({ content, status: i === 0 ? 'completed' : i === 1 ? 'in_progress' : 'pending' })) }); await w.advance(1000)
  const more = (await shown(panel, 'a'))!; expect(more.total).toBeGreaterThan(cut.total); expect(more.plus).toMatch(/\+\d+ min, 2 steps added/)
  await w.advance(6 * 3_600_000); const over = (await shown(panel, 'a'))!; expect(over.isOver).toBe(true)
  // The four steps to come keep their time, and the text says so.
  expect(over.total).toBeGreaterThanOrEqual(Object.values(over.steps).reduce((x, y) => x + y, 0) - 3); expect(over.total).toBeGreaterThan(4)
  expect(await panel.text()).toMatch(/at least \d+ min/); expect(await panel.text()).not.toMatch(/running over|No sign of life|longer than usual/)
})
// ---- extra demands ----
const asked = (a: any, text: string) => [...a.entered, ...a.prompts].filter((x: string) => x.includes(text))
test('a demand goes into the running reply at its next step, unchanged, once, and nothing is stopped', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(5000); const turn = a.turn
  await panel.type('a', 'Add a  CSV export,\nwith “quotes” & all'); expect((await shown(panel, 'a'))!.t).toContain('goes in after the present action')
  await w.advance(15_000); expect(asked(a, 'Add a  CSV export,\nwith “quotes” & all').length).toBe(1); expect(a.entered[0]).toContain('on top of your present work'); expect(a.turn).toBe(turn); expect(a.turn.isAborted).toBeUndefined(); expect(a.prompts.length).toBe(1)
  expect((await shown(panel, 'a'))!.t).toContain('picked up')
  await panel.type('a', 'One'); await panel.type('a', 'Two'); await w.advance(15_000); expect(a.entered.filter((x: string) => x.includes('One')).length).toBe(1); expect(a.entered.filter((x: string) => x.includes('Two')).length).toBe(1)
})
test('a demand waits through a question, a pause and a handoff, and is never the answer', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(5000); a.ask('Which?'); await w.advance(1000)
  await panel.type('a', 'Add a map'); await w.advance(60_000); expect(asked(a, 'Add a map').length).toBe(0); expect((await shown(panel, 'a'))!.t).toContain('waits for your answer')
  await panel.press('hold-a'); await w.advance(3000); const used = a.requests; expect((await shown(panel, 'a'))!.t).toContain('waits for Resume'); await w.advance(600_000); expect(a.requests).toBe(used)
  await panel.press('hold-a'); await w.advance(20_000); expect(asked(a, 'Add a map').length).toBe(1)
})
test('a reply that ended on a question keeps the demand until you have answered', async () => {
  const w = new World(); const panel = await w.boot('panel'); const b = await w.boot('b'); b.lastWords = 'Which one do you want?'; void b.say('Go', 1); await w.advance(20_000); expect(w.val('s:b').state).toBe('ask')
  await panel.type('b', 'Add sound'); await w.advance(30_000); expect(asked(b, 'Add sound').length).toBe(0); b.lastWords = ''; void b.say('The red one'); await w.advance(12_000); expect(asked(b, 'Add sound').length).toBe(1); expect(b.prompts.at(-1)).toBe('The red one')
})
test('over a restart no demand is lost or sent twice', async () => {
  for (const cutAt of [0, 300, 700, 2000, 5000, 12_000]) {
    const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(5000); await panel.type('a', 'Add a search box'); await w.advance(cutAt); a.kill(); await w.advance(120_000)
    const b = await w.boot('a'); await w.advance(3000); if (await panel.has('hold-a')) await panel.press('hold-a'); await w.advance(40_000)
    expect(b.messages.filter((x: string) => x.includes('Add a search box')).length).toBe(1)
  }
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(5000); w.dropNext = 2; await panel.type('a', 'Try again'); await w.advance(40_000); expect(a.entered.filter((x: string) => x.includes('Try again')).length).toBe(1)
})
test('a demand for a session that hands off or is gone is shown, not lost', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(6000); await panel.press('hand-a'); await panel.type('a', 'Late idea'); await w.advance(60_000)
  const t = await panel.text(); expect(t).toContain('A demand was not picked up'); expect(t).toContain('Late idea'); expect(asked(a, 'Late idea').length).toBe(0)
})
test('a session without this mod gets its demand from the app, once, and not while it waits for you', async () => {
  const w = new World(); const panel = await w.boot('panel'); const other = await w.boot('other'); const p = w.plain('p'); void p.say('x'); await w.advance(9000); await panel.type('app:local_p', 'Add logs'); await w.advance(6000); expect(p.prompts.filter((x: string) => x.includes('Add logs')).length).toBe(1); void other
})
// ---- added demands: certain, planned at once, timed at once ----
const added = async (p: any, id = 'a') => { const box = await card(p, id); const f = (x: any): any[] => (String(x?.props?.key ?? '').startsWith('a-') ? [words(x).split('\n').filter((l: string) => l !== '+')] : (x?.children ?? []).flatMap?.(f) ?? []); return f(box) }
const recs = (w: World) => [...w.store].filter(([k]) => k.startsWith('a:')).map(([, c]) => c.v)
test('its steps stand on the card within seconds, while the session is in the middle of a long tool call', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); w.toolMs = 900_000; await w.advance(12_000)
  const before = (await shown(panel, 'a'))!, used = a.requests, turn = a.turn
  await panel.type('a', 'Add a CSV export')
  // At once, with the press and before any model has answered: cut by rule into the demand and its proof, each with its minutes, and the total has them.
  const first = await added(panel); expect(first.map(x => x[0])).toEqual(['Add a CSV export', 'Prove it works in a real test']); expect(first[0]!.at(-1)).toMatch(/min/)
  const now = (await shown(panel, 'a'))!; expect(now.total).toBeGreaterThan(before.total); expect(now.plus).toMatch(/\+\d+ min, 2 steps added/); expect(now.t).toContain('of 5: Build the scanner')
  await w.advance(4000)
  const planned = await added(panel); expect(planned.map(x => x[0])).toEqual(['Add a CSV export', 'Prove it works in a real test']); for (const x of planned) expect(x.at(-1)).toMatch(/min/)
  // The session has not been asked for anything yet, its work goes on, and no model was asked: the steps cost nothing.
  expect(a.requests).toBe(used); expect(a.turn).toBe(turn); expect(turn.isAborted).toBeUndefined(); expect(w.plans.length).toBe(0)
  await w.advance(910_000); expect(a.entered.length).toBe(1); expect(a.entered[0]).toContain('1. Add a CSV export'); expect(a.entered[0]).toContain('2. Prove it works in a real test'); expect(a.turn).toBe(turn)
})
test('without a plan from the model the demand is cut by rule, with its minutes, and goes in at once', async () => {
  for (const how of ['down', 'throw', 'junk', 'slow', 'off'] as const) {
    const w = new World(); if (how === 'off') w.store.set('fine', { v: false, n: 1 }); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(5000)
    if (how === 'slow') w.planMs = 60_000; else if (how !== 'off') w.planner = how
    await panel.type('a', 'Add a CSV export'); await w.advance(3000)
    expect((await added(panel)).map(x => x[0])).toEqual(how === 'off' ? ['Add a CSV export'] : ['Add a CSV export', 'Prove it works in a real test']); expect(w.plans.length).toBe(0)
    await w.advance(25_000); expect(asked(a, 'Add a CSV export').length).toBe(1)
    if (how === 'off') expect(a.entered[0]).not.toContain('as planned'); else expect(a.entered[0]).toContain('2. Prove it works in a real test')
    // What the session was sent stands: a plan that comes a minute late changes nothing, and nothing is sent twice.
    if (how === 'slow') { await w.advance(60_000); expect(asked(a, 'Add a CSV export').length).toBe(1) }
  }
})
test('the total rises at the press, is corrected once, and does not count the steps again when the session lists them', async () => {
  for (const isOneByOne of [false, true]) {
    const w = new World(); const panel = await w.boot('panel'); const other = await w.boot('other'); const a = await busy(w, 'a'); await w.advance(6000)
    let last = (await shown(panel, 'a'))!.total, rises = 0
    const look = async () => { const n = (await shown(panel, 'a'))!.total; if (n > last) rises++; last = n }
    await panel.type('a', 'Add a CSV export'); await look(); expect(rises).toBe(1)
    for (let i = 0; i < 40; i++) { await w.advance(1000); await look() }
    expect(rises).toBeLessThanOrEqual(2); const after = rises; expect((await shown(other, 'a'))!.total).toBe((await shown(panel, 'a'))!.total)
    expect(recs(w)[0].state).toBe('taken')
    const names = ['Write the CSV writer', 'Add the export button', 'Test the export', 'Check it opens in Excel']
    const list = (k: number) => ['Read it', 'Build the scanner', 'Test it', ...names.slice(0, k)].map((content, i) => ({ content, status: i === 0 ? 'completed' : i === 1 ? 'in_progress' : 'pending' }))
    for (const k of isOneByOne ? [1, 2, 3, 4] : [4]) { await a.tool('TodoWrite', { todos: list(k) }); await w.advance(1000); await look() }
    expect(rises).toBe(after); expect(recs(w)[0].state).toBe('listed'); expect((await added(panel)).length).toBe(0); expect((await shown(panel, 'a'))!.t).toContain('in its step list')
    for (let i = 0; i < 30; i++) { await w.advance(20_000); await look() }
    expect(rises).toBe(after)
  }
})
test('a small demand done without a list of its own takes its time off when the reply is over', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Go', 6); await w.advance(5000)
  await panel.type('a', 'Rename the button'); await w.advance(20_000); expect(recs(w)[0].state).toBe('taken'); await w.advance(60_000); expect(recs(w)[0].state).toBe('done'); expect(w.val('s:a').due?.adds?.length ?? 0).toBe(0)
})
test('a reply that ends just as you add: the card stays, and the demand starts the next reply', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Go', 2); await w.advance(17_800); await panel.type('a', 'And sound'); let n = 0
  for (let i = 0; i < 14; i++) { await w.advance(700); if (await card(panel, 'a')) n++ }
  expect(n).toBe(14); expect(a.messages.filter((x: string) => x.includes('And sound')).length).toBe(1); expect(a.turn).toBeDefined()
})
test('the same words twice are two demands, long ones keep every letter, and a summary makes none go twice', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(5000)
  await panel.type('a', 'Run the tests'); await w.advance(30_000); await panel.type('a', 'Run the tests'); await w.advance(30_000); expect(asked(a, 'Run the tests').length).toBe(2)
  const long = '  שלום "x"\n' + 'word '.repeat(6000) + '🚀'; await panel.type('a', long); await w.advance(1000); await a.compact(); await w.advance(30_000); expect(asked(a, long).length).toBe(1)
  a.kill(); await w.advance(120_000); const b = await w.boot('a'); await b.compact(); await w.advance(3000); if (await panel.has('hold-a')) await panel.press('hold-a'); await w.advance(60_000)
  expect(b.file.filter((x: any) => x.type !== 'queue-operation' && JSON.stringify(x).includes('🚀')).length).toBe(1)
})
test('one that cannot be saved is said so at once, with its words kept, and is not called added', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(5000); w.isFull = true; await panel.type('a', 'Keep me'); let t = await panel.text(); expect(t).toContain('Not saved, so not sent'); expect(t).toContain('Keep me'); expect((await added(panel)).length).toBe(0)
  w.isFull = false; await panel.press('resave-a'); await w.advance(30_000); t = await panel.text(); expect(t).not.toContain('Not saved'); expect(asked(a, 'Keep me').length).toBe(1)
})
test('planning uses nothing of a paused session, and what you added goes in once you resume', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(5000); await panel.press('hold-a'); await w.advance(3000); const used = a.requests
  await panel.type('a', 'Add a map'); await w.advance(600_000); expect(a.requests).toBe(used); expect(a.asked).toBe(0); expect((await added(panel)).length).toBe(2); expect((await shown(panel, 'a'))!.t).toContain('waits for Resume')
  await panel.press('hold-a'); await w.advance(30_000); expect(asked(a, 'Add a map').length).toBe(1)
})
test('what version 0.4.0 still had waiting comes along, once', async () => {
  const w = new World(); w.store.set('d:a', { v: [{ id: 'k1', text: 'Old wish', at: w.now, state: 'waiting' }, { id: 'k2', text: 'Had it', at: w.now, state: 'taken' }], n: 3 }); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(30_000)
  expect(asked(a, 'Old wish').length).toBe(1); expect(asked(a, 'Had it').length).toBe(0); expect(w.val('d:a')).toBeUndefined(); void panel
})
test('a session without this mod: planned and timed at once, and its own file confirms it', async () => {
  const w = new World(); w.hasDisk = true; const panel = await w.boot('panel'); const p = w.plain('p'); void p.say('x'); await w.advance(9000); await panel.type('app:local_p', 'Add logs'); expect((await added(panel, 'app:local_p')).length).toBe(2); await w.advance(3000); expect((await added(panel, 'app:local_p')).length).toBeGreaterThanOrEqual(2)
  await w.advance(30_000); expect(p.prompts.filter((x: string) => x.includes('Add logs')).length).toBe(1); expect(['taken', 'done']).toContain(recs(w)[0].state)
})
test('with demands added at random, the total rises only at a press and at its plan, on every panel alike', async () => {
  for (let k = 0; k < 8; k++) {
    let q = 77 + k * 13; const R = () => (q = (q * 16807) % 2147483647) / 2147483647
    const w = new World(); w.planMs = [400, 2500, 5000, 12_000][k % 4]!; w.planner = k % 5 === 4 ? 'down' : 'ok'
    const panel = await w.boot('panel'); const other = await w.boot('other'); const a = await w.boot('a'); void a.say('Do it'); await w.advance(3000)
    let todos = k % 3 === 2 ? [] : [['Read it', 2], ['Build the scanner', 1], ['Test it', 0], ['Write the notes', 0]] as [string, number][]
    const put = () => a.tool('TodoWrite', { todos: todos.map(([content, s]) => ({ content, status: ['pending', 'in_progress', 'completed'][s] })) })
    if (todos.length) await put()
    await w.advance(5000)
    let last = (await shown(panel, 'a'))!.total, okUntil = 0, bad = 0, apart = 0, seen = 0
    for (let i = 0; i < 500; i++) {
      if (R() < 0.012) { await panel.type('a', ['Add a map', 'Fix the export and test it', 'Write the docs'][Math.floor(R() * 3)] + ' ' + i); okUntil = w.now + w.planMs + 3500 }
      if (R() < 0.03 && todos.length) { const n = todos.findIndex(x => x[1] === 1); if (n >= 0 && n < todos.length - 1) { todos[n]![1] = 2; todos[n + 1]![1] = 1; await put() } }
      // The session lists what it has picked up, in one go.
      const got = recs(w).filter(d => d.state === 'taken'); if (todos.length && got.length > 0 && R() < 0.1) { for (const d of got) for (const x of ['Write', 'Check', 'Test', 'Tidy'].slice(0, 2 + (i % 3))) todos.push([x + ' ' + d.text, 0]); await put() }
      await w.advance(2000)
      const n = (await shown(panel, 'a'))!.total, m = (await shown(other, 'a'))!.total
      if (n > last && w.now > okUntil) { bad++; console.log('BAD', k, last, n, JSON.stringify(w.val('s:a').shown), JSON.stringify(w.val('s:a').due.plus)) } if (n !== m) { await w.advance(1000); if ((await shown(panel, 'a'))!.total !== (await shown(other, 'a'))!.total) apart++ } last = n; seen++
    }
    expect([k, bad, apart, seen]).toEqual([k, 0, 0, 500])
  }
})
test('in a session file far over the 4 MiB one read may hold, a demand is still found, and not sent twice', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(5000)
  for (let i = 0; i < 12; i++) a.file.push({ type: 'assistant', text: 'שלום 🚀 '.repeat(40_000) }); a.file.push({ type: 'assistant', text: 'z'.repeat(2_500_000) })
  await panel.type('a', 'Add a map'); await w.advance(20_000); a.kill(); await w.advance(120_000); const b = await w.boot('a'); await b.compact(); await w.advance(3000)
  for (let i = 0; i < 3; i++) b.file.push({ type: 'assistant', text: 'é'.repeat(700_000) })
  await panel.press('hold-a'); await w.advance(60_000); expect(b.file.filter((x: any) => x.type !== 'queue-operation' && JSON.stringify(x).includes('Add a map')).length).toBe(1); expect(recs(w)[0].isUnsure).toBeUndefined()
})
// ---- model and effort ----
test('each card shows what its session really runs on, also after a change made elsewhere', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); const p = w.plain('p'); void p.say('x'); await w.advance(16_000)
  expect((await panel.offers('model-a')).value).toBe('Opus 5.6'); expect((await panel.offers('effort-a')).value).toBe('Medium'); expect((await panel.offers('model-app:local_p')).value).toBe('Sonnet 5.6'); expect((await panel.offers('effort-app:local_p')).value).toBe('High')
  a.set = { model: 'claude-haiku-5-5', effort: 'low' }; await w.advance(12_000); expect((await panel.offers('model-a')).value).toBe('Haiku 5.5')
  p.set = undefined; await w.advance(16_000); expect((await panel.offers('effort-app:local_p')).value).toBe('Unknown effort')
  a.set = { model: 'claude-haiku-4-5' }; await w.advance(12_000); expect(await panel.offers('effort-a')).toEqual({ value: 'No effort setting', all: [] })
})
test('one pick changes the model from the next step, without ending the reply or touching another session', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); const b = await busy(w, 'b'); await w.advance(5000); const turn = a.turn
  await panel.pick('model-a', 'fable'); w.models.push('fable'); await w.advance(500)
  await w.advance(12_000); expect(a.ranOn.at(-1).model).toBe('fable'); expect(a.turn).toBe(turn); expect(b.ranOn.at(-1).model).toBe('claude-opus-5-6'); expect(w.sets.every((s: any) => s[3] === 'self')).toBe(true)
})
test('a change shows as waiting until the session reports it, and effort reaches a running reply at its next action: it ends there and goes on at once in a new one', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(4500); const n = a.ranOn.length
  await panel.pick('effort-a', 'max'); await w.advance(600); expect(a.ranOn.length).toBe(n); expect((await shown(panel, 'a'))!.t).toContain('Max effort from its next step. Now on Medium')
  await w.advance(14_000); expect(a.ranOn.at(-1).effort).toBe('max'); expect(a.entered).toEqual([]); expect(a.prompts.filter((x: string) => x === 'Keep going.').length).toBe(1); expect(a.turn).toBeDefined(); expect(w.val('s:a').state).toBe('work'); expect((await panel.offers('effort-a')).value).toBe('Max'); expect((await shown(panel, 'a'))!.t).not.toContain('Now on')
  // A demand goes into the running reply and changes nothing about its level, and the panel says what it really runs on.
  await panel.type('a', 'And this'); await w.advance(14_000); expect(a.ranOn.at(-1).effort).toBe('max'); expect((await panel.offers('effort-a')).value).toBe('Max')
})
test('the two words that arrive after the reply has ended start nothing', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Short', 1); await w.advance(4500); await panel.pick('effort-a', 'high'); await w.advance(30_000); const used = a.requests; expect(used).toBe(1); expect(a.turn).toBeUndefined()
})
test('a model the app refuses is not tried, and the card says why', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(5000); await panel.pick('model-a', 'fable'); await w.advance(12_000)
  expect(a.ranOn.at(-1).model).toBe('claude-opus-5-6'); expect((await shown(panel, 'a'))!.t).toContain('was not set: Model not available')
  // Where the app has no such tool, one that already ran here still works.
  w.noSet = true; w.store.set('used', { v: ['claude-opus-5-6', 'claude-sonnet-5-6'], n: 1 }); await w.advance(3000); await panel.pick('model-a', 'claude-sonnet-5-6'); await w.advance(12_000); expect(a.ranOn.at(-1).model).toBe('claude-sonnet-5-6')
  w.broken = ['claude-haiku-5-5']; w.store.set('used', { v: ['claude-opus-5-6', 'claude-haiku-5-5'], n: 2 }); await w.advance(3000); await panel.pick('model-a', 'claude-haiku-5-5'); await w.advance(14_000); expect(a.ranOn.at(-1).model).toBe('claude-opus-5-6'); expect(a.turn).toBeDefined(); expect((await shown(panel, 'a'))!.t).toContain('The change did not work')
})
test('for all: every running one changes, a paused one on Resume without a token before, and it says how far it got', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); const b = await busy(w, 'b'); const c = await busy(w, 'c'); c.set = { model: 'claude-haiku-4-5' }; const p = w.plain('p'); void p.say('x'); await w.advance(16_000)
  await panel.press('hold-b'); await w.advance(3000); const used = b.requests
  await panel.pick('all-effort', 'high'); await w.advance(16_000); expect(a.ranOn.at(-1).effort).toBe('high'); expect(p.set.effort).toBe('high'); expect(b.requests).toBe(used)
  const t = await panel.text(); expect(t).toMatch(/High effort: 2 sessions are on it, 1 from the next step, answer or Resume, 1 not changed \(Haiku 4.5 has no effort setting\)/)
  await panel.press('hold-b'); await w.advance(14_000); expect(b.ranOn.at(-1).effort).toBe('high'); expect(await panel.text()).toMatch(/High effort: 3 sessions/)
})
test('a new model never pushes the countdown up', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(5000); const n = (await shown(panel, 'a'))!.total; await panel.pick('model-a', 'haiku'); await panel.pick('effort-a', 'max'); await w.advance(61_000); expect((await shown(panel, 'a'))!.total).toBe(n - 1)
})
// ---- every step in full ----
test('opened, a card shows every step in its own words, what was done in the present one, and nothing folded away', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Go'); await w.advance(1000)
  const names = Array.from({ length: 40 }, (_, i) => `Step ${i + 1}: change file number ${i + 1} and prove it with its own test, then note the result in the log`)
  await a.tool('TodoWrite', { todos: names.map((content, i) => ({ content, status: i < 3 ? 'completed' : i === 3 ? 'in_progress' : 'pending' })) }); await w.advance(40_000)
  let t = words(await card(panel, 'a')); expect(t).toContain('and 33 more'); await panel.press('card-a')
  // Opened, it shows them all; one press leaves the steps around the one under way, one more brings them back.
  t = words(await card(panel, 'a')); expect(t).toContain(names[30]); await panel.press('steps-all-a')
  t = words(await card(panel, 'a')); expect(t).toContain('29 more steps'); expect(t).toContain(names[3]); expect(t).not.toContain(names[30]); await panel.press('steps-all-a')
  for (const cols of [30, 62]) { const c = await card(panel, 'a', cols); t = words(c); for (const n of names) expect(t).toContain(n); expect(t).not.toMatch(/and \d+ more/); expect(t).toMatch(/Done in this step so far: \d+ actions/); expect(t).toContain('These are actions, not planned steps'); expect(t).toContain('Running npm test') }
})
test('each session is asked once for finer steps, without a turn of its own, again after a summary, and never with the switch off', async () => {
  const w = new World(); const a = await w.boot('a'); void a.say('Go', 1e9, undefined, true); await w.advance(60_000); expect(a.notes.length).toBe(1); expect(a.notes[0]).toContain('fine-grained'); expect(a.prompts.length).toBe(1); expect(a.entered).toEqual([])
  // One already under way hears it beside the next result.
  const b = await busy(w, 'b'); await w.advance(60_000); expect(b.notes.length).toBe(1); expect(b.prompts.length).toBe(1)
  const v = new World(); v.store.set('fine', { v: false, n: 1 }); const c = await v.boot('c'); void c.say('Go', 1e9, undefined, true); await v.advance(60_000); expect(c.notes.length).toBe(0)
})

// ---- honest minutes ----
test('five of twelve done, the reply over and a 70 minute test run in the background: the list stays, and so does its time', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Do the twelve things'); await w.advance(1000)
  const list = (n: number) => a.tool('TodoWrite', { todos: Array.from({ length: 12 }, (_, i) => ({ content: `${['Read', 'Build', 'Test', 'Fix'][i % 4]} part ${i + 1}`, status: i < n ? 'completed' : i === n ? 'in_progress' : 'pending' })) })
  for (let i = 0; i <= 5; i++) { await list(i); await w.advance(20_000) }
  await a.shell('bg1', 'npm run test:all')
  await a.finish('The full test run takes about 70 minutes. I go on by myself when it ends.'); await w.advance(6000)
  const first = (await shown(panel, 'a'))!
  expect(first.total).toBeGreaterThanOrEqual(70); expect(first.t).toContain('Step 6 of 12'); expect(first.t).not.toContain('No step list')
  let last = first.total
  for (let i = 0; i < 100; i++) { await w.advance(60_000); const n = (await shown(panel, 'a'))!; expect(n.total).toBeLessThanOrEqual(last); expect(n.total).toBeGreaterThanOrEqual(Object.values(n.sure).reduce((x, y) => x + y, 0)); expect(n.total).toBeGreaterThanOrEqual(3); expect(n.t).not.toMatch(/running over|No sign of life|under 1 min left/); last = n.total }
}, 60_000)
test('the total is never less than the steps left, on any card at any time', async () => {
  let low = 0, looks = 0
  for (let k = 0; k < 10; k++) {
    let seed = k * 131 + 9; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    const w = new World(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Go'); const n = 6 + Math.floor(rnd() * 14)
    for (let i = 0; i <= n; i++) {
      await a.tool('TodoWrite', { todos: Array.from({ length: n }, (_, j) => ({ content: `${['Read', 'Fix', 'Test', 'Build'][j % 4]} thing ${j}`, status: j < i ? 'completed' : j === i ? 'in_progress' : 'pending' })) })
      for (let q = 0, m = rnd() < 0.15 ? 40 : 1 + Math.floor(rnd() * 5); q < m; q++) {
        await w.advance(rnd() * 40_000); const b: any = [...w.store.entries()].find(([x]) => x === 's:a')?.[1]; const c = (await shown(panel, 'a')); if (!c || !Number.isFinite(c.total)) continue; looks++
        // The figures add up to the minute. One drawn as "under 1 min" counts as nothing here.
        const sum = Object.values(c.sure).reduce((x, y) => x + y, 0); if (c.total < sum) { low++; console.log(k, c.total, sum) } void b
      }
    }
  }
  expect(looks).toBeGreaterThan(200); expect(low).toBe(0)
}, 120_000)
test('the latest five messages of a session, in its own words, newest first', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a')
  for (let i = 1; i <= 7; i++) { await a.speak(`Message ${i}: **bold** <b>x</b> שלום`); await w.advance(3000) }
  const t = (await shown(panel, 'a'))!.t; expect([...t.matchAll(/Message (\d)/g)].map(x => x[1])).toEqual(['7', '6', '5', '4', '3']); expect(t).toContain('Message 7: **bold** <b>x</b> שלום')
})
test('the weekly figure follows the newest one any session has heard, in the middle of a reply', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); const b = await busy(w, 'b')
  a.limits = [{ kind: 'seven_day', percentUsed: 25, resetsAt: new Date(w.now + 3e8).toISOString() }]; await a.speak('One'); await w.advance(2000); expect(await panel.text()).toContain('25% used, 75% left')
  b.limits = [{ kind: 'seven_day', percentUsed: 26, resetsAt: new Date(w.now + 3e8).toISOString() }]; await b.speak('Two'); await w.advance(2000); expect(await panel.text()).toContain('26% used, 74% left')
  await a.speak('Three'); await w.advance(2000); expect(await panel.text()).toContain('26% used, 74% left')
})

// ---- archive ----
const many = (n: number, w: World) => Array.from({ length: n }, (_, i) => ({ id: 'o' + i, lid: 'local_o' + i, title: 'Old ' + i, last: w.now - i * 1000 }))
test('Archive on a card: an idle, a working and a paused one go at once, their work is ended, and Undo brings them back', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await a.shell('bg1', 'npm run dev'); const b = await busy(w, 'b'); await busy(w, 'c'); await w.advance(4000)
  await panel.press('hold-b'); await w.advance(6000)
  await panel.press('arch-a'); const n = a.requests; await w.advance(6000)
  expect(w.archived).toEqual(['a']); expect(a.bg.size).toBe(0); expect(a.requests).toBeLessThanOrEqual(n + 1); expect(await cards(panel)).toEqual(['b', 'c']); expect(await panel.text()).toContain('Archived "Session a"')
  await panel.press('undo'); await w.advance(6000); expect(w.back).toEqual(['a']); expect(await cards(panel)).toEqual(['a', 'b', 'c'])
  await panel.press('arch-b'); await w.advance(6000); expect(w.archived).toEqual(['a', 'b']); void b
  expect(await cards(panel)).toEqual(['a', 'c'])
}, 60_000)
test('Archive on a card of a session without the panel, and of one that asks', async () => {
  const w = new World(); const panel = await w.boot('panel'); const x = w.plain('x'); void x.say('go'); const a = await busy(w, 'a'); a.ask('Which?'); await w.advance(6000)
  await panel.press('arch-app:local_x'); await w.advance(8000); expect(w.archived).toEqual(['x'])
  await panel.press('arch-a'); await w.advance(15_000); expect(w.archived).toEqual(['x', 'a']); expect(await cards(panel)).toEqual([])
}, 60_000)
test('the button at the top: every idle one of 700, in portions, and never one that runs, waits, is paused or has work behind it', async () => {
  const w = new World(); w.page = 100; w.oldOnes = many(700, w); const panel = await w.boot('panel'); void panel.say('Look'); await w.advance(1000)
  await busy(w, 'a'); const bg = await busy(w, 'bg'); await bg.shell('s1', 'npm run test:all'); await bg.finish('Waiting for the tests.'); expect(bg.turn).toBeUndefined()
  const cron = await busy(w, 'cron'); cron.crons = [{ id: 'c' }]; await cron.finish('I look again in an hour.')
  const ask = await busy(w, 'ask'); ask.ask('Which?'); await busy(w, 'held'); await w.advance(3000); await look(w, panel); await look(w, panel); await panel.press('hold-held'); await w.advance(6000)
  const free = await busy(w, 'free'); await free.tool('TodoWrite', { todos: [{ content: 'Read it', status: 'completed' }] }); await free.finish('All done.'); const plain = w.plain('plain'); void plain.say('go'); const quiet = w.plain('quiet'); quiet.bg = new Map([['z', 'sleep']]); w.unread.add('local_o13'); await w.advance(8000)
  expect(await panel.text()).toMatch(/Archive idle \d+/)
  // One starts in between: right after the app's word on it, before it is archived.
  const late = await w.boot('late'); await w.advance(3000); w.onRead = lid => { if (lid === 'local_late' && !late.turn) void late.say('Wake up') }
  await panel.press('sweep'); await w.advance(30_000)
  const gone = new Set(w.archived); for (const id of ['a', 'bg', 'cron', 'ask', 'held', 'plain', 'quiet', 'late', 'panel']) expect([id, gone.has(id)]).toEqual([id, false])
  // One the app will not describe goes too: its list called it idle a moment ago, and it refuses by itself what still works.
  expect(gone.has('free')).toBe(true); expect(w.oldOnes.filter(x => !x.isArchived).map(x => x.id)).toEqual([]); expect(w.archived.length).toBe(701)
  await panel.press('undo'); await w.advance(20_000); expect(w.back.length).toBe(701)
}, 120_000)
test('the list fails halfway: nothing running goes, the rest is said, and a second press finishes it', async () => {
  const w = new World(); w.page = 60; w.oldOnes = many(300, w); const panel = await w.boot('panel'); void panel.say('Look'); await busy(w, 'a'); await w.advance(3000)
  w.listsLeft = 2; await panel.press('sweep'); await w.advance(6000); expect(w.archived.length).toBeGreaterThan(50); expect(w.archived.length).toBeLessThan(300); expect(await panel.text()).toContain('press it again')
  w.listsLeft = Infinity; await panel.press('sweep'); await w.advance(20_000); expect(w.archived.length).toBe(300); expect(w.archived).not.toContain('a')
}, 120_000)
test('pressed in an idle session, that one goes last and everything else first', async () => {
  const w = new World(); w.oldOnes = many(30, w); const panel = await w.boot('panel'); await w.advance(8000)
  await panel.press('sweep'); await w.advance(10_000); expect(w.archived.length).toBe(31); expect(w.archived.at(-1)).toBe('panel')
}, 60_000)

// ---- the check ----
test('the check says what has worked here, what failed and what was not tried, without a name or a word of a chat', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); a.title = 'Secret title'; await a.speak('A private sentence'); await busy(w, 'b'); await w.advance(3000)
  await panel.press('hold-b'); await w.advance(5000); await panel.press('hold-b'); await w.advance(8000); await panel.type('a', 'Hidden demand'); await w.advance(20_000)
  await panel.press('check'); for (let i = 0; i < 50; i++) await w.advance(100); let t = w.copied.at(-1)!
  expect(t).toMatch(/8 Pause: worked at/); expect(t).toMatch(/8 Resume: worked at/); expect(t).toMatch(/14 Adding a demand: worked at/); expect(t).toContain('31 Archive one: not tried yet'); expect(t).toMatch(/buttons on (\d) cards: Archive \1, handoff \1, Pause or Resume \1/)
  expect(t).not.toMatch(/Secret|private|Hidden|C:/); expect(t.length).toBeLessThan(3500)
  w.noArchive = 'the "Secret title" in C:\\x\\a is locked'; await panel.press('arch-b'); await w.advance(20_000); await panel.press('check'); for (let i = 0; i < 50; i++) await w.advance(100); t = w.copied.at(-1)!
  expect(t).toMatch(/31 Archive one: failed at \d+:\d+: /); expect(t).not.toMatch(/Secret|C:/); expect(await panel.text()).toContain('Not working on this computer yet')
}, 60_000)

// ---- answers from the panel ----
const Q = (n: number, isMany = false) => ({ questions: Array.from({ length: n }, (_, i) => ({ question: `Which one for part ${i + 1}?`, header: 'Part', multiSelect: isMany, options: [{ label: 'Red', description: 'Warm' }, { label: 'Blue', description: 'Cold' }] })) })
/** Drawn, and looked at for a second: a press sooner than that is not taken for an answer. */
const look = async (w: World, p: any) => { await w.advance(2500); await p.tree(); await w.advance(1000) }
const keysOf = async (p: any, start: string) => { const out: string[] = []; const f = (x: any): void => { const k = String(x?.props?.key ?? ''); if (k.startsWith(start) && !out.includes(k)) out.push(k); (x?.children ?? []).forEach?.(f) }; f(await p.tree()); return out }
const enter = async (p: any, start: string, text: string) => { let hit: any; const f = (x: any): void => { if (String(x?.props?.key ?? '').startsWith(start) && x.props.onSubmit) hit = x; (x?.children ?? []).forEach?.(f) }; f(await p.tree()); if (!hit) throw new Error('no field ' + start); hit.props.onSubmit(text); for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)) }
// A permission waits 20 seconds for a press on its card, then the app's own question takes over. While it is open its
// session sends no request, so the stand-in's reply is held where it is.
test('a permission: the whole command on the card, Allow and Deny answer it, once, and only by a press', async () => {
  const w = new World(); const panel = await w.boot('panel'); w.stepMs = 1e9; const a = await busy(w, 'a'); const cmd = 'git push origin main && ' + 'x'.repeat(900) + ' --end'
  void a.asks('Bash', { command: cmd, description: 'Send it' }); await look(w, panel)
  expect(await panel.text()).toContain(cmd); expect(await panel.text()).toContain('Wants to run this command')
  const [yes] = await keysOf(panel, 'yes-'); await panel.press(yes!); await w.advance(6000); expect(a.decided).toEqual([{ by: 'panel', behavior: 'allow' }]); expect(await keysOf(panel, 'yes-')).toEqual([])
  void a.asks('Bash', { command: 'rm -r build' }); await look(w, panel); await panel.press((await keysOf(panel, 'no-'))[0]!); await w.advance(3000); expect(a.decided[1].behavior).toBe('deny')
  void a.asks('Bash', { command: 'rm -r dist' }); await look(w, panel); await enter(panel, 'nowhy-', 'Move it away instead'); await w.advance(3000); expect(a.decided[2].message).toContain('Move it away instead')
  // Nobody presses: nothing is decided, the card takes its buttons down and still offers the session.
  void a.asks('Bash', { command: 'rm -r logs' }); await look(w, panel); expect((await keysOf(panel, 'yes-')).length).toBe(1)
  await w.advance(600_000); expect(a.decided.length).toBe(3); expect(await keysOf(panel, 'yes-')).toEqual([]); expect(await panel.has('go-a')).toBe(true)
}, 120_000)
test('a wider yes only where Claude Code offers it, and exactly that one', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); const s = [{ type: 'addRules', behavior: 'allow', destination: 'localSettings', rules: [{ toolName: 'Bash', ruleContent: 'npm test' }] }]
  void a.asks('Bash', { command: 'npm test' }, s); await look(w, panel); expect(await panel.text()).toContain('Always allow Bash: npm test in this project'); await panel.press((await keysOf(panel, 'wider-'))[0]!); await w.advance(3000); expect(a.decided).toEqual([{ by: 'panel', behavior: 'allow', updatedPermissions: s }])
  void a.asks('Bash', { command: 'npm run x' }); await look(w, panel); expect(await keysOf(panel, 'wider-')).toEqual([])
}, 60_000)
test('a question: one press on an option answers it, own words too, and several are sent together', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a')
  void a.asks('AskUserQuestion', Q(1)); await look(w, panel); await panel.press((await keysOf(panel, 'opt-'))[1]!); await w.advance(3000); expect(a.decided[0]).toEqual({ by: 'panel', behavior: 'allow', updatedInput: { ...Q(1), answers: { 'Which one for part 1?': 'Blue' } } })
  void a.asks('AskUserQuestion', Q(1)); await look(w, panel); await enter(panel, 'own-', 'Green, please'); await w.advance(3000); expect(a.decided[1].updatedInput.answers).toEqual({ 'Which one for part 1?': 'Green, please' })
  void a.asks('AskUserQuestion', Q(2, true)); await look(w, panel); const o = await keysOf(panel, 'opt-'); expect(await keysOf(panel, 'send-')).toEqual([]); for (const k of [o[0], o[1], o[2]]) await panel.press(k!); await panel.press((await keysOf(panel, 'send-'))[0]!); await w.advance(3000)
  expect(a.decided[2].updatedInput.answers).toEqual({ 'Which one for part 1?': 'Red, Blue', 'Which one for part 2?': 'Red' })
}, 60_000)
test('a plan: shown whole, approved or sent back with what to change', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); void a.asks('ExitPlanMode', { plan: '1. Read\n2. Write' }); await look(w, panel); expect(await panel.text()).toContain('1. Read\n2. Write')
  await enter(panel, 'nowhy-', 'Add tests'); await w.advance(3000); expect(a.decided[0].message).toContain('Add tests'); void a.asks('ExitPlanMode', { plan: '3' }); await look(w, panel); await panel.press((await keysOf(panel, 'yes-'))[0]!); await w.advance(3000); expect(a.decided[1]).toEqual({ by: 'panel', behavior: 'allow', updatedInput: { plan: '3' } })
}, 60_000)
test('answered in the session first: the card takes the ask down, and a late press sends nothing', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); void a.asks('Bash', { command: 'ls' }); await look(w, panel); const [yes] = await keysOf(panel, 'yes-'); const t = await panel.tree(); let hit: any; const f = (x: any): void => { if (x?.props?.key === yes) hit = x; (x?.children ?? []).forEach?.(f) }; f(t)
  a.inApp('deny'); await w.advance(3000); expect(await keysOf(panel, 'yes-')).toEqual([]); hit.props.onPress(); await w.advance(3000); expect(a.decided).toEqual([{ by: 'app', behavior: 'deny' }]); expect([...w.store.keys()].filter(k => /^[nr]:/.test(k))).toEqual([]); expect(await panel.text()).toContain('already answered')
}, 60_000)
test('two asks at once are answered one by one, and a closed session leaves none behind', async () => {
  const w = new World(); const panel = await w.boot('panel'); w.stepMs = 1e9; const a = await busy(w, 'a'); const b = await busy(w, 'b'); void a.asks('Bash', { command: 'one' }); void a.asks('Bash', { command: 'two' }); void b.asks('Bash', { command: 'three' }); await look(w, panel)
  const yes = await keysOf(panel, 'yes-'); expect(yes.length).toBe(3); await panel.press(yes[0]!); await w.advance(3000); expect([...a.decided, ...b.decided].length).toBe(1); expect((await keysOf(panel, 'yes-')).length).toBe(2)
  b.kill(); await w.advance(200_000); await panel.tree(); expect([...a.decided, ...b.decided].length).toBe(1); expect([...w.store.keys()].filter(k => /^[nr]:/.test(k))).toEqual([]); expect(await keysOf(panel, 'yes-')).toEqual([])
}, 60_000)
test('an ask the app keeps to itself says so, and offers the session', async () => {
  const w = new World(); w.isStubborn = true; const panel = await w.boot('panel'); const a = await busy(w, 'a')
  // While the app's question is open its session sends no request: the stand-in's reply is held where it is.
  w.stepMs = 1e9; await w.advance(8000); void a.asks('Bash', { command: 'ls' }); await look(w, panel); await panel.press((await keysOf(panel, 'yes-'))[0]!); await w.advance(20_000)
  expect(await panel.text()).toContain('The app wants this one answered in the session'); expect(await panel.has('go-a')).toBe(true)
}, 60_000)
test('a question that ends a reply is answered with a message, once, word for word', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await a.finish('I found two ways.\n\nShould I take the first?'); await look(w, panel)
  expect(await panel.text()).toContain('I found two ways.'); await enter(panel, 'own-', 'Yes, the “first” one'); await w.advance(8000); expect(a.prompts.filter((x: string) => x === 'Yes, the “first” one').length).toBe(1); expect(await keysOf(panel, 'own-')).toEqual([])
}, 60_000)
