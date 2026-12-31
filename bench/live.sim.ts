// An update that loads while sessions run: from the version before (OLD=<its hooks folder>) to this one, and from
// this one to the next. The stand-in does what the docs say of a reload: a fresh copy of the code, the old copy's
// repeating timers stopped, and its calls refused once the hooks it was in have returned.
import { afterAll, expect, setDefaultTimeout, test } from 'bun:test'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { World } from './world'
setDefaultTimeout(60_000)
const NEW = import.meta.dir + '/../hooks', OLD = process.env.OLD
const tmp = mkdtempSync(tmpdir() + '/lanterns-live-'), NEXT = tmp + '/hooks'
cpSync(NEW, NEXT, { recursive: true })
const code = readFileSync(NEXT + '/register.ts', 'utf8'), version = /const VERSION = '([\d.]+)'/.exec(code)![1]!
writeFileSync(NEXT + '/register.ts', code.replace(`const VERSION = '${version}'`, "const VERSION = '99.0.0'"))
afterAll(() => rmSync(tmp, { recursive: true }))
const ways: [string, string, string, string][] = [['this version to the next', NEW, NEXT, '99.0.0'], ...(OLD && existsSync(OLD) ? [['the version before to this one', OLD, NEW, version] as [string, string, string, string]] : [])]
const words = (x: any): string => (typeof x === 'string' ? x : (x?.children ?? []).map(words).join('\n'))
const card = async (p: any, id: string) => { const f = (x: any): any => (x?.props?.key === 'box-' + id ? x : (x?.children ?? []).map?.(f).find(Boolean)); return words(f(await p.tree())) }
const mins = (t: string) => { const l = t.split('\n').find(l => /^(\d+ (min|h)|under 1 min)/.test(l)) ?? ''; return /under/.test(l) ? 0 : /(\d+) h(?: (\d+))?/.test(l) ? Number(RegExp.$1) * 60 + Number(RegExp.$2 || 0) : parseInt(l) }
const todo = (p: any, done: number, names = ['Read it', 'Build the scanner', 'Test it', 'Write the notes']) => p.tool('TodoWrite', { todos: names.map((content, i) => ({ content, status: i < done ? 'completed' : i === done ? 'in_progress' : 'pending' })) }).then((r: any) => { p.file.push({ type: 'assistant', timestamp: new Date(p.world.now).toISOString(), message: { content: [{ type: 'tool_use', id: 'td' + done, name: 'TodoWrite', input: { todos: names.map((content, i) => ({ content, status: i < done ? 'completed' : i === done ? 'in_progress' : 'pending' })) } }] } }, { type: 'user', timestamp: new Date(p.world.now).toISOString(), message: { content: [{ type: 'tool_result', tool_use_id: 'td' + done, content: 'ok' }] } }); return r })
let made = 0
for (const [name, FROM, TO, v] of ways) {
  const begin = async () => {
    // Every start gets folders of its own: the parts a copy imports are kept by their folder, so sessions of one
    // start would otherwise remember what those of the start before had learned, which no new process does.
    const own = `${tmp}/${++made}`, from = own + '/from', to = own + '/to'
    cpSync(FROM, from, { recursive: true }); cpSync(TO, to, { recursive: true })
    const w = new World(); w.dirOf = () => from; w.onDisk = 'x'
    const panel = await w.boot('panel'), a = await w.boot('a'); for (const p of [panel, a]) p.world = w
    void a.say('Do it'); await w.advance(2000); await todo(a, 1); await w.advance(6000)
    const update = async (list = [panel, a]) => { w.onDisk = v; for (const p of list) await p.update(to) }
    return { w, panel, a, update }
  }
  test(`${name}: in the middle of a reply nothing stops, nothing looks cut off, and the minutes go on falling`, async () => {
    for (const at of [0, 700, 2100, 3900, 4100, 6500, 8800]) {
      const { w, panel, a, update } = await begin(); await w.advance(at)
      const turn = a.turn, before = mins(await card(panel, 'a')); await update()
      let last = before
      for (let i = 0; i < 40; i++) { await w.advance(3000); const t = await card(panel, 'a'); expect(t).not.toContain('Cut off'); expect(t).toContain('Build the scanner'); const n = mins(t); expect(n).toBeLessThanOrEqual(last); last = n }
      expect(before - last).toBeGreaterThanOrEqual(1); expect(before - last).toBeLessThanOrEqual(3)
      expect(a.turn).toBe(turn); expect(turn.isAborted).toBeUndefined(); expect(a.prompts.length).toBe(1); expect(w.val('s:a').state).toBe('work')
      expect(await panel.text()).toContain(`Lanterns ${v}, in `); expect(await panel.text()).not.toContain('still run')
      await todo(a, 2); await w.advance(2000); expect(await card(panel, 'a')).toContain('Step 3 of 4: Test it')
    }
  })
  test(`${name}: a demand on its way when the update loads arrives once, and its steps are counted once`, async () => {
    for (const at of [0, 300, 900, 2600, 4000, 9000]) {
      const { w, panel, a, update } = await begin(); w.toolMs = 20_000; await w.advance(3000)
      await panel.type('a', 'Add a map'); await w.advance(at); await update(); await w.advance(90_000)
      expect(a.file.filter((x: any) => x.type !== 'queue-operation' && JSON.stringify(x).includes('Add a map')).length).toBe(1)
      expect([...w.store].filter(([k]) => k.startsWith('a:')).map(([, c]) => c.v.state)).toEqual(['taken'])
    }
  })
  test(`${name}: a paused session stays paused and uses nothing, and Resume still works`, async () => {
    for (const at of [100, 600, 5000]) {
      const { w, panel, a, update } = await begin(); await panel.press('hold-a'); await w.advance(at); await update(); await w.advance(3000)
      const used = a.requests; await w.advance(600_000); expect(a.requests).toBe(used); expect(await card(panel, 'a')).toContain('Paused')
      await panel.press('hold-a'); await w.advance(8000); expect(a.requests).toBeGreaterThan(used); expect(a.prompts.length).toBe(2)
    }
  })
  test(`${name}: an open question stays open, and its answer sets the session going`, async () => {
    const { w, panel, a, update } = await begin(); let answer: any
    void a.fire('tool.call', { tool: 'AskUserQuestion', tool_use_id: 'q', questions: [{ question: 'Which?' }] }, () => new Promise(r => { answer = r })); await w.advance(1000); expect(w.val('s:a').state).toBe('ask')
    a.turn.isAborted = false; await update(); await w.advance(1500)
    answer({ result: 'red' }); await w.advance(20_000); expect(w.val('s:a').state).toBe('work'); expect(await card(panel, 'a')).not.toContain('once you answer')
  })
  test(`${name}: a step ticked while the copies change over is not missed, and a reply that ends then is seen to end`, async () => {
    const { w, panel, a, update } = await begin()
    // Seen by the old copy alone: only the session's file tells the new one.
    await todo(a, 2); w.store.set('s:a', { ...w.store.get('s:a')!, v: { ...w.val('s:a'), steps: w.val('s:a').steps.map((s: any, i: number) => ({ ...s, status: i < 1 ? 'done' : i === 1 ? 'now' : 'todo' })) } })
    await update(); await w.advance(12_000); expect(await card(panel, 'a')).toContain('Test it')
    a.turn.isAborted = true; const t = a.turn; a.turn = undefined; t.stop?.(); await w.advance(12_000); expect(w.val('s:a').state).not.toBe('work')
  })
  test(`${name}: sessions on both versions share the panel in the meantime`, async () => {
    const { w, panel, a, update } = await begin(); await update([panel]); await w.advance(3000); const t = await panel.text(); expect(t).toContain('in 0 of 1 running sessions'); expect(await card(panel, 'a')).toContain('Build the scanner')
    await panel.type('a', 'Add a map'); await w.advance(40_000); expect(a.file.filter((x: any) => x.type !== 'queue-operation' && JSON.stringify(x).includes('Add a map')).length).toBe(1)
    await panel.press('hold-a'); await w.advance(6000); expect(await card(panel, 'a')).toContain('Paused'); await update([a]); await w.advance(3000); expect(await panel.text()).toContain('in the one running session')
  })
}
test('background work and an open card carry over', async () => {
  const w = new World(); w.dirOf = () => NEW; const panel = await w.boot('panel'), a = await w.boot('a'); void a.say('Do it'); await w.advance(3000); a.world = w; await todo(a, 1); await a.shell('b1', 'npm run dev'); await w.advance(3000)
  await panel.press('card-a'); expect(await card(panel, 'a')).toContain('Read it'); await panel.update(NEXT); await a.update(NEXT); await w.advance(2000); expect(await card(panel, 'a')).toContain('Read it')
  await panel.press('hold-a'); await w.advance(3000); expect(a.bg.size).toBe(0); await panel.press('hold-a'); await w.advance(4000); expect(a.prompts.at(-1)).toContain('npm run dev')
})
test('where the update does not load, the version before goes on and the panel says so', async () => {
  const w = new World(); w.dirOf = () => NEW; const panel = await w.boot('panel'); void panel.say('x'); w.onDisk = '99.0.0'; await panel.update(tmp + '/nowhere').catch(() => 0); await w.advance(25_000)
  expect(await panel.text()).toContain('Lanterns 99.0.0 is installed but has not loaded in this session')
})
test('a restart is still a restart: what was cut off goes on where it was', async () => {
  const w = new World(); w.dirOf = () => NEW; const panel = await w.boot('panel'), a = await w.boot('a'); a.world = w; void a.say('Do it'); await w.advance(2000); await todo(a, 1); await w.advance(5000); a.kill(); await w.advance(3000); const b = await w.boot('a'); await w.advance(6000)
  expect(b.prompts.length).toBe(2); expect(b.prompts[1]).toContain('cut off when its process ended'); expect(b.prompts[1]).toContain('Next is step 2: Build the scanner'); expect(await card(panel, 'a')).toContain('Step 2 of 4')
})
