// The handall button where the app refuses the typed command: the panel starts the saved hand-offs itself.
import { expect, test } from 'bun:test'
import { capEffort, capModel, handAll, handedWords, isLauncher, retire } from '../hooks/handall'
import { World } from './world'

const task = (id: string, o: Record<string, unknown> = {}) => ({ id, title: id, model: 'claude-opus-5-6', effort: 'low', startedBefore: null, start: { title: id, prompt: `Continue ${id}`, background: 'b'.repeat(90) }, ...o })
/** The app and the script as one plain stand-in: every call is written down. */
function app(tasks: unknown[], o: { open?: string[]; refuse?: string; own?: object } = {}) {
  const calls: any[] = [], runs: string[][] = []
  let n = 0
  const $ = {
    process: { run: async (argv: string[]) => { runs.push(argv.slice(2)); return { stdout: argv[2] === 'list' ? JSON.stringify({ count: tasks.length, stillWriting: [], tasks }, null, 1) : 'RECORDED', stderr: '' } } },
    tool: { call: async (a: any) => {
      calls.push(a)
      const name = a.tool.split('__').pop()
      if (name === 'list_sessions') return { result: JSON.stringify((o.open ?? []).map(sessionId => ({ sessionId }))) }
      if (name === 'get_session') return { result: JSON.stringify(o.own ?? { model: 'claude-sonnet-5-6', effort: 'medium' }) }
      if (name === 'start_session') return o.refuse ? { deny: o.refuse } : { result: `Started session "${a.title}" (session_id: local_${++n}, name: ${a.title}). It runs on claude-haiku-5-5, the configured subagent model.` }
      return { result: 'ok' }
    } },
  }
  const named = () => calls.map(c => c.tool.split('__').pop())
  return { $, calls, runs, named }
}

test('every saved hand-off gets one session, on its model, pinned, detached and recorded', async () => {
  const { $, calls, runs, named } = app([task('a'), task('b', { model: 'claude-haiku-5-5' })])
  const h = await handAll($, '/c')
  expect({ ...h, started: [...h.started].sort() }).toEqual({ started: ['a', 'b'], running: [], unsaved: 0 })
  const start = calls.find(c => c.tool === 'mcp__ccd_session__start_session')
  expect(Object.keys(start).sort()).toEqual(['background', 'context', 'initiation', 'prompt', 'title', 'tool'])
  expect(start.initiation).toBe('user_asked')
  // All at once: the second start does not wait for the first one's model, pin or detach.
  expect(named().slice(2, 4)).toEqual(['start_session', 'start_session'])
  expect(calls.filter(c => c.session_id === 'local_1').map(c => c.tool.split('__').pop())).toEqual(['set_session_model', 'set_session_effort', 'set_pinned', 'stop_session', 'send_message', 'detach_session'])
  expect(calls.find(c => c.tool.endsWith('send_message')).message).toContain('Your brief: Continue a')
  // opus and fable are more than the pressed session has, so its own; haiku is less, so as asked, and no restart then
  expect(calls.filter(c => c.tool.endsWith('set_session_model')).map(c => c.model)).toEqual(['claude-sonnet-5-6', 'claude-haiku-5-5'])
  expect(named().filter(n => n === 'stop_session').length).toBe(1)
  expect([runs[0], [...runs[1]!].sort()]).toEqual([['list'], ['a=local_1', 'b=local_2', 'record']])
  expect(handedWords(h).text).toContain('handall: 2 sessions started and pinned')
})
test('a hand-off whose session is still there is not started twice', async () => {
  const { $, named } = app([task('a', { startedBefore: { sessionId: 'local_old' } })], { open: ['local_old'] })
  const h = await handAll($, '/c')
  expect(h.running).toEqual(['a']); expect(named()).not.toContain('start_session')
  expect(handedWords(h).text).toBe('handall: 1 hand-off has its session already.')
})
test('the hand-off of the very session that was pressed in is not started a second time', async () => {
  // The app never lists the session that asks.
  const { $, named } = app([task('a', { startedBefore: { sessionId: 'local_me' } })], { open: [], own: { sessionId: 'local_me', model: 'claude-sonnet-5-6', effort: 'medium' } })
  expect((await handAll($, '/c')).running).toEqual(['a']); expect(named()).not.toContain('start_session')
})
test('a refused start is tried once for each hand-off, records nothing and says why and what to do', async () => {
  const { $, runs, named } = app([task('a'), task('b')], { refuse: 'Not started: you are away.' })
  const h = await handAll($, '/c')
  expect(named().filter(n => n === 'start_session').length).toBe(2)
  expect(runs).toEqual([['list']])
  expect(handedWords(h)).toEqual({ text: 'handall: the app would not let the panel start a session (Not started: you are away.). Type /handall in a session, or press this while a session works.', isBad: true })
})
test('an open hand-off whose session stands still is told to go on with its brief; one at work or waiting for you is left alone', async () => {
  const t = task('a', { startedBefore: { sessionId: 'local_old' } })
  for (const [row, n] of [[{ isRunning: false, state: 'idle' }, 1], [{ isRunning: true, state: 'working' }, 0], [{ isRunning: false, state: 'needs_input' }, 0]] as const) {
    const x = app([t]); const call = x.$.tool.call
    x.$.tool.call = async (a: any) => { const r = await call(a); return a.tool.endsWith('list_sessions') ? { result: JSON.stringify([{ sessionId: 'local_old', ...row }]) } : r }
    expect((await handAll(x.$, '/c')).running).toEqual(['a'])
    const sent = x.calls.filter(c => c.tool.endsWith('send_message')); expect(sent.length).toBe(n)
    if (n) { expect(sent[0].session_id).toBe('local_old'); expect(sent[0].message).toContain('Your brief: Continue a') }
  }
})
test('a session opened only to press the button archives itself once all run; any other session, or a start that failed, never does', async () => {
  const done = { started: ['a'], running: [], unsaved: 0, self: 'local_me' }, fresh = { toolN: 0, fileN: 0, ms: 5000 }
  const x = app([]); expect(await retire(x.$, done, fresh)).toBe(true); expect(x.named()).toEqual(['set_pinned', 'archive_session'])
  expect(x.calls[1].session_id).toBe('self')
  for (const [h, b] of [[done, { ...fresh, toolN: 1 }], [done, { ...fresh, fileN: 3 }], [done, { ...fresh, ms: 120_000 }], [{ ...done, refused: 'no' }, fresh], [{ ...done, failed: 'no' }, fresh], [{ ...done, unsaved: 1 }, fresh], [{ ...done, started: [] }, fresh]] as const) {
    const y = app([]); expect(await retire(y.$, h as any, b)).toBe(false); expect(y.calls).toEqual([])
  }
  expect(isLauncher({})).toBe(true)
})
test('no saved hand-off, and a list that cannot be read, are said as they are', async () => {
  expect(handedWords(await handAll(app([]).$, '/c')).text).toBe('handall: there is no saved hand-off.')
  const bad = app([]); bad.$.process.run = async () => ({ stdout: 'HANDALL FAILED | reason=Daymark is not answering', stderr: '' })
  expect(handedWords(await handAll(bad.$, '/c'))).toEqual({ text: 'handall: HANDALL FAILED | reason=Daymark is not answering', isBad: true })
})
test('nothing is started when the app gives no list of sessions or no model', async () => {
  const deaf = app([task('a')]); const call = deaf.$.tool.call
  deaf.$.tool.call = async (a: any) => (a.tool.endsWith('list_sessions') ? { deny: 'the app is busy' } : call(a))
  expect((await handAll(deaf.$, '/c')).failed).toContain('did not list'); expect(deaf.named()).not.toContain('start_session')
  const mute = app([task('a')], { own: {} })
  expect((await handAll(mute.$, '/c')).failed).toContain('which model'); expect(mute.named()).not.toContain('start_session')
})
test('never more than the pressed session has', () => {
  expect(capModel('claude-fable-5-2', 'claude-opus-5-6')).toBe('claude-opus-5-6')
  expect(capModel(null, 'claude-opus-5-6')).toBe('claude-opus-5-6')
  expect(capEffort('high', 'medium')).toBe('medium')
  expect(capEffort('low', 'medium')).toBe('low')
})
test('pressed in a session at rest with Remote Control on, no reply is begun and no red line says to type it', async () => {
  const w = new World(); w.files = ['/c/skills/handall/SKILL.md']; w.remote = true
  const panel = await w.boot('panel'); await w.advance(12_000)
  await panel.press('all-handall'); await w.advance(20_000)
  expect(panel.submits).toEqual([]); expect(panel.ranCommands).toEqual([])
  expect(await panel.text()).not.toContain('the app starts sessions only after a message you type')
  // The panel's own run was reached: this stand-in has no handall.mjs to answer, and the panel says exactly that.
  expect(await panel.text()).toContain('handall: the list of hand-offs gave no answer')
})
