// "Needs you": shown within two seconds of a real question, with what it wants, gone within two seconds of any
// answer, and never for something nobody is asked about. The mod answers nothing without a press.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(90_000)
const BASH = { command: 'npm publish' }
// A reply that waits on its calls: no request to the model goes out until the test sends one, as in the engine.
const busy = async (w: World, id: string) => { const p = await w.boot(id); void p.say('Do ' + id, 1e9, () => new Promise(() => 0)); await w.advance(3000); return p }
/** The next request to the model: it goes out once every call of the reply has its answer. */
const step = (a: any) => a.fire('turn.step', { turnId: a.turn.id, index: 9 }, async function* () { return { answer: '', toolUses: [] } }).next()
const state = (w: World) => w.val('s:a').state
const needs = (w: World) => [...w.store.keys()].filter(k => /^n:/.test(k))
const start = async () => { const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); return { w, panel, a } }
const byPanel = (a: any) => a.decided.filter((d: any) => d.by === 'panel')
const notice = (a: any) => a.fire('classic.Notification', { notification_type: 'permission_prompt', message: 'Claude needs your permission to use Bash' }, async () => ({}))
const clear = async (w: World, a: any) => {
  expect(state(w)).not.toBe('ask'); expect(needs(w)).toEqual([])
  // Nor later, from a timer that was still on its way.
  for (const ms of [2000, 8000, 20_000]) { await w.advance(ms); expect(state(w)).not.toBe('ask') }
  expect(byPanel(a)).toEqual([])
}

test('a real question shows within two seconds with what it wants, and an answer in the app takes it off', async () => {
  for (const behavior of ['allow', 'deny']) {
    const { w, a } = await start(); void a.asks('Bash', BASH); await w.advance(2000)
    expect(state(w)).toBe('ask'); expect(w.val('s:a').ask).toContain('npm publish'); expect(needs(w).length).toBe(1)
    await w.advance(40_000); expect(state(w)).toBe('ask'); expect(a.decided).toEqual([])
    a.inApp(behavior); await w.advance(2000); await clear(w, a)
  }
})
test('allowed by itself: the check says ask, nobody is asked, and it never shows', async () => {
  const { w, a } = await start()
  for (const approver of ['host', 'person', undefined]) {
    await a.fire('tool.check', { tool: 'Bash', input: BASH, tool_use_id: 'auto' + approver, approver }, async () => ({ decision: 'ask' }))
    for (const ms of [2000, 7000, 10_000]) { await w.advance(ms); expect(state(w)).toBe('work') }
  }
  expect(needs(w)).toEqual([])
})
test('answered by a hook: it never shows', async () => {
  for (const behavior of ['allow', 'deny']) {
    const { w, a } = await start(); a.hookSays = { behavior }; void a.asks('Bash', BASH)
    await w.advance(2000); await clear(w, a)
  }
})
test('answered on the card in the panel', async () => {
  for (const key of ['yes-', 'no-']) {
    const { w, panel, a } = await start(); void a.asks('Bash', BASH); await w.advance(2500); await panel.tree(); await w.advance(1000)
    const find = (x: any): string | undefined => (String(x?.props?.key ?? '').startsWith(key) ? x.props.key : (x?.children ?? []).map?.(find).find(Boolean))
    await panel.press(find(await panel.tree())!); await w.advance(2000)
    expect(a.decided.length).toBe(1); expect(state(w)).not.toBe('ask'); expect(needs(w)).toEqual([])
  }
})
test('several at once: the card stays until the last is answered, and says what still waits', async () => {
  const { w, a } = await start()
  void a.asks('Bash', BASH); await w.advance(500); const first = a.inApp
  void a.asks('Write', { file_path: 'C:\\x\\notes.txt', content: 'x' }); await w.advance(2000); const second = a.inApp
  expect(state(w)).toBe('ask'); expect(needs(w).length).toBe(2); expect(w.val('s:a').ask).toContain('notes.txt')
  second('deny'); await w.advance(2000)
  expect(state(w)).toBe('ask'); expect(w.val('s:a').ask).toContain('npm publish'); expect(needs(w).length).toBe(1)
  first('allow'); await w.advance(2000); await clear(w, a)
})
test('the same command asked twice at once counts twice', async () => {
  const { w, a } = await start()
  void a.asks('Bash', BASH); await w.advance(500); const first = a.inApp; void a.asks('Bash', BASH); await w.advance(2000); const second = a.inApp
  first('allow'); await w.advance(2000); expect(state(w)).toBe('ask')
  second('allow'); await w.advance(2000); await clear(w, a)
})
test('a reload in between: it still shows, and the answer still takes it off', async () => {
  for (const behavior of ['allow', 'deny']) {
    const { w, a } = await start(); void a.asks('Bash', BASH); await w.advance(3000)
    await a.update(w.dirOf('a')); await w.advance(2000)
    expect(state(w)).toBe('ask'); expect(w.val('s:a').ask).toContain('npm publish')
    a.inApp(behavior); await w.advance(500); await step(a); await w.advance(1500); await clear(w, a)
  }
})
test('a stopped reply', async () => {
  const { w, a } = await start(); void a.asks('Bash', BASH); await w.advance(3000)
  await a.stop(); a.inApp('deny'); await w.advance(2000); await clear(w, a)
})
test('a notice that comes late, after the answer, does not call you back', async () => {
  const { w, a } = await start()
  void a.asks('Bash', BASH); await w.advance(6000); await notice(a); a.inApp('allow'); await w.advance(500); await clear(w, a)
})
test('a notice about a question nothing else told of shows, and leaves with its call', async () => {
  const { w, a } = await start(); let end: any
  void a.fire('tool.call', { tool: 'Bash', tool_use_id: 'net1', command: 'curl x' }, () => new Promise(r => { end = () => r({ result: 'ok' }) }))
  await w.advance(1000); await notice(a); await w.advance(2000)
  expect(state(w)).toBe('ask')
  end(); await w.advance(2000); await clear(w, a)
})
test("a helper's question stays while the session itself goes on", async () => {
  const { w, a } = await start(); let answer: any
  const call = a.fire('tool.call', { tool: 'Bash', tool_use_id: 'h1', agentId: 'g', command: 'npm publish' }, async () => { await new Promise<void>(r => { answer = r }); return { result: 'ok' } })
  await w.advance(500)
  void a.fire('classic.PermissionRequest', { tool_name: 'Bash', tool_input: BASH, agent_id: 'g', agent_type: 'helper' }, async () => ({}))
  await w.advance(2000); expect(state(w)).toBe('ask')
  await step(a)
  await w.advance(2000); expect(state(w)).toBe('ask')
  answer(); await call; await w.advance(2000); await clear(w, a)
})
test('a form a hook fills in by itself asks nobody', async () => {
  const { w, a } = await start()
  await a.fire('classic.Elicitation', { mcp_server_name: 'x', message: 'Name?' }, async () => ({ action: 'accept' }))
  await w.advance(2000); await clear(w, a)
})
