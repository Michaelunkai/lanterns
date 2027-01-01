// Clean finished: at once, in every session, and nothing it hid ever comes back by itself.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
const list = (p: any, names: string[], done: number) => p.tool('TodoWrite', { todos: names.map((content, i) => ({ content, status: i < done ? 'completed' : i === done ? 'in_progress' : 'pending' })) })
const N = ['Read the code', 'Build the scanner', 'Test the scanner', 'Write it down', 'Ship it']
async function stage(ids = ['a', 'b', 'c']) {
  const w = new World() as any; const panel = await w.boot('panel'), p: any = {}
  for (const id of ids) { p[id] = await w.boot(id); void p[id].say('Do it', 1e9); await w.advance(1000); await list(p[id], N, 2) }
  await w.advance(5000); for (const id of ids) await panel.press('card-' + id).catch(() => 0)
  return { w, panel, p }
}
const shows = async (panel: any) => { const t = await panel.text(); return (t.match(/Read the code|Build the scanner/g) ?? []).length }
test('one press hides every finished step of every session in that same moment, and the rest counts from one', async () => {
  const { panel } = await stage(); expect(await shows(panel)).toBeGreaterThanOrEqual(3)
  await panel.press('clean'); expect(await shows(panel)).toBe(0); expect(await panel.text()).toContain('Step 1 of 3')
})
test('a list written anew, a slow store, a store that refuses for a minute and a record that blinks bring nothing back', async () => {
  const { w, panel, p } = await stage(); w.lag = 9000; w.isLocked = (k: string) => k.startsWith('cl:')
  await panel.press('clean'); expect(await shows(panel)).toBe(0)
  for (let i = 0; i < 30; i++) { await w.advance(2000); expect(await shows(panel)).toBe(0) }
  w.lag = 0; w.isLocked = () => false
  await list(p.a, ['A new first step', ...N], 0).catch(() => 0); await p.a.tool('TodoWrite', { todos: [{ content: 'Look again', status: 'in_progress' }, ...N.map((content, i) => ({ content, status: i < 2 ? 'completed' : 'pending' }))] })
  const kept = w.beats.get('/c/lanterns/beats/s-b.json'); w.beats.delete('/c/lanterns/beats/s-b.json'); w.store.delete('s:b'); await w.advance(8000); if (kept && !w.beats.has('/c/lanterns/beats/s-b.json')) w.beats.set('/c/lanterns/beats/s-b.json', kept)
  for (let i = 0; i < 40; i++) { await w.advance(3000); expect(await shows(panel)).toBe(0) }
  const other = await w.boot('other'); await w.advance(6000); expect(await shows(other)).toBe(0)
})
test('steps finished after the press are shown, and the next press hides them too', async () => {
  const { w, panel, p } = await stage(['a']); await panel.press('clean'); await list(p.a, N, 3); await w.advance(3000)
  expect(await panel.text()).toContain('1 done'); await panel.press('clean'); expect(await panel.text()).toContain('Step 1 of 2')
})
