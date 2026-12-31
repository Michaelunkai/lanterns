// A click on a session shows every step it has: done, under way and to do, with their counts, however many there are.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
const words = (x: any): string => (typeof x === 'string' ? x : (x?.children ?? []).map(words).join('\n'))
const card = async (p: any, id: string, cols = 60) => { const f = (x: any): any => (x?.props?.key === 'box-' + id ? x : (x?.children ?? []).map?.(f).find(Boolean)); return words(f(await p.tree(cols))) }
const todos = (n: number, done: number) => Array.from({ length: n }, (_, i) => ({ content: `Step number ${i + 1} of the plan, with its own words`, status: i < done ? 'completed' : i === done ? 'in_progress' : 'pending' }))

for (const [n, done] of [[3, 1], [40, 12], [250, 100]] as const) {
  test(`${n} steps, ${done} done: the opened card names every one, with the counts`, async () => {
    const w = new World() as any
    const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Do it'); await w.advance(2000)
    await a.tool('TodoWrite', { todos: todos(n, done) }); await w.advance(4000)
    const shut = await card(panel, 'a')
    if (n > 10) expect(shut).not.toContain(`Step number ${done + 6} of the plan`)
    await panel.press('card-a'); await w.advance(1500)
    let open = await card(panel, 'a')
    expect(open).toContain(`Step ${done + 1} of ${n} · ${done} done · 1 under way · ${n - done - 1} to do`)
    // The step under way and every step still to do are there at once.
    for (let i = done + 1; i <= n; i++) expect(open).toContain(`Step number ${i} of the plan`)
    if (n > 30) {
      // The done ones are folded into one line, the last two stay; one press shows them all.
      expect(open).toContain(`${done - 2} steps done before these`); expect(open).not.toContain('Step number 1 of the plan')
      await panel.press('fold-a'); await w.advance(1500); open = await card(panel, 'a')
    }
    for (let i = 1; i <= n; i++) expect(open).toContain(`Step number ${i} of the plan`)
    expect((open.match(/✓/g) ?? []).length).toBeGreaterThanOrEqual(done); expect(open).toContain('●')
    // The card's own press closes it from either state.
    await panel.press('card-a'); await w.advance(1500); expect(await card(panel, 'a')).not.toContain('to do')
  })
}

test('on a wide panel the steps of an opened card stand beside what the session wrote', async () => {
  const w = new World() as any
  const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Do it'); await w.advance(2000)
  await a.tool('TodoWrite', { todos: todos(8, 2) }); await w.advance(9000)
  await panel.press('card-a'); await w.advance(1500)
  const find = (x: any, k: string): any => (x?.props?.key === k ? x : (x?.children ?? []).map?.((y: any) => find(y, k)).find(Boolean))
  const wide = find(await panel.tree(260), 'two-a'), narrow = find(await panel.tree(60), 'two-a')
  if ((w.val('s:a').says ?? []).length > 0) { expect(wide).toBeTruthy(); expect(wide.props.flexDirection).toBe('row') }
  expect(narrow).toBeFalsy()
})
