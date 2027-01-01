import { expect, test, setDefaultTimeout } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
const plan = (p: any) => p.tool('TodoWrite', { todos: [{ content: 'Read it', status: 'completed' }, { content: 'Build it', status: 'in_progress' }] })
const busy = async (w: World, id: string) => { const p = await w.boot(id); void p.say('Do ' + id); await w.advance(2000); await plan(p); return p }
/** Two paused sessions, one with the mod and one without, both archived while the app's list is slow to answer. */
const setup = async (wait = 3000) => {
  const w = new World(); const panel = await w.boot('panel'); await busy(w, 'a'); const p = w.plain('p'); void p.say('x'); await w.advance(9000)
  await panel.press('hold-a'); await panel.press('hold-app:local_p'); await w.advance(6000)
  w.listMs = 6_000_000; await w.advance(6000)
  await w.archive('a'); await w.archive('p', true); await w.advance(wait)
  expect(await panel.text()).toContain('Paused')
  return { w, panel }
}
const said = (w: World, id: string) => String(w.procs.get(id).prompts.at(-1))
for (const [key, id] of [['hold-a', 'a'], ['hold-app:local_p', 'p']] as const) test(`Resume on an archived paused session (${id}): unarchived and told to continue within a second`, async () => {
  const { w, panel } = await setup()
  await panel.press(key); await w.advance(900)
  expect(w.back).toEqual([id]); expect(said(w, id)).toContain('Carry on exactly where you left off'); expect(w.procs.get(id).turn).toBeDefined()
})
test('Resume all brings back every archived one', async () => {
  const { w, panel } = await setup()
  await panel.press('all'); await w.advance(900)
  expect(w.back.sort()).toEqual(['a', 'p'])
  for (const id of ['a', 'p']) expect(said(w, id)).toContain('Carry on exactly where you left off')
  await w.advance(20_000); expect(w.revived.sort()).toEqual(['a', 'p'])
})
for (const [key, id] of [['hold-a', 'a'], ['hold-app:local_p', 'p']] as const) test(`where the app will not unarchive (${id}), the card says why at once`, async () => {
  const { w, panel } = await setup(); w.noUnarchive = 'not allowed here'
  await panel.press(key); await w.advance(900)
  const t = await panel.text(); expect(t).toContain('Not resumed: it is archived and the app did not unarchive it: not allowed here'); expect(t).toContain('Paused')
  await w.advance(20_000); expect(w.revived).toEqual([]); expect(await panel.text()).toContain('Not resumed')
})
// As the real app: each call takes a while. Both with a record still fresh and with one long silent.
for (const wait of [3000, 120_000]) for (const [key, id] of [['hold-a', 'a'], ['hold-app:local_p', 'p']] as const) test(`slow app calls, ${wait / 1000} s after archiving (${id}): one press, one message, no refusal`, async () => {
  const { w, panel } = await setup(wait); w.askMs = 200; const before = w.procs.get(id).prompts.length
  await panel.press(key); await w.advance(100); expect(await panel.text()).toContain('Resuming')
  await w.advance(850); expect(w.back).toEqual([id]); expect(w.revived).toEqual([id])
  await w.advance(20_000); expect(w.revived).toEqual([id]); expect(w.procs.get(id).prompts.length).toBe(before + 1)
  const t = await panel.text(); expect(t).not.toContain('Not resumed'); expect(w.val(id === 'a' ? 's:a' : 'l:local_p')?.hold ?? w.val('l:local_' + id)).toBeUndefined(); expect(t).not.toContain('Resuming')
})
test('while the app asks you about unarchiving, the card says so', async () => {
  const { w, panel } = await setup(); w.askMs = 8000
  await panel.press('hold-a'); await w.advance(18_000); expect(await panel.text()).toContain('Waiting for the app to unarchive it')
  await w.advance(20_000); expect(w.revived).toEqual(['a'])
})
