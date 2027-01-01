// Nothing but your own word ends a session's work while steps are open: as on 2027-01-01, when one click on alloff stopped two sessions.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(120_000)
const CLI = { env: { CLAUDE_CODE_ENTRYPOINT: 'cli' } }
const list = (p: any, done = 1) => p.tool('TodoWrite', { todos: ['One', 'Two', 'Three', 'Four', 'Five'].map((content, i) => ({ content, status: i < done ? 'completed' : i === done ? 'in_progress' : 'pending' })) })
const goes = (p: any) => p.prompts.filter((t: string) => t.includes('(lanterns-go)')).length
const ran = (p: any) => p.ranCommands.filter((c: string) => /handoff|alloff/.test(c)).length
async function stage(opt: any = {}) {
  const w = new World() as any; w.files = ['/c/skills/handoff/SKILL.md', '/c/skills/alloff/SKILL.md']; w.store.set('goon', { v: true, n: 1 }); const panel = await w.boot('panel', opt), p: any = {}
  for (const id of ['a', 'b']) { p[id] = await w.boot(id, opt); void p[id].say('Do it', 1e9, undefined, true); await w.advance(1500); await list(p[id]) }
  await w.advance(4000); return { w, panel, ...p }
}
for (const [kind, opt] of [['app', {}], ['terminal', CLI]] as const) test(`${kind}: one click on alloff, handoff or Archive stops nothing, and the second click long after it neither; two do`, async () => {
  const { w, panel, a, b } = await stage(opt), turns = [a.turn, b.turn]
  for (const key of ['all-alloff', 'hand-a', 'arch-a']) { await panel.click(key); await w.advance(12_000); expect([key, a.turn === turns[0], b.turn === turns[1], ran(a) + ran(b)]).toEqual([key, true, true, 0]) }
  // One click each on two different buttons is no second press.
  await panel.click('hand-a'); await panel.click('hand-b'); await w.advance(3000); expect(ran(a) + ran(b)).toBe(0)
  await w.advance(9000); await panel.press('hand-a'); await w.advance(20_000); expect([ran(a), ran(b)]).toEqual([1, 0])
})
for (const how of ['the reply ends early', 'the last thing was refused', 'the reply is cut off', 'an error of the server', 'a question stays open'] as const) test(`${how}, with steps open: it is sent on`, async () => {
  const { w, a } = await stage(), n = goes(a)
  if (how === 'the last thing was refused') { await a.fire('tool.call', { tool: 'Bash', command: 'x', toolUseId: 'u1' }, async () => ({ deny: 'a guard said no' })); await a.finish('That was refused.') }
  else if (how === 'the reply is cut off') { a.kill(); await w.advance(4000); const c = await w.boot('a'); await w.advance(60_000); return void expect(goes(a) + goes(c) + c.prompts.filter((t: string) => /cut off/.test(t)).length).toBeGreaterThan(n) }
  else if (how === 'an error of the server') { a.failure = { error: 'server_error', times: 1 }; await w.advance(180_000); expect(a.failure).toBeUndefined(); return void expect(goes(a)).toBeGreaterThan(n) }
  else await a.finish(how === 'a question stays open' ? 'Which colour do you want?' : 'One part is done.')
  await w.advance(how === 'a question stays open' ? 600_000 : 15_000); expect(goes(a)).toBeGreaterThan(n)
})
test('your own Stop still stops it', async () => {
  const { w, a } = await stage(), n = goes(a); a.turn.isAborted = true; a.turn.stop?.(); await w.advance(600_000); expect(goes(a)).toBe(n)
})
