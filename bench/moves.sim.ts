// The presses of moves.ts: their plain logic, that each is drawn at once from memory, that the session is told once,
// that a refusal is said on the card, and that Undo takes back what can be taken back.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { arrange, lastAnswerIn, ranks, shifted, skipText, startText, stepKey, troubleOf, VIEW, viewIn, withSkips } from '../hooks/moves'
import { World, type Opt } from './world'
setDefaultTimeout(60_000)

const words = (x: any): string => (typeof x === 'string' ? x : (x?.children ?? []).map(words).join('\n'))
const find = async (p: any, is: (k: string, x: any) => boolean) => { const f = (x: any): any => (x?.props?.key !== undefined && is(String(x.props.key), x) ? x : (x?.children ?? []).map?.(f).find(Boolean)); return f(await p.tree()) }
const card = async (p: any, id: string) => words(await find(p, k => k === 'box-' + id))
const order = async (p: any) => { const out: string[] = []; const f = (x: any): void => { const k = String(x?.props?.key ?? ''); if (k.startsWith('box-')) out.push(k.slice(4)); (x?.children ?? []).forEach?.(f) }; f(await p.tree()); return out }
const type = async (p: any, start: string, text: string) => { const x = await find(p, (k, x) => k.startsWith(start) && !!x.props.onSubmit); if (!x) throw new Error('no field ' + start); x.props.onSubmit(text); for (let i = 0; i < 8; i++) await new Promise(r => setImmediate(r)) }
const plan = (p: any) => p.tool('TodoWrite', { todos: [{ content: 'Read it', status: 'completed' }, { content: 'Build the scanner', status: 'in_progress' }, { content: 'Test it', status: 'pending' }] })
const busy = async (w: World, id: string, o?: Opt) => { const p = await w.boot(id, o); void p.say('Do ' + id); await w.advance(2000); await plan(p); return p }
const heard = (a: any, text: string) => a.file.filter((x: any) => x.type !== 'queue-operation' && JSON.stringify(x).includes(text)).length
const world = async (...ids: string[]) => { const w = new World(); const panel = await w.boot('panel'); const s: any = {}; for (const id of ids) { s[id] = await busy(w, id); await w.advance(1000) } await w.advance(4000); return { w, panel, ...s } as any }
/** The app's own list of names, pins and sections. */
const app = (w: World) => {
  const calls: any[] = []; let no = ''
  const said = (j: any) => ({ result: [{ type: 'text', text: JSON.stringify(j) }] })
  const ofApp = (a: any, p: any) => (a.session_id === 'self' ? p : [...w.procs.values()].find(x => x.lid === a.session_id))
  w.more = (a, p) => {
    if (!/set_session_title|ccd_sidebar/.test(a.tool)) return undefined
    calls.push({ ...a, tool: a.tool.replace(/^mcp__\w+?__(?=set_|create|move)/, '') })
    if (no) return { deny: no }
    if (a.tool.endsWith('set_session_title')) { ofApp(a, p).title = a.title; return said({ ok: true }) }
    if (a.tool.endsWith('create_section')) return said({ id: 'sec-1', name: a.name })
    return said({ ok: true })
  }
  return { calls, refuse: (t: string) => { no = t } }
}

// ---- plain logic ----
const C = (id: string, mood: any, total?: number, title = id) => ({ b: { id, title } as any, mood, ...(total === undefined ? {} : { time: { total } }) })
const ids = (r: { cards: any[] }) => r.cards.map(x => x.b.id).join('')
test('order and filter: who needs you is first and never hidden, and by time left nothing moves as the minutes run', () => {
  const l = [C('a', 'work', 50), C('b', 'hold'), C('c', 'ask', 90), C('d', 'work', 10)], r = ranks()
  expect(ids(arrange(l, VIEW, r))).toBe('cabd')
  expect(ids(arrange(l, { ...VIEW, show: 'work' }, r))).toBe('cad'); expect(arrange(l, { ...VIEW, show: 'held' }, r)).toMatchObject({ hidden: 2 }); expect(ids(arrange(l, { ...VIEW, show: 'need' }, r))).toBe('c')
  expect(ids(arrange(l, { ...VIEW, sort: 'left' }, r))).toBe('cdab')
  const later = [C('a', 'work', 5), C('b', 'hold'), C('c', 'ask', 90), C('d', 'work', 9)]
  expect(ids(arrange(later, { ...VIEW, sort: 'left' }, r))).toBe('cdab')
  expect(ids(arrange([...later, C('e', 'work', 1)], { ...VIEW, sort: 'left' }, r))).toBe('ceadb')
  expect(ids(arrange(l, { ...VIEW, sort: 'own', order: ['d', 'b'] }, r))).toBe('cdba'); expect(ids(arrange(l, VIEW, r, b => b.id === 'd'))).toBe('cdab')
  expect(ids(arrange([C('a', 'work', 1, 'Z 10'), C('b', 'work', 1, 'Z 9')], { ...VIEW, sort: 'name' }, r))).toBe('ba')
  expect(shifted(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b']); expect(shifted(['a'], 'a', 1)).toBeUndefined(); expect(viewIn({ show: 'x', order: [1, 'a'] })).toEqual({ show: 'every', sort: 'start', order: ['a'] })
})
test('trouble is named with its reason, and a session that gets on has none', () => {
  const now = 10_000_000, act = (what: string, isNo = false) => ({ what, ms: 5, ...(isNo ? { isNo } : {}) })
  const b = (o: any): any => ({ v: 1, ver: 3, id: 'a', title: 'A', state: 'work', at: now, moved: now, ms: 0, since: now - 60_000, turn: 0, steps: [{ id: 1, text: 'Build', status: 'now', a: 0 }], ...o })
  expect(troubleOf(b({ acts: { step: 1, n: 3, list: [act('one'), act('two', true), act('three')] } }), now)).toBeUndefined()
  expect(troubleOf(b({ acts: { step: 1, n: 4, list: [act('one'), act('two', true), act('two b', true), act('three', true)] } }), now)).toMatchObject({ fix: 'again', why: expect.stringContaining('last 3 actions did not work') })
  // Good work repeats itself too: one file changed again and again, a build watched.
  for (const what of ['Editing scanner.ts', 'Reading scanner.ts', 'Running npm test']) expect(troubleOf(b({ acts: { step: 1, n: 12, list: Array.from({ length: 12 }, () => act(what)) } }), now)).toBeUndefined()
  const t = (isNo: boolean) => act('Running npm test', isNo), e = act('Editing scanner.ts')
  expect(troubleOf(b({ acts: { step: 1, n: 7, list: [t(true), e, t(true), e, t(true), e] } }), now)!.why).toBe('It goes in circles: Running npm test did not work 3 of 3 times')
  expect(troubleOf(b({ moved: now - 20 * 60_000 }), now)!.fix).toBe('unstick')
  expect(troubleOf(b({ moved: now - 20 * 60_000, acts: { step: 1, n: 1, list: [{ what: 'Running a build' }] } }), now)).toBeUndefined()
  expect(troubleOf(b({ since: now - 50 * 60_000 }), now)!.fix).toBe('ask'); expect(troubleOf(b({ state: 'ask', moved: 0 }), now)).toBeUndefined()
})
test('a skipped step shows as skipped until it is taken back, and the last answer is found whole', () => {
  const s = { id: 2, text: 'Test it', status: 'todo' as const }, b: any = { steps: [s] }, d = (o: any): any => ({ state: 'waiting', ...o })
  expect(withSkips(b, [d({ skip: stepKey(s) })]).steps[0]!.status).toBe('skip'); expect(withSkips(b, [d({ skip: stepKey(s) }), d({ unskip: stepKey(s) })]).steps[0]!.status).toBe('todo'); expect(withSkips(b, [d({ skip: stepKey(s), state: 'failed' })])).toEqual(b)
  const line = (o: any) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'Old' }] }, ...o })
  expect(lastAnswerIn(['half a line"assistant"', line({}), line({ message: { content: [{ type: 'text', text: 'New "one"\nwith two lines' }] } }), line({ isSidechain: true }), line({ message: { content: [{ type: 'tool_use' }] } })].join('\n'))).toBe('New "one"\nwith two lines')
  expect(lastAnswerIn('')).toBeUndefined()
})

// ---- in the simulated app ----
test('skip: on the card with the press, told once at the next action, and Undo before that leaves no word of it', async () => {
  const { w, panel, a } = await world('a'); w.toolMs = 30_000; await w.advance(8000)
  await panel.press('mv-more-a'); await panel.press('mv-next-a'); await panel.press('mv-skip-a')
  expect(await card(panel, 'a')).toContain('Skipped. The session is told at its next action.'); expect(await card(panel, 'a')).toContain('(skipped)')
  await w.advance(60_000); expect(heard(a, 'Skip the step')).toBe(1); expect(heard(a, 'add this to your step list')).toBe(0)
  await panel.press('mv-undo-a').catch(() => 0)
  const x = await world('a'); await x.panel.press('hold-a'); await x.w.advance(3000)
  await x.panel.press('mv-more-a'); await x.panel.press('mv-skip-a'); expect(await card(x.panel, 'a')).toContain('Skipped'); await x.panel.press('mv-undo-a'); expect(await card(x.panel, 'a')).toContain('Taken back before the session read it')
  await x.panel.press('hold-a'); await x.w.advance(40_000); expect(heard(x.a, 'Skip the step')).toBe(0)
})
test('skip taken back after it was read: the session is told once to do it after all', async () => {
  const { w, panel, a } = await world('a'); await panel.press('mv-more-a'); await panel.press('mv-next-a'); await panel.press('mv-skip-a'); await w.advance(20_000); expect(heard(a, 'Skip the step')).toBe(1)
  await panel.press('mv-undo-a'); await w.advance(1000); expect(await card(panel, 'a')).toContain('told to do the step after all'); expect(await card(panel, 'a')).not.toContain('(skipped)'); await w.advance(20_000); expect(heard(a, 'after all')).toBe(1)
})
test('a step again: told once, with its time added', async () => {
  const { w, panel, a } = await world('a'); await panel.press('mv-more-a'); await panel.press('mv-redo-a'); expect(await card(panel, 'a')).toContain('It does the step again'); await w.advance(40_000); expect(heard(a, 'again from its start')).toBe(1); expect(heard(a, 'Build the scanner\\" again')).toBe(1); expect(a.prompts.length).toBe(1)
})
test('stop one reply: it ends within a second or so, is not paused, does not go on by itself, and a demand sets it going', async () => {
  const { w, panel, a, b } = await world('a', 'b'); await a.shell('b1', 'npm run dev'); await panel.press('mv-more-a'); await panel.press('mv-stop-a'); expect(await panel.text()).toContain('Stopping this reply'); await w.advance(1500)
  expect(a.turn).toBeUndefined(); expect(b.turn).toBeDefined(); expect(w.stops).toEqual([]); expect(a.bg.size).toBe(1); expect(w.val('s:a').hold).toBeUndefined(); expect(w.val('p:a')).toBeUndefined()
  const used = a.requests; await w.advance(120_000); expect(a.requests).toBe(used); expect(a.prompts.length).toBe(1)
  await panel.type('a', 'Go on now'); await w.advance(15_000); expect(a.requests).toBeGreaterThan(used); expect(a.prompts.length).toBe(2)
})
test('stop where the app says no: the reason stands on the card', async () => {
  const w = new World(); const panel = await w.boot('panel'); const p = w.plain('far'); void p.say('x'); await w.advance(6000); w.refuse = true
  await panel.press('mv-more-app:local_far'); await panel.press('mv-stop-app:local_far'); await w.advance(1000); expect(await card(panel, 'app:local_far')).toContain('The reply was not stopped: not allowed. Open the session and press Stop.')
  w.refuse = false; await panel.press('mv-stop-app:local_far'); await w.advance(1000); expect(w.stops).toEqual(['far'])
})
test('one that hangs: one press stops its reply and has the step done again', async () => {
  const { w, panel, a } = await world('a'); w.stepMs = 3 * 3_600_000; await w.advance(12 * 60_000)
  expect(await card(panel, 'a')).toContain('Nothing has come from it for'); w.stepMs = 4000; await panel.press('mv-fix-a'); await w.advance(20_000)
  expect(a.prompts.length).toBe(2); expect(a.prompts[1]).toContain('take another way'); expect(heard(a, 'again from its start')).toBe(1)
})
test('one demand for the ticked ones only, once each; none ticked keeps the words; Undo while they wait', async () => {
  const { w, panel, a, b, c } = await world('a', 'b', 'c'); await panel.press('mv-many'); await type(panel, 'mv-tell-', 'Write a changelog'); expect(await panel.text()).toContain('No session is ticked')
  await panel.press('mv-tick-a'); await panel.press('mv-tick-c'); await type(panel, 'mv-tell-', 'Write a changelog'); expect(await panel.text()).toContain('Added to 2 sessions'); await w.advance(30_000)
  expect([a, b, c].map(p => heard(p, 'Write a changelog'))).toEqual([1, 0, 1])
  await panel.press('hold-a'); await panel.press('hold-c'); await w.advance(3000); await type(panel, 'mv-tell-', 'Then stop'); await panel.press('mv-undo-many'); expect(await panel.text()).toContain('Taken back from 2 sessions'); await panel.press('hold-a'); await panel.press('hold-c'); await w.advance(30_000)
  expect([a, b, c].map(p => heard(p, 'Then stop'))).toEqual([0, 0, 0])
})
test('filter and order are drawn at once, kept over a restart, and the same in another panel', async () => {
  const { w, panel } = await world('a', 'b', 'c'); w.lag = 700
  const b0 = await order(panel); expect(b0).toEqual(['a', 'b', 'c']); w.lag = 0
  await panel.press('hold-b'); await w.advance(3000); await panel.press('mv-show-held'); expect(await order(panel)).toEqual(['b']); expect(await panel.text()).toContain('2 not shown')
  await w.advance(1000); const two = await w.boot('two'); await w.advance(3000); expect(await order(two)).toEqual(['b']); await two.press('mv-show-every'); await w.advance(8000); expect((await order(panel)).length).toBe(3)
  await panel.press('mv-more-c'); await panel.press('mv-up-c'); expect(await order(panel)).toEqual(['a', 'c', 'b']); await panel.press('mv-undo-c'); expect(await order(panel)).toEqual(['a', 'b', 'c'])
})
test('one that asks stands first whatever the order', async () => {
  const { w, panel, b } = await world('a', 'b'); b.ask('Which one?'); await w.advance(2000); expect(await order(panel)).toEqual(['b', 'a'])
})
test('rename and pin: drawn before the app has answered, in the app too, undone, and a refusal is said and taken back', async () => {
  const { w, panel, a } = await world('a'); const s = app(w); await panel.press('mv-more-a')
  await type(panel, 'mv-name-a-', 'Scanner'); expect(await card(panel, 'a')).toContain('Scanner'); expect(a.title).toBe('Scanner'); await w.advance(5000); await panel.press('mv-undo-a'); await w.advance(5000); expect(a.title).toBe('Session a'); expect(await card(panel, 'a')).toContain('Session a')
  await panel.press('mv-pin-a'); expect(await card(panel, 'a')).toContain('Unpin'); await panel.press('mv-undo-a'); expect(s.calls.filter(x => x.tool === 'set_pinned').map(x => x.pinned)).toEqual([true, false])
  s.refuse('the user said no'); await type(panel, 'mv-name-a-', 'Other'); await w.advance(1000); expect(await card(panel, 'a')).toContain('Not renamed: the user said no.'); expect((await card(panel, 'a')).split('\n')[0]).not.toBe('Other'); await panel.press('mv-pin-a'); expect(await card(panel, 'a')).toContain('Not pinned: the user said no.')
})
test('a section of the sidebar, and back', async () => {
  const { w, panel, a } = await world('a'); const s = app(w); await panel.press('mv-more-a'); await type(panel, 'mv-section-a-', 'Tools'); await w.advance(500); expect(await card(panel, 'a')).toContain('It stands under "Tools"')
  await panel.press('mv-undo-a'); await w.advance(500); expect(s.calls.filter(x => x.tool === 'move_sessions').map(x => [x.session_ids[0], x.section_id])).toEqual([[a.lid, 'sec-1'], [a.lid, 'sessions']])
})
test('a new session: the task waits in the message box, nothing is started or sent, what you had typed stays, and a refusal keeps your words', async () => {
  const { w, panel } = await world('a'); const s = app(w); panel.box = 'half a thought'; await panel.press('mv-start'); await type(panel, 'mv-new-', 'Tidy the notes'); await w.advance(500)
  expect(panel.box).toBe('half a thought\n\n' + startText('Tidy the notes')); expect(await panel.text()).toContain('Press Enter there'); expect(panel.submits).toEqual([]); expect(panel.prompts).toEqual([]); expect(s.calls).toEqual([])
  await panel.press('mv-undo-start'); await w.advance(500); expect(panel.box).toBe('half a thought')
  w.noBox = 'dialog'; await type(panel, 'mv-new-', 'Tidy the attic'); await w.advance(500); expect(await panel.text()).toContain('a question is open in this session'); expect(await panel.text()).toContain('Tidy the attic'); await panel.press('copy-start'); expect(w.copied.at(-1)).toBe(startText('Tidy the attic'))
  w.noBox = ''; panel.box = ''; await type(panel, 'mv-name-', 'Fence'); await w.advance(500); expect(panel.box).toContain('saved handoff "Fence"')
})
test('open and copy its last answer stand on every card; an empty one says so', async () => {
  const { w, panel, a } = await world('a'); expect(await panel.has('go-a')).toBe(true); await panel.press('copy-said-a'); await w.advance(500); expect(await card(panel, 'a')).toContain('It has not written an answer yet')
  await a.speak('Found the fault in the scanner.'); await w.advance(3000); await panel.press('copy-said-a'); await w.advance(500); expect(w.copied).toEqual(['Found the fault in the scanner.']); expect(await card(panel, 'a')).toContain('Copied its last answer')
})
test('a change of model can be taken back', async () => {
  const { w, panel, a } = await world('a'); await panel.pick('model-a', 'haiku'); await w.advance(12_000); expect(a.ranOn.at(-1).model).toContain('haiku'); await panel.press('mv-undo-a'); await w.advance(15_000); expect(a.ranOn.at(-1).model).toBe('claude-opus-5-6')
})
test('Clean finished can be taken back, in every panel', async () => {
  const { w, panel, a } = await world('a'); const two = await w.boot('two'); await w.advance(8000); await panel.press('card-a'); await two.press('card-a'); expect(await card(two, 'a')).toContain('Read it'); void a
  await panel.press('clean'); expect(await panel.text()).toContain('Hidden: 1 finished step.'); expect(await card(panel, 'a')).not.toContain('Read it'); await w.advance(12_000); expect(await card(two, 'a')).not.toContain('Read it')
  await panel.press('mv-undo-'); expect(await card(panel, 'a')).toContain('Read it'); await w.advance(12_000); expect(await card(two, 'a')).toContain('Read it'); expect(await card(panel, 'a')).toContain('Read it')
})
test('under a slow store every press still shows at once', async () => {
  const { w, panel } = await world('a', 'b'); app(w); await panel.press('mv-more-a'); await panel.tree(); w.lag = 1500
  const now = w.now
  await panel.press('mv-show-held'); expect((await order(panel)).length).toBe(0); await panel.press('mv-show-every'); await panel.press('mv-sort'); expect(await panel.text()).toContain('Order: time left')
  await panel.press('mv-skip-a'); expect(await card(panel, 'a')).toContain('Skipping "Build the scanner"'); await panel.press('mv-stop-a'); expect(await card(panel, 'a')).toContain('Stopping this reply'); await panel.press('mv-pin-a'); expect(await card(panel, 'a')).toContain('Unpin'); await panel.press('copy-said-a'); expect(await card(panel, 'a')).toContain('It has not written an answer yet')
  expect(w.now).toBe(now)
})
test('sample data: every press says that nothing was done, and nothing is', async () => {
  const { w, panel } = await world('a'); const s = app(w); await panel.fire('command.run', { command: 'lanterns', args: 'demo' }, async () => ({})); await w.advance(1500); const id = (await order(panel))[0]!
  await panel.press('card-' + id)
  await panel.press('mv-more-' + id); await panel.press('mv-pin-' + id); expect(await panel.text()).toContain('sample data, so nothing was done'); expect(s.calls).toEqual([])
})
test('no key of the keyboard stands for two buttons', async () => {
  const { w, panel, a, b } = await world('a', 'b'); await panel.press('mv-many'); await panel.press('mv-show-every'); const Q = (q: string) => ({ questions: [{ question: q, options: [{ label: 'x' }, { label: 'y' }] }] }); void a.asks('AskUserQuestion', Q('One?')); void b.asks('AskUserQuestion', Q('Two?')); await w.advance(4000); const all: string[] = []; const f = (x: any): void => { if (x?.props?.hotkey) all.push(x.props.hotkey); (x?.children ?? []).forEach?.(f) }; f(await panel.tree()); void w
  expect(all.length).toBeGreaterThan(5); expect(all.some(k => /[0-9]/.test(k))).toBe(false); expect(new Set(all).size).toBe(all.length); expect(all.every(k => /^[a-z1-9]$/.test(k))).toBe(true)
})
void skipText
