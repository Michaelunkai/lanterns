// A new drawing makes the app forget the buttons of the one before. So nothing is drawn anew while nothing changed.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
test('looked at for a minute: drawn when something changes, not every second', async () => {
  const w = new World() as any
  const panel = await w.boot('panel'); const a = await w.boot('a'); w.stepMs = 400_000
  void a.say('work'); await w.advance(20_000)
  panel.isWatched = 100; await panel.tree(100); panel.redraws = 0
  await w.advance(60_000)
  console.log('redraws in a minute', panel.redraws)
  expect(panel.redraws).toBeLessThan(20); expect(panel.redraws).toBeGreaterThan(8)
})
test('what changes is on the panel within two seconds', async () => {
  const w = new World() as any
  const panel = await w.boot('panel'); await w.boot('a'); w.stepMs = 400_000
  await w.advance(20_000); panel.isWatched = 100; await panel.tree(100); await w.advance(3000)
  panel.redraws = 0; const b = w.procs.get('a'); void b.say('work'); await w.advance(2000)
  expect(panel.redraws).toBeGreaterThan(0)
})
