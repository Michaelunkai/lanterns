import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)

// A question answered in its own session must not stay on another panel: its going is read and drawn at once, and not
// held back for two seconds the way other news is.
test('a card answered in its own session leaves another panel within a second', async () => {
  const w = new World(); const panel = await w.boot('panel'); w.stepMs = 1e9
  const a = await w.boot('a'); void a.say('Do a'); await w.advance(2000)
  for (let i = 0; i < 5; i++) {
    void a.asks('Bash', { command: 'rm -r build' + i }); await w.advance(3000)
    await panel.term()
    a.inApp('deny'); const before = panel.redraws ?? 0
    await w.advance(600)
    expect(panel.redraws ?? 0).toBeGreaterThan(before)
    await w.advance(200 + i * 130)
  }
})
