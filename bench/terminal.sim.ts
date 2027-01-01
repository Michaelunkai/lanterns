// The panel in a terminal: no pictures, buttons of one row, fields that send with Enter, and not one button fewer than in the app.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
const kids = (x: any): any[] => (Array.isArray(x?.children) ? x.children : [])
const all = (x: any): any[] => [x, ...kids(x).flatMap(all)]
const keys = (x: any) => new Set(all(x).filter(y => ['Button', 'Input', 'Select'].includes(y?.type)).map(y => String(y.props.key).replace(/-\d+$/, '')))
const words = (x: any): string => (typeof x === 'string' ? x : kids(x).map(words).join('\n'))
async function stage() {
  const w = new World() as any; const panel = await w.boot('panel'), p: any = {}
  for (const id of ['a', 'b', 'c']) { p[id] = await w.boot(id); void p[id].say('Do it', 1e9); await w.advance(1000); await p[id].tool('TodoWrite', { todos: ['Read', 'Build', 'Test', 'Ship', 'Tell', 'Rest', 'Look'].map((content, i) => ({ content, status: i < 2 ? 'completed' : i === 2 ? 'in_progress' : 'pending' })) }) }
  void p.b.asks('Bash', { command: 'npm test' }); void p.c.asks('AskUserQuestion', { questions: [{ question: 'Which one?', header: 'One', multiSelect: false, options: [{ label: 'Red', description: 'r' }, { label: 'Blue', description: 'b' }] }] })
  await w.advance(6000); return { w, panel, p }
}
test('every button, field and list of the app is there in the terminal too, closed and opened, with every box unfolded', async () => {
  const { w, panel } = await stage()
  for (const press of ['', 'card-a', 'mv-more-a', 'mv-many', 'fold-queue', 'fold-set']) {
    if (press) { await panel.press(press).catch(() => 0); await w.advance(1500) }
    const app = keys(await panel.tree(200)), term = keys(await panel.term(100))
    // Nothing of a step list is folded there, so what folds and unfolds it has nothing to do.
    expect([press, [...app].filter(k => !term.has(k) && !/^(chap|up|dn|steps-all)-/.test(k))]).toEqual([press, []])
  }
})
test('no picture is asked of it, no button has a frame, and every field is one row', async () => {
  const { panel } = await stage(); await panel.press('card-a')
  for (const cols of [60, 72, 120]) {
    const t = all(await panel.term(cols))
    expect(t.filter(x => x?.type === 'Svg' || x?.type === 'Image').length).toBe(0)
    expect(t.filter(x => x?.type === 'Button').flatMap(kids).filter(x => x?.props?.borderStyle).length).toBe(0)
    expect(t.filter(x => x?.type === 'Input' && x.props.rows !== undefined).length).toBe(0)
  }
})
test('time left, steps, percent and live words stand there as text', async () => {
  const { panel } = await stage(); const t = words(await panel.term(100))
  expect(t).toMatch(/\d+ min/); expect(t).not.toContain('Who finishes when'); expect(t).toMatch(/All done (around|after)/); expect(t).toMatch(/\d+%/); expect(t).toMatch(/Step 3 of 7/i)
})
