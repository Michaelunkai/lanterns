// Pause ends everything a session runs, at once, and nothing that arrives by itself costs a token until Resume.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
test('every kind of background work ends at once; automatic messages are dropped; Resume goes on at once and names them', async () => {
  const w = new World() as any
  const panel = await w.boot('panel'), a = await w.boot('a')
  void a.say('work'); await w.advance(3000)
  await a.tool('TodoWrite', { todos: [{ content: 'Build it', status: 'in_progress' }, { content: 'Test it', status: 'pending' }] })
  await a.shell('s1', 'cargo build --release --manifest-path the/long/path/that/must/survive/Cargo.toml')
  await a.shell('s2', 'npm run watch')
  a.helper('one'); await w.advance(3000)
  await panel.press('hold-a'); await w.advance(1000)
  expect([...a.bg.keys()]).toEqual([]); expect(a.agents.size).toBe(0); expect(a.turn).toBeUndefined()
  const n = a.prompts.length
  for (const kind of ['task-notification', 'scheduled-trigger', 'auto-continuation']) {
    const r = await a.fire('prompt.submit', { text: 'wake', origin: { kind } }, async () => ({}))
    expect(r.drop).toBe('Paused in Lanterns')
  }
  await w.advance(600_000)
  expect(a.prompts.length).toBe(n); expect(a.turn).toBeUndefined()
  await panel.press('hold-a'); await w.advance(5000)
  expect(a.prompts.length).toBe(n + 1)
  const said = a.prompts[n]
  expect(said).toContain('Carry on exactly where you left off'); expect(said).toContain('Cargo.toml'); expect(said).toContain('npm run watch'); expect(said).toContain('3 automatic messages')
})
test('a job that had finished by the pause is named as finished, not as one to start again', async () => {
  const w = new World() as any
  const panel = await w.boot('panel'), a = await w.boot('a')
  void a.say('work'); await w.advance(3000)
  await a.shell('s1', 'make done-already'); await a.shell('s2', 'make still-running')
  a.bg.delete('s1')
  await panel.press('hold-a'); await w.advance(2000); await panel.press('hold-a'); await w.advance(5000)
  const said = a.prompts.at(-1)
  expect(said).toContain('already finished; do not run them again'); expect(said.indexOf('make done-already')).toBeGreaterThan(said.indexOf('already finished'))
  expect(said.slice(said.indexOf('The pause ended these'), said.indexOf('These had already'))).not.toContain('done-already')
})
