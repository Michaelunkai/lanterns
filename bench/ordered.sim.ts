// A session a fresh /alloff order names is never sent on or opened again by the mod itself.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
const run = async (isNamed: boolean) => {
  const w = new World() as any
  w.store.set('goon', { v: true, n: 1 })
  const own = w.isOwn.bind(w), get = w.owns.get.bind(w.owns), has = w.owns.has.bind(w.owns)
  const file = (k: string) => k.endsWith('/skills/alloff/order.json')
  let order = ''
  w.isOwn = (f: string) => file(f) || own(f)
  w.owns.get = (k: string) => (file(k) ? { v: order, n: 1 } : get(k))
  w.owns.has = (k: string) => (file(k) ? order !== '' : has(k))
  const a = await w.boot('a')
  if (isNamed) order = JSON.stringify({ v: 2, epoch: w.now, targets: ['local_a'] })
  a.brain = async () => {
    if (!a.asked0) { a.asked0 = true; await a.tool('TodoWrite', { todos: [{ content: 'One', status: 'in_progress' }, { content: 'Two', status: 'pending' }] }) }
    a.isEnding = true; a.saying = 'One part is done. Next comes the other.'
  }
  void a.say('Do a', 1e9, undefined, true)
  await w.advance(120_000)
  return a.prompts.length
}
test('28: a session with steps left goes on by itself', async () => { expect(await run(false)).toBeGreaterThan(1) })
test('F8: one named by a fresh /alloff order is left alone', async () => { expect(await run(true)).toBe(1) })
