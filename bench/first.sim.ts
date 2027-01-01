// The small purple box: what you type there goes before every open step, on the card at once and in the session's message.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
const words = (x: any): string => (typeof x === 'string' || typeof x === 'number' ? String(x) : Array.isArray(x) ? x.map(words).join('\n') : [x?.props?.alt ?? '', x?.children ? words(x.children) : ''].join('\n'))
async function stage(isBusy = true) {
  const w = new World() as any, panel = await w.boot('panel'), a = await w.boot('a'); void a.say('Do it', 1e9, undefined, true); await w.advance(1000)
  await a.tool('TodoWrite', { todos: ['Read it', 'Build it', 'Ship it'].map((content, i) => ({ content, status: i === 0 ? 'completed' : i === 1 && isBusy ? 'in_progress' : 'pending' })) }); await w.advance(3000)
  return { w, panel, a }
}
for (const how of ['tree', 'term'] as const) test(`${how === 'tree' ? 'app' : 'terminal'}: it stands after the step under way and before every open one, the newest first, and the orange box stays last`, async () => {
  const { w, panel } = await stage(); w.dropNext = 1000; await panel.press('card-a'); await w.advance(1000)
  await panel.type('a', 'Paint the gate'); await panel.type('a', 'Mend the roof', 'first'); await panel.type('a', 'Close the door', 'first'); await w.advance(300)
  const t = words(how === 'tree' ? await panel.tree(200) : await panel.term(150)), from = t.slice(t.lastIndexOf('Build it') < 0 ? 0 : t.search(/▲\s+(?:▲ )?Close the door/) < 0 ? 0 : t.search(/▲\s+(?:▲ )?Close the door/))
  const names = ['▲', 'Close the door', 'Mend the roof', 'Ship it', 'Paint the gate'], steps = from.slice(from.search(/▲\s+(?:▲ )?Close the door/))
  expect(names.map(n => steps.indexOf(n)).every((x, i, l) => x >= 0 && (i === 0 || x > l[i - 1]!)) || steps).toBe(true)
})
test('the session is told to do it first, each arrives once, and one that waits goes out before older ones', async () => {
  const { w, panel, a } = await stage(); w.dropNext = 2
  await panel.type('a', 'Paint the gate'); await panel.type('a', 'Mend the roof', 'first'); await w.advance(30_000)
  const got = a.messages.map((m: any) => (typeof m === 'string' ? m : JSON.stringify(m))).filter((t: string) => t.includes('lanterns-'))
  expect(got.filter((t: string) => t.includes('Mend the roof')).length).toBe(1); expect(got.filter((t: string) => t.includes('Paint the gate')).length).toBe(1)
  const roof = got.find((t: string) => t.includes('Mend the roof'))!
  expect(roof).toContain('FIRST IN LINE'); expect(roof).toContain('above every step that is still open'); expect(got.find((t: string) => t.includes('Paint the gate'))).not.toContain('FIRST IN LINE')
})
test('the purple box is above the orange one, everywhere it stands, and lower', async () => {
  const { panel } = await stage()
  const find = (x: any, out: any[] = []): any[] => { const k = String(x?.props?.key ?? ''); if (/^(first-box|field)-/.test(k)) out.push(x); for (const y of Array.isArray(x?.children) ? x.children : []) find(y, out); return out }
  for (const t of [await panel.tree(200), await panel.term(150), await panel.tree(60), await panel.term(60)]) {
    const l = find(t); expect(l.length).toBeGreaterThan(1)
    for (let i = 0; i < l.length; i += 2) { expect(l[i].props.key).toMatch(/^first-box-/); expect(l[i + 1].props.key).toMatch(/^field-/); expect(l[i].props.borderStyle).toBeUndefined(); expect(l[i + 1].props.borderStyle).toBe('round') }
  }
})
