// "Go on" of a session that stopped after goes that finished nothing: right under the reason, folded or opened, in both views.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
const all = (x: any): any[] => [x, ...(Array.isArray(x?.children) ? x.children.flatMap(all) : [])]
for (const n of [1, 5]) test(`${n} other ${n === 1 ? 'session' : 'sessions'}: the button stands above the steps and sets it going`, async () => {
  const w = new World() as any, panel = await w.boot('panel')
  for (const id of ['b', 'c', 'd', 'e', 'f'].slice(0, n)) { const p = await w.boot(id); void p.say('Do it', 1e9, undefined, true); await w.advance(300); await p.tool('TodoWrite', { todos: [{ content: 'x', status: 'in_progress' }, { content: 'y', status: 'pending' }] }) }
  const a = await w.boot('a'); void a.say('Do all', 1, undefined, true); await w.advance(200)
  await a.tool('TodoWrite', { todos: Array.from({ length: 300 }, (_, i) => ({ content: `Part ${i}`, status: i ? 'pending' : 'in_progress' })) })
  for (let i = 0; i < 400 && !w.val('s:a').go?.no; i++) { if (a.turn) { a.saying = 'I stop here.'; a.isEnding = true } await w.advance(1000) }
  expect(w.val('s:a').go.no.why).toContain('without finishing'); for (let i = 0; i < 3; i++) { await panel.tree(120); await w.advance(500) }
  for (const isTerm of [false, true]) {
    const keys = all(isTerm ? await panel.term(150) : await panel.tree(120)).map(x => String(x?.props?.key ?? x?.key ?? '')), at = keys.indexOf('more-a'), step = keys.findIndex(k => /^(?:now|s)-a/.test(k))
    expect([isTerm, at >= 0]).toEqual([isTerm, true]); if (step >= 0) expect(at).toBeLessThan(step)
  }
  const sent = a.prompts.length; await panel.click('more-a'); await w.advance(3000); expect(a.prompts.length).toBeGreaterThan(sent); expect(w.val('s:a').go.no).toBeUndefined()
})
