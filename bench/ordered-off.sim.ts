// A hand-off that you order is carried out once, also where the copy of this mod that took the order is replaced by a new
// version in that very moment: the end of a reply is when both happen.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(120_000)
for (const from of ['hand-a', 'all-alloff']) test(`${from}: a new version is loaded as the reply ends, at any moment: the hand-off runs exactly once and nothing sends it on`, async () => {
  for (const at of [0, 100, 300, 600, 900, 1500, 3000]) {
    const w = new World() as any; w.store.set('goon', { v: true, n: 1 }); const cli = from === 'all-alloff' ? { env: { CLAUDE_CODE_ENTRYPOINT: 'cli' } } : {}
    const panel = await w.boot('panel', cli), a = await w.boot('a', cli); void a.say('Do it', 1e9, undefined, true); await w.advance(2000)
    await a.tool('TodoWrite', { todos: [{ content: 'One', status: 'in_progress' }, { content: 'Two', status: 'pending' }] }); await w.advance(4000)
    await panel.press(from); let i = 0; for (; i < 200 && a.turn; i++) await w.advance(50)
    await w.advance(at); await a.update('../hooks'); await w.advance(60_000)
    expect([at, a.ranCommands.filter((c: string) => c === 'handoff').length]).toEqual([at, 1])
    expect([at, a.prompts.filter((t: string) => /cut off|lanterns-go/.test(t)).length]).toEqual([at, 0])
  }
})
for (const from of ['hand-a', 'all-alloff']) test(`${from}: the new version comes in the instant the reply is ended, before the command has run`, async () => {
  const w = new World() as any; w.store.set('goon', { v: true, n: 1 }); const cli = from === 'all-alloff' ? { env: { CLAUDE_CODE_ENTRYPOINT: 'cli' } } : {}
  const panel = await w.boot('panel', cli), a = await w.boot('a', cli); void a.say('Do it', 1e9, undefined, true); await w.advance(2000)
  await a.tool('TodoWrite', { todos: [{ content: 'One', status: 'in_progress' }, { content: 'Two', status: 'pending' }] }); await w.advance(4000)
  // The copy that took the order is gone for good: nothing it still meant to do happens.
  w.onAbort = (p: any) => { if (p !== a) return; w.onAbort = undefined; void a.update('../hooks'); return new Promise(() => {}) }
  await panel.press(from); await w.advance(90_000)
  expect(a.updates).toBe(1)
  expect(a.ranCommands.filter((c: string) => c === 'handoff')).toHaveLength(1)
  expect(a.prompts.filter((t: string) => /cut off|lanterns-go/.test(t))).toEqual([])
})
// A hand-off ordered in plain words and carried out by reading the skill leaves no mark of a command: what its own check wrote down counts.
const saved = (w: any, word: string, more: object = {}) => {
  const own = w.isOwn; w.isOwn = (f: string) => own.call(w, f) || f.includes('/lanterns/ledger/')
  const put = (f: string, v: string) => w.owns.set(f, { v, n: ++w.writes })
  put('/c/lanterns/ledger/a.md', `# Ledger\n\n## 1 | ${new Date(w.now - 300_000).toISOString()} | typed\n> ${word}\n`)
  put('/c/lanterns/ledger/a.check.json', JSON.stringify({ sid: 'a', at: w.now, savedAt: w.now, pass: true, saved: true, entries: 1, steps: 2, open: 2, missing: [], ...more }))
}
for (const [name, word, more, most] of [
  ['ordered in plain words', 'i just clicked alloff, fix it and then do it yourself', {}, 0],
  ['not ordered by you', 'Carry on with every step', {}, 1],
  ['ordered but not saved', 'make the handoff', { saved: false }, 1],
] as const) for (const how of ['a new version loads', 'the process ends and is opened again']) test(`a hand-off ${name}: ${how}: sent on ${most} times`, async () => {
  const w = new World() as any; w.files = ['/c/skills/handoff/SKILL.md']; w.store.set('goon', { v: true, n: 1 }); await w.boot('panel'); const a = await w.boot('a'); void a.say('Do it', 1e9, undefined, true); await w.advance(2000)
  await a.tool('TodoWrite', { todos: [{ content: 'One', status: 'in_progress' }, { content: 'Two', status: 'pending' }] }); await w.advance(4000)
  saved(w, word, more)
  const sent = (p: any) => p.prompts.filter((t: string) => /cut off|lanterns-go/.test(t)).length
  if (how === 'a new version loads') { await a.finish('Saved.'); await a.update('../hooks'); await w.advance(600_000); expect(Math.min(1, sent(a))).toBe(most) }
  else { a.alive = false; await w.advance(5000); const b = await w.boot('a'); await w.advance(600_000); expect(Math.min(1, sent(a) + sent(b))).toBe(most) }
})
test('handed off under an older version, and you wrote here since: a new version sets it going again', async () => {
  for (const isWritten of [true, false]) {
    const w = new World() as any; w.store.set('goon', { v: true, n: 1 }); await w.boot('panel'); const a = await w.boot('a'); void a.say('Do it', 1e9, undefined, true); await w.advance(2000)
    await a.tool('TodoWrite', { todos: [{ content: 'One', status: 'in_progress' }, { content: 'Two', status: 'pending' }] }); await w.advance(4000)
    saved(w, 'make the handoff'); await a.finish('Saved.'); await w.advance(60_000); expect(a.prompts.filter((t: string) => /lanterns-go/.test(t)).length).toBe(0)
    if (isWritten) { const k = '/c/lanterns/ledger/a.md'; w.owns.set(k, { v: w.owns.get(k).v + `\n## 2 | ${new Date(w.now).toISOString()} | typed\n> go on, never stop\n`, n: ++w.writes }) }
    await w.advance(2000); await a.update('../hooks'); await w.advance(60_000)
    expect([isWritten, a.prompts.filter((t: string) => /cut off|lanterns-go/.test(t)).length > 0]).toEqual([isWritten, isWritten])
  }
})
