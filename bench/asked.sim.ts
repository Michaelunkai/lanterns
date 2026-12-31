// A question of the question tool on its card: shown with its options for as long as it is open, answered by a press
// and by nothing else, once. The app here takes its own question down when the hook around the call answers.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
const Q = { questions: [{ question: 'Which colour?', header: 'Colour', multiSelect: false, options: [{ label: 'Red', description: 'warm' }, { label: 'Blue', description: 'cool' }] }] }
const busy = async (w: World, id: string) => { const p = await w.boot(id); void p.say('Do ' + id); await w.advance(2000); return p }
const keys = async (p: any, start: string) => { const out: string[] = []; const f = (x: any): void => { const k = String(x?.props?.key ?? ''); if (k.startsWith(start) && !out.includes(k)) out.push(k); (x?.children ?? []).forEach?.(f) }; f(await p.tree()); return out }
const look = async (w: World, p: any) => { await w.advance(2500); await p.tree(); await w.advance(1000) }
const left = (w: World) => [...w.store.keys()].filter(k => /^(n|r|aq):/.test(k))

test('after a minute and after ten the options still stand there, and one press answers once', async () => {
  for (const wait of [60_000, 600_000]) {
    const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); let r: any
    void a.asks('AskUserQuestion', Q).then((x: any) => { r = x })
    await w.advance(wait); await look(w, panel)
    const t = await panel.text()
    for (const s of ['Which colour?', 'Red', 'warm', 'Blue', 'cool']) expect(t).toContain(s)
    expect(t).not.toContain('Asks permission'); expect(t).not.toContain('Answer it')
    expect(r).toBeUndefined(); expect(a.decided).toEqual([])
    const o = await keys(panel, 'opt-'); await panel.press(o[1]!); await panel.press(o[0]!).catch(() => 0)
    expect(await panel.text()).toContain('Your answer is on its way')
    await w.advance(3000)
    expect(r.result).toEqual({ questions: Q.questions, answers: { 'Which colour?': 'Blue' } })
    expect(left(w)).toEqual([]); expect(await keys(panel, 'opt-')).toEqual([]); expect(w.val('s:a').state).toBe('work')
  }
})
test('nobody presses: it is never answered', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); let r: any
  void a.asks('AskUserQuestion', Q).then((x: any) => { r = x }); await w.advance(900_000); await panel.tree()
  expect(r).toBeUndefined(); expect(a.decided).toEqual([]); expect(w.val('s:a').state).toBe('ask')
})
test('answered in the session first: the card goes, and a late press changes nothing', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); let r: any
  void a.asks('AskUserQuestion', Q).then((x: any) => { r = x }); await w.advance(50_000); await look(w, panel)
  const o = (await keys(panel, 'opt-'))[0]!; const f = (x: any): any => (x?.props?.key === o ? x : (x?.children ?? []).map?.(f).find(Boolean)); const b = f(await panel.tree())
  a.inApp('allow', { updatedInput: { answers: { 'Which colour?': 'Blue' } } }); await w.advance(3000)
  b.props.onPress(); await w.advance(12_000)
  expect(r.result).toBe('ok'); expect(a.decided.length).toBe(1); expect(left(w)).toEqual([]); expect(await panel.text()).toContain('already answered')
})
test('where the app does not take the answer by its own rule, the press ends the call itself', async () => {
  const w = new World(); w.isStubborn = true; const panel = await w.boot('panel'); const a = await busy(w, 'a'); let r: any
  void a.asks('AskUserQuestion', Q).then((x: any) => { r = x }); await look(w, panel); await panel.press((await keys(panel, 'opt-'))[0]!); await w.advance(8000)
  expect(r.result.answers).toEqual({ 'Which colour?': 'Red' }); expect(left(w)).toEqual([])
})
test('its session closes: the question leaves the panel and the store', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); void a.asks('AskUserQuestion', Q); await w.advance(60_000); await look(w, panel); a.kill(); await w.advance(200_000); await panel.tree(); await w.advance(30_000)
  expect(left(w)).toEqual([])
})
test('a permission is still held, shown and given back as before', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); void a.asks('Bash', { command: 'npm publish' }); await look(w, panel); expect((await keys(panel, 'yes-')).length).toBe(1)
  await w.advance(60_000); expect(a.decided).toEqual([]); expect(await keys(panel, 'yes-')).toEqual([])
})
