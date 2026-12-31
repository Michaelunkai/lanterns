import { expect, mock, test } from 'claude-code/testing'

const NOW = Date.parse('2026-12-31T12:00:00Z')
const PANE = (bodyColumns: number, placement = 'dock') => ({
  plugin: 'lanterns', component: 'Pane', requestId: 'lanterns', surface: 'desktop', viewport: { columns: 160, rows: 60 },
  props: { title: 'Lanterns', isFocused: false, bodyColumns, placement, scroll: { offset: 0, bodyRows: 50 }, view: {} },
}) as any

/** A stand-in for Claude Code: a store the test can read, a clock it moves, an app with a session list. */
function world(on: any, opts: { rows?: unknown[]; saved?: Record<string, unknown> } = {}) {
  const saved = new Map<string, unknown>(Object.entries(opts.saved ?? {}))
  const vers = new Map<string, number>()
  const said: string[] = []
  const sent: any[] = []
  const ran: any[] = []
  const opened: any[] = []
  const clock = mock.clock(on, NOW as any)
  on('store.get', ($: any, e: any) => ({ value: e.options?.isVersioned || e.isVersioned ? { value: saved.get(e.key), version: vers.get(e.key) ?? 0 } : saved.get(e.key) }))
  on('store.set', ($: any, e: any) => {
    saved.set(e.key, JSON.parse(JSON.stringify(e.value)))
    vers.set(e.key, (vers.get(e.key) ?? 0) + 1)
    return { value: { isSet: true, version: vers.get(e.key) } }
  })
  on('store.delete', ($: any, e: any) => { saved.delete(e.key); return { value: undefined } })
  on('store.keys', () => ({ value: [...saved.keys()] }))
  on('session.id', () => ({ value: 'cli-self' }))
  on('session.cwd', () => ({ value: 'C:\\work\\panel' }))
  on('session.info', () => ({ value: { platform: 'windows', configRoot: 'C:\\Users\\x\\.claude', transcriptPath: '' } }))
  on('session.usage', () => ({ value: { startedAt: NOW, context: { window: 200000, percent: 34 }, rateLimits: [{ kind: 'five_hour', percentUsed: 42 }] } }))
  on('command.register', () => ({ value: {} }))
  on('fs.exists', () => ({ value: false }))
  on('env.get', () => ({ value: undefined })); on('env.set', () => ({ value: undefined }))
  on('ui.panes', () => ({ value: [] }))
  on('ui.open', ($: any, e: any) => { opened.push(e); return { value: { isPlaced: true } } })
  on('ui.toast', ($: any, e: any) => { said.push(String(e.text)); return { value: undefined } })
  on('process.run', ($: any, e: any) => { ran.push(e); return { value: { exitCode: 0, stdout: '', stderr: '' } } })
  on('session.start', ($: any, e: any) => ({ cwd: e.cwd }))
  on('session.attach', ($: any, e: any) => ({ clientId: e.clientId }))
  on('turn.start', ($: any, e: any) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({}))
  on('tool.call', ($: any, e: any) => {
    if (e.tool.endsWith('list_sessions')) return { result: { text: JSON.stringify(opts.rows ?? []) } }
    if (e.tool.endsWith('get_session')) return { result: { text: JSON.stringify({ sessionId: 'local_self', title: 'My own session' }) } }
    if (e.tool.endsWith('send_message')) { sent.push(e); return { result: { text: 'ok' } } }
    return { result: 'ok' }
  })
  return { saved, said, sent, ran, opened, clock }
}
const start = async ($: any) => {
  await $.session.start({ cwd: 'C:\\work\\panel', surface: null, isInteractive: false })
  await $.session.attach({ surface: 'desktop', clientId: 'desktop:default' })
}
const textIn = (n: any): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(textIn).join('\n') : n ? textIn(n.children ?? n.props?.children) : '')
const beat = (id: string, over: object = {}) => ({ v: 1, id, lid: 'local_' + id, title: 'Session ' + id, folder: id, state: 'work', at: NOW, moved: NOW, startedAt: NOW - 1000, ms: 600000, turn: 0, steps: [{ id: 1, text: 'Read it', status: 'done', a: 0, b: 180000 }, { id: 2, text: 'Build it', status: 'now', a: 180000 }, { id: 3, text: 'Test it', status: 'todo' }], first: 3, helpers: 0, ...over })

test('the panel opens by itself in the desktop app', async ($, on) => {
  const w = world(on)
  await start($)
  expect(w.opened.length).toBe(1)
  expect(w.opened[0].id).toBe('lanterns')
})

test('it stays closed after /lanterns auto off', async ($, on) => {
  const w = world(on, { saved: { auto: false } })
  await start($)
  expect(w.opened.length).toBe(0)
})

test('steps, the working clock and learning', async ($, on) => {
  const w = world(on)
  await start($)
  await $.turn.start({ text: 'Do the thing', turnId: 't1' })
  const todo = (a: string, b: string) => $.tool.call({ tool: 'TodoWrite', tool_use_id: 'x' + Math.random(), todos: [{ content: 'Read the code', status: a }, { content: 'Write the fix', status: b }] } as any)
  await todo('in_progress', 'pending')
  await w.clock.advance(240_000)
  await todo('completed', 'in_progress')
  const me = () => w.saved.get('s:cli-self') as any
  expect(me().steps[0].b - me().steps[0].a).toBe(240_000)
  await w.clock.advance(60_000)
  await todo('completed', 'completed')
  await $.turn.complete({ answer: 'All done.', reason: 'answer', durationMs: 1, isAborted: false, turnId: 't1' } as any)
  expect(me().state).toBe('done')
  expect((w.saved.get('learned5') as any).steps.length).toBe(2)
  expect((w.saved.get('learned5') as any).scores.length).toBeGreaterThan(0)
})

test('a reply that ends on a question needs you', async ($, on) => {
  const w = world(on)
  await start($)
  await $.turn.start({ text: 'Go', turnId: 't1' })
  await $.turn.complete({ answer: 'I found two ways.\nWhich one do you want?', reason: 'answer', durationMs: 1, isAborted: false, turnId: 't1' } as any)
  expect((w.saved.get('s:cli-self') as any).state).toBe('ask')
})

test('sessions from every folder show, with time left, and a press opens one', async ($, on) => {
  const w = world(on, { saved: { 's:a': beat('a'), 's:b': beat('b', { folder: 'other', state: 'ask', ask: 'Asks: go on?' }) }, rows: [{ sessionId: 'local_old', title: 'Opened before', isRunning: true, state: 'working', link: '' }] })
  await start($)
  const ui = await $.ui.mount(PANE(60))
  await w.clock.advance(25_000)
  let t = textIn(await ui.drawn())
  for (const s of ['Session a', 'Session b', 'Asks: go on?', 'Step 2 of 3: Build it', 'Opened before', 'needs you']) expect(t).toContain(s)
  expect(t).toMatch(/\d+ min/)
  await ui.press({ key: 'card-a' })
  t = textIn(await ui.drawn())
  expect(t).toContain('Test it')
  await ui.press({ key: 'go-a' })
  expect(JSON.stringify(w.ran[0])).toContain('claude://claude.ai/epitaxy/local_a')
  await ui.input({ key: 'add-a-0', text: 'please hurry' })
  expect([...w.saved].find(([k]: any) => k.startsWith('a:'))?.[1] as any).toMatchObject({ text: 'please hurry', sid: 'a', state: 'waiting' })
})

test('without anything to go on it shows a number and calls it a first guess', async ($, on) => {
  world(on, { saved: { 's:a': beat('a', { steps: [{ id: 1, text: 'Read it', status: 'now', a: 0 }, { id: 2, text: 'Build', status: 'todo' }] }) } })
  await start($)
  const t = textIn(await (await $.ui.mount(PANE(60))).drawn())
  expect(t).toContain('first guess'); expect(t).toMatch(/\d+ min/)
})

test('it draws at every size, with none and with many', async ($, on) => {
  const many = Object.fromEntries(Array.from({ length: 24 }, (_, i) => ['s:m' + i, beat('m' + i, { title: 'A very long session name that goes on and on ' + 'x'.repeat(120) })]))
  const w = world(on, { saved: many })
  for (const [cols, place] of [[24, 'dock'], [40, 'dock'], [60, 'dock'], [120, 'full'], [30, 'widget'], [90, 'inline']] as const) {
    const ui = await $.ui.mount(PANE(cols, place))
    expect(JSON.stringify(await ui.drawn()).length).toBeGreaterThan(200)
    await ui.unmount()
  }
  for (const k of Object.keys(many)) w.saved.delete(k)
})

test('the terminal draws too', async ($, on) => {
  world(on, { saved: { 's:a': beat('a') } })
  const t = textIn(await (await $.ui.mount({ ...PANE(60), surface: 'terminal' })).drawn())
  expect(t).toContain('Session a')
})
