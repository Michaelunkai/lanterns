// Every press on the panel shows what it did within a second, however slow the shared store is.
// The panel here is drawn as the app draws it: again only when the mod asks for it. A press whose effect is in
// memory but never drawn fails, and so does one that waits for the store before it says anything.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { World } from './world'
setDefaultTimeout(60_000)

const LAG = 5000
const plan = (p: any) => p.tool('TodoWrite', { todos: [{ content: 'Read it', status: 'completed' }, { content: 'Build the scanner', status: 'in_progress' }, { content: 'Test it', status: 'pending' }] })
const busy = async (w: World, id: string) => { const p = await w.boot(id); void p.say('Do ' + id); await w.advance(2000); await plan(p); return p }
const kids = (x: any): any[] => (Array.isArray(x?.children) ? x.children : [])
const all = (x: any): any[] => [x, ...kids(x).flatMap(all)]
const words = (x: any): string => (typeof x === 'string' ? x : kids(x).map(words).join('\n'))

/** What stands on the screen: the last drawing that was asked for and has come back. */
class Screen {
  tree: any; drawings = 0; private is = false; private more = false
  constructor(private p: any) { p.onDraw = () => this.draw() }
  draw() {
    if (this.is) { this.more = true; return }
    this.is = true
    setImmediate(async () => {
      const t = await this.p.tree().catch(() => undefined)
      if (t) { this.tree = t; this.drawings++ }
      this.is = false
      if (this.more) { this.more = false; this.draw() }
    })
  }
  get text() { return words(this.tree) }
  find(key: string) { return all(this.tree).find(x => String(x?.props?.key ?? '').startsWith(key)) }
  has(key: string) { return this.find(key) !== undefined }
  /** The words of one card, or of one button. */
  of(key: string) { return words(this.find(key)) }
}
type Stage = { w: World; panel: any; s: Screen; a: any }
type Case = { act: string; name: string; key: string; set?: (x: Stage) => Promise<unknown>; type?: string; is: (s: Screen) => boolean; one?: string }

const rest = async ({ w, a }: Stage) => { a.isEnding = true; await a.finish('All of it is there.'); await w.advance(3000) }
const paused = async ({ w, panel }: Stage) => { await panel.press('hold-a'); await w.advance(9000) }
const wild = async ({ w, panel, a }: Stage) => { await panel.press('line'); await w.advance(6000); void a }
const asking = async ({ w, a }: Stage) => { void a.asks('Bash', { command: 'npm test' }); await w.advance(2500) }
const question = (isMany: boolean) => async ({ w, a }: Stage) => { void a.asks('AskUserQuestion', { questions: [{ question: 'Which one?', header: 'One', multiSelect: isMany, options: [{ label: 'Red', description: 'r' }, { label: 'Blue', description: 'b' }] }] }); await w.advance(2500) }
const bad = async ({ w, panel, a }: Stage) => { a.isStopped = false; const id = w.now.toString(36) + 'xx'; w.store.set('a:' + id, { v: { v: 2, id, sid: 'a', lid: 'local_a', title: 'a', text: 'Add a map', at: w.now, state: 'failed', since: w.now, ms: 60_000, plan: 'none', why: 'it did not arrive' }, n: 1 }); await w.advance(6000); void panel }
const waiting = async (x: Stage) => { await paused(x); await x.panel.type('a', 'Add a map'); await x.w.advance(5000) }

const CASES: Case[] = [
  { act: 'hold', name: 'Pause', key: 'hold-a', is: s => /Pausing/.test(s.of('hold-a')) },
  { act: 'hold', name: 'Pause all', key: 'all', is: s => /Pausing|Resume/.test(s.of('hold-a')) },
  { act: 'run', name: 'Resume', key: 'hold-a', set: paused, is: s => /Resuming|Pause/.test(s.of('hold-a')) },
  { act: 'run', name: 'Resume all', key: 'all', set: async x => { await x.panel.press('all'); await x.w.advance(9000) }, one: 'Resume all', is: s => /Resuming/.test(s.text) || !/Resume/.test(s.text) },
  { act: 'handoff', name: 'handoff', key: 'hand-a', set: async x => { await x.panel.click('hand-a') }, is: s => /Handing off/.test(s.of('hand-a')) },
  { act: 'archive', name: 'Archive', key: 'arch-a', set: async x => { await x.panel.click('arch-a') }, is: s => !s.has('card-a') },
  { act: 'sweep', name: 'Archive all not running', key: 'sweep', set: rest, is: s => /Archiving \d|Archived \d/.test(s.text) },
  { act: 'undo', name: 'Undo', key: 'undo', set: async x => { await x.panel.press('arch-a'); await x.w.advance(6000) }, is: s => /Bringing back|Brought back/.test(s.text) },
  { act: 'clean', name: 'Clean finished', key: 'clean', set: x => x.panel.press('card-a'), is: s => !/Read it/.test(s.text) },
  { act: 'add', name: 'Add a demand', key: 'add-a', type: 'Add a dark theme', is: s => /dark theme/i.test(s.text) },
  { act: 'again', name: 'Send again', key: 'again-', set: bad, is: s => !s.has('again-') },
  { act: 'drop', name: 'Remove a demand', key: 'undo-', set: waiting, is: s => !/Add a map/i.test(s.text) },
  { act: 'change', name: 'Model', key: 'model-a=haiku', set: async x => { await x.panel.press('dd-model-a') }, is: s => /Haiku/i.test(words(kids(s.find('model-a'))[0])) },
  { act: 'change', name: 'Effort', key: 'effort-a=low', set: async x => { await x.panel.press('dd-effort-a') }, is: s => /low/i.test(words(kids(s.find('effort-a'))[0])) },
  { act: 'answer', name: 'Allow', key: 'yes-', set: asking, is: s => /Your answer is on its way/.test(s.text) || !s.has('yes-') },
  { act: 'answer', name: 'Deny', key: 'no-', set: asking, is: s => /Your answer is on its way/.test(s.text) || !s.has('no-') },
  { act: 'answer', name: 'An option of a question', key: 'opt-', set: question(false), is: s => /Your answer is on its way/.test(s.text) || !s.has('opt-') },
  { act: 'pick', name: 'One of several options', key: 'opt-', set: question(true), is: s => s.has('send-') },
  { act: 'line', name: 'Queue on', key: 'line', is: s => /Turn the queue off/.test(all(s.tree).map(x => String(x?.props?.label ?? '')).join('\n') + s.text) },
  { act: 'line', name: 'Queue off', key: 'line', set: wild, is: s => /Turn the queue on/.test(all(s.tree).map(x => String(x?.props?.label ?? '')).join('\n') + s.text) },
  { act: 'all', name: 'handall', key: 'all-handall', is: s => /\/handall (is|went|was|did)/.test(s.text) },
  { act: 'look', name: 'Light or dark', key: 'look', is: s => /Dark/.test(s.of('look')) },
  { act: 'fine', name: 'Detailed steps', key: 'fine', is: s => /Detailed steps are off/.test(s.text) },
  { act: 'keepOn', name: 'Going on by itself', key: 'goon', is: s => /Turn on/.test(s.of('goon')) },
  { act: 'updates', name: 'Updates', key: 'updates', is: s => /do not install themselves/.test(s.text) },
  { act: 'check', name: 'Copy check', key: 'check', is: s => /Making the check/.test(s.text) },
  { act: 'jump', name: 'Open session', key: 'go-a', set: x => x.panel.press('card-a'), is: s => /Opening "/.test(s.text) },
  { act: 'picture', name: 'Take a pasted picture off', key: 'pic-off-a-0', set: async x => { const w = x.w as any, own = w.isOwn; w.isOwn = (f: string) => own.call(w, f) || f.includes('/lanterns/new/'); w.onRun = (a: string[]) => (a.some(y => /picture\.ps1$/.test(y)) ? { exitCode: 0, stdout: JSON.stringify({ pics: [{ path: 'C:/p/1.png', name: '8 x 6', sum: 'A' }], why: '' }), stderr: '' } : undefined); await x.panel.fire('ui.focus', { element: 'add-a-0', component: 'Pane' }, async () => ({})); await x.panel.fire('ui.key', { key: 'v', alt: true, component: 'Pane' }, async () => ({})); await x.w.advance(1500) }, is: s => !s.has('pic-off-a-0') },
  { act: 'crew', name: 'One more sub-agent', key: 'crew-more-a', is: s => /1 at once/.test(words(all(s.tree).find(x => x?.props?.key === 'crew-a'))) },
  { act: 'crew', name: 'One more sub-agent for all', key: 'crew-more-all', is: s => /1 at once/.test(s.of('crew-all')) },
  { act: 'move', name: 'More', key: 'mv-more-a', is: s => s.has('mv-stop-a') || s.has('mv-skip-a') },
  { act: 'move', name: 'Skip this step', key: 'mv-skip-a', set: x => x.panel.press('mv-more-a'), is: s => /Skipping|Skipped/.test(s.of('box-a')) },
  { act: 'move', name: 'Pin', key: 'mv-pin-a', set: x => x.panel.press('mv-more-a'), is: s => /[Pp]inned|Pinning/.test(s.of('box-a')) },
  { act: 'move', name: 'Tell several', key: 'mv-many', is: s => s.has('mv-box-many') },
  { act: 'move', name: 'New session', key: 'mv-start', is: s => s.has('mv-box-start') },
  { act: 'toggle', name: 'Open a card', key: 'card-a', is: s => s.has('shut-a') || /Build the scanner[\s\S]*Test it/.test(s.of('box-a') || s.text) },
]
/** Presses of the panel that no case above can set up here, each with the reason. */
const ELSEWHERE: Record<string, string> = {
  copy: 'nothing on the panel changes: the text goes to the clipboard and the app says so',
  keep: 'words that could not be saved: memory alone, no call at all',
  seen: 'the line about news: memory first, then the store, as Updates',
  leaveDemo: 'sample data: memory alone',
  lookNow: 'stands there only while an update is blocked; it says so in the first line it runs',
  go: 'tested below, on a session that has stopped',
}

/** Somebody looks at the panel. */
const seen = (w: World) => w.procs.get('panel').tree()
const stage = async (set?: Case['set']): Promise<Stage> => {
  const w = new World(); const panel = await w.boot('panel'); const s = new Screen(panel); const a = await busy(w, 'a'); await busy(w, 'b'); await w.advance(6000)
  const x = { w, panel, s, a }
  await set?.(x)
  s.draw(); await w.advance(1500)
  return x
}
/** Presses it on the screen as it stands, with the store slow from that moment, and says after how long the effect was drawn. */
const time = async ({ w, s }: Stage, c: Case): Promise<number | undefined> => {
  const b = c.one ? all(s.tree).find(x => x?.props?.onPress && words(x).includes(c.one!)) : c.type ? s.find(c.key) : all(s.tree).find(x => x?.props?.key === c.key && x.props.onPress) ?? all(s.tree).find(x => String(x?.props?.key ?? '').startsWith(c.key) && x.props.onPress)
  if (!b) throw new Error(`no button for ${c.name}: ${all(s.tree).map(x => x?.props?.key).filter(Boolean).join(' ')}`)
  if (c.act !== 'toggle') expect([c.name, 'before', c.is(s)]).toEqual([c.name, 'before', false])
  w.lag = LAG
  const at = w.now
  if (c.type) b.props.onSubmit(c.type); else void b.props.onPress()
  for (let i = 0; i < 8; i++) await new Promise(r => setImmediate(r))
  while (w.now - at <= 12_000) { if (c.is(s)) return w.now - at; await w.advance(100) }
  return undefined
}

for (const c of CASES) test(`${c.name}: drawn within a second while every call to the store takes ${LAG / 1000} s`, async () => {
  const x = await stage(c.set)
  const took = await time(x, c)
  if (process.env.SHOW) console.log(`${c.name.padEnd(28)} ${took ?? 'not within 12 s'} ms`)
  expect(took ?? Infinity).toBeLessThanOrEqual(1000)
})

test('Restart on a session that closed too often: its card says so within a second', async () => {
  const x = await stage(async ({ w, a }) => { a.kill(); w.store.set('g:a', { v: { n: 4, at: w.now, no: 'It was opened again several times and closed each time' }, n: 1 }); for (let i = 0; i < 100; i++) { await w.advance(1000); await seen(w) } })
  const took = await time(x, { act: 'go', name: 'Restart', key: 'more-a', is: s => /Going on, as you asked/.test(s.text) && !s.has('more-a') })
  expect(took ?? Infinity).toBeLessThanOrEqual(1000)
})
test('no press of the panel is left out of the list above', () => {
  const src = readFileSync(new URL('../hooks/view.ts', import.meta.url), 'utf8')
  const acts = [.../export type Acts = NavActs & \{([\s\S]*?)\n\}/.exec(src)![1]!.matchAll(/^  (\w+)\??: \(/gm)].map(m => m[1]!)
  expect(acts.length).toBeGreaterThan(20)
  expect(acts.filter(a => !CASES.some(c => c.act === a) && !(a in ELSEWHERE))).toEqual([])
})

test('drawing waits for nothing: with a store that never answers the panel still draws, and its seconds go on', async () => {
  const x = await stage(); x.w.lag = 1e9
  let isDrawn = false; void x.panel.tree().then(() => { isDrawn = true }); for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r))
  expect(isDrawn).toBe(true)
  const n = x.s.drawings; await x.w.advance(10_000); expect(x.s.drawings - n).toBeGreaterThanOrEqual(2)
})

test('the store refuses every write: the press is drawn, and then its card or the panel says that it did not go through', async () => {
  const x = await stage(); x.w.isLocked = () => true
  await x.panel.press('hold-a'); await x.w.advance(300); expect(x.s.of('hold-a')).toContain('Pausing')
  await x.w.advance(9000); expect(x.s.text).toContain('was not paused')
  await x.panel.press('hand-a'); await x.w.advance(300); expect(x.s.of('hand-a')).toContain('Handing off')
  await x.w.advance(9000); expect(x.s.text).toContain('did not go through')
})
