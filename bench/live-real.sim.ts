// What a card says a session is doing comes from that session's own calls, never from the panel's polls of the app.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
test('the panel’s own calls are not the session’s actions; its real ones are on the card and on the line', async () => {
  const w = new World() as any
  const panel = await w.boot('panel'); const all: any[] = []
  for (const id of ['a', 'b', 'c', 'd', 'e']) { const p = await w.boot(id); void p.say('work'); all.push(p); await w.advance(500) }
  const a = all[0]
  await a.tool('Bash', { command: 'x', description: 'Build the parser' })
  for (let i = 0; i < 5; i++) await a.tool('mcp__ccd_session_mgmt__get_session', { tool_use_id: 'toolu_plugin_' + i, session_id: 'self' })
  await w.advance(45_000)
  const done = w.val('s:a').acts.list.map((y: any) => y.what); expect(done).toContain('Build the parser'); expect(done.join()).not.toContain('get session')
  const text = await panel.text()
  expect(text).toContain('▸ '); expect(text).toContain('Running npm test')
  expect(text).not.toContain('get session')
})
