// What the eye found wrong in pictures of the panel, held here so that it stays repaired.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { breadth } from '../hooks/letters'
import { tall } from '../hooks/tall'
import { World } from './world'
setDefaultTimeout(60_000)
const every = (x: any, is: (n: any) => boolean): any[] => (x && typeof x === 'object' ? [...(is(x) ? [x] : []), ...(x.children ?? []).flatMap((y: any) => every(y, is))] : [])
const find = (x: any, k: string) => every(x, n => n.props?.key === k)[0]
/** The words as drawn, so cut ones are cut here too. */
const drawn = (x: any) => every(x, n => n.type === 'Svg').map(n => [...String(n.props.source).matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]).join(' ')).filter(Boolean)
const todos = (n: number, done: number) => Array.from({ length: n }, (_, i) => ({ content: `Step number ${i + 1} of the plan`, status: i < done ? 'completed' : i === done ? 'in_progress' : 'pending' }))
/** A new width is drawn with the next look at the sessions. */
const at = async (w: any, panel: any, cols: number) => { await panel.tree(cols); await w.advance(2000); return panel.tree(cols) }
async function some(n: number, steps = 10) {
  const w = new World() as any, panel = await w.boot('panel'), p: any[] = []
  for (let i = 0; i < n; i++) { p[i] = await w.boot('s' + i); void p[i].say('Do it'); await w.advance(300) }
  for (const x of p) await x.tool('TodoWrite', { todos: todos(steps, 1) })
  await w.advance(4000)
  return { w, panel, p }
}

test('plain letters are measured near their true width, and never under it', () => {
  // Measured in Segoe UI at 100 pixels.
  for (const [t, true_] of [['Now: Running npm test', 0.871], ['Step number 4 of the plan, with some more words that say what it is about', 0.872]] as const) {
    const real = true_ * breadth(t, 100, 700), said = breadth(t, 100, 400)
    expect(said).toBeGreaterThan(real * 1.02); expect(said).toBeLessThan(real * 1.06)
  }
})

test('one line per session: the step and what it does now are both readable at 160 columns, and every line is equally tall', async () => {
  const { w, panel, p } = await some(5)
  for (const x of p) void x.tool('Bash', { command: 'npm test' }).catch(() => 0)
  await w.advance(20_000)
  const t = await at(w, panel, 160)
  const lines = [0, 1, 2, 3, 4].map(i => find(t, 'box-s' + i))
  for (const l of lines) { const d = drawn(l); expect(d).toContain('Step 2 of 10: Step number 2 of the plan'); expect(d.some(x => x.startsWith('▸') && x.includes('Running npm test'))).toBe(true) }
  expect(new Set(lines.map(tall)).size).toBe(1)
})

test('a lone message is whole while there is room, and the box keeps its height as more come', async () => {
  const { w, panel, p } = await some(1)
  const long = 'I read the log of the app first and then the part that draws the list, because the fault shows only there. The next thing is a test that holds the height of it all.'
  p[0].saying = long; void p[0].tool('Bash', { command: 'npm test' }).catch(() => 0); await w.advance(20_000)
  const one = find(await at(w, panel, 160), 'live-s0'); expect(drawn(one).join(' ')).toContain('holds the height of it all.')
  for (let i = 0; i < 5; i++) { p[0].saying = `${i} ${long}`; void p[0].tool('Bash', { command: 'npm test' }).catch(() => 0); await w.advance(9000) }
  const five = find(await at(w, panel, 160), 'live-s0'); expect(drawn(five).length).toBeGreaterThan(drawn(one).length - 4); expect(Math.abs(tall(five) - tall(one))).toBeLessThanOrEqual(8)
})

test('a question on a line stands in a frame, and every field of one line shows its whole hint', async () => {
  const { w, panel, p } = await some(5)
  void p[2].asks('AskUserQuestion', { questions: [{ question: 'Which one?', header: 'Pick', multiSelect: false, options: [{ label: 'This', description: 'a' }, { label: 'That', description: 'b' }] }] })
  await w.advance(6000)
  for (const cols of [60, 120, 200]) {
    const t = await at(w, panel, cols), q = every(find(t, 'low-s2'), n => String(n.props?.key).startsWith('frame-'))
    expect(q).toHaveLength(1); expect(q[0].props.borderStyle).toBe('round')
    for (const f of every(t, n => n.type === 'Input' && !(n.props.rows > 1))) expect(String(f.props.placeholder).length).toBeLessThanOrEqual(24)
  }
})

test('opened, every step stands there; with more than a thousand in open cards only those around the present one', async () => {
  const few = await some(1, 40); await few.panel.press('card-s0')
  expect(every(find(await at(few.w, few.panel, 160), 'steps-s0'), n => /^(s-|now-)/.test(String(n.props?.key)))).toHaveLength(40)
  const many = await some(3, 400); for (const i of [0, 1, 2]) await many.panel.press('card-s' + i)
  expect(every(find(await at(many.w, many.panel, 160), 'steps-s0'), n => /^(s-|now-)/.test(String(n.props?.key))).length).toBeLessThan(20)
})

test('a slim card has its time under the name, so neither is cut; a wide one beside it', async () => {
  const { w, panel } = await some(1)
  const head = async (cols: number) => { const b = find(await at(w, panel, cols), 'card-s0'); return every(b, n => n.props?.justifyContent === undefined && n.props?.alignItems === 'flex-end').length }
  expect(await head(60)).toBe(0); expect(await head(120)).toBe(1)
})

test('a part that is cut counts as tall as its cut', () => {
  const svg = { type: 'Svg', props: { height: 500 } }
  expect(tall({ type: 'Box', props: { height: 10, overflow: 'hidden' }, children: [svg] })).toBe(182); expect(tall({ type: 'Box', props: {}, children: [svg] })).toBe(500)
})
