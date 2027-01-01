// Very long step lists in a terminal: the whole panel stays under the 100,000 characters the app draws, and every step keeps its row.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { longestFor } from '../hooks/term'
import { World } from './world'
setDefaultTimeout(60_000)
const words = (x: any): string => (typeof x === 'string' || typeof x === 'number' ? String(x) : Array.isArray(x) ? x.map(words).join('') : x?.children ? words(x.children) : '')
const all = (x: any): any[] => [x, ...(Array.isArray(x?.children) ? x.children.flatMap(all) : [])]
const text = (i: number) => `STEP 8${i}: made-up step ${i}, look at the "shed" and say what ${'is wrong with its roof and its door '.repeat(4)}(~2 min)`
for (const cols of [80, 130, 220]) for (const press of ['', 'card-a']) test(`800 steps beside two lists of 300, ${cols} columns, ${press ? 'opened' : 'closed'}`, async () => {
  const w = new World() as any, panel = await w.boot('panel')
  for (const [id, n] of [['a', 800], ['b', 300], ['c', 300]] as const) {
    const p = await w.boot(id); void p.say('Do it', 1e9, undefined, true); await w.advance(500)
    await p.tool('TodoWrite', { todos: Array.from({ length: n }, (_, i) => ({ content: text(i), status: i < 90 ? 'completed' : i === 90 ? 'in_progress' : 'pending' })) })
  }
  await w.advance(3000); if (press) { await panel.press(press); await w.advance(1500) }
  const t = await panel.term(cols), rows = all(t).filter(x => /^(s|now)-a/.test(String(x?.key ?? x?.props?.key ?? '')))
  console.log(cols, press, 'characters', words(t).length, 'rows', rows.length)
  expect(words(t).length).toBeLessThan(90_000)
  expect(rows.length).toBe(800)
  // The one under way is never cut.
  expect(words(t).includes(text(90).slice(0, 190))).toBe(true)
})
test('short texts are never cut, long ones share what is left', () => {
  expect(longestFor([10, 20, 30], 1000)).toBe(Infinity)
  expect(longestFor([10, 500, 500], 600, 0)).toBe(295)
})
