// Every session stands at the top by its name, in a colour of its own, and a press leads to its card.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { assign } from '../hooks/view'
import { SPIRITS } from '../hooks/figures'
import { World } from './world'
setDefaultTimeout(60_000)
const all = (x: any): any[] => [x, ...(Array.isArray(x?.children) ? x.children.flatMap(all) : [])]
const words = (x: any): string => (typeof x === 'string' ? x : [x?.props?.alt ?? '', ...(Array.isArray(x?.children) ? x.children.map(words) : [])].join(''))
const colours = (x: any) => all(x).map(y => y?.props?.color ?? /fill="(#\w{6})"/.exec(String(y?.props?.source ?? ''))?.[1]).filter(Boolean)
for (const n of [1, 5, 16]) test(`${n} sessions: a name each, no colour twice, the same colour on its line, and never "Light" up there`, async () => {
  const w = new World() as any, panel = await w.boot('panel'); const ids = Array.from({ length: n }, (_, i) => 's' + i)
  for (const id of ids) { const p = await w.boot(id); void p.say('Do it', 1e9, undefined, true); await w.advance(300); await p.tool('TodoWrite', { todos: [{ content: 'One', status: 'in_progress' }] }) }
  await w.advance(4000)
  for (const [kind, t] of [['app', await panel.tree(200)], ['terminal', await panel.term(160)], ['narrow', await panel.term(60)]] as const) {
    const names = all(t).filter(x => x?.type === 'Button' && String(x.props?.key).startsWith('nm-'))
    expect([kind, ids.filter(id => !names.some(x => x.props.key === 'nm-' + id))]).toEqual([kind, []])
    const mine = names.filter(x => ids.includes(x.props.key.slice(3)))
    expect(new Set(mine.map(x => colours(x)[0])).size).toBe(n)
    for (const id of ids) expect(words(names.find(x => x.props.key === 'nm-' + id))).toContain(w.val('s:' + id).title.slice(0, 20))
    expect(all(all(t).find(x => x?.props?.key === 'sec-top')).some(x => x?.type === 'Button' && x.props.key === 'look')).toBe(false)
  }
  await panel.press('nm-' + ids[n - 1]); await w.advance(1500)
  expect(all(await panel.tree(200)).some(x => x?.props?.key === 'box-' + ids[n - 1])).toBe(true)
})
test('a new name stands there at once', async () => {
  const w = new World() as any, panel = await w.boot('panel'), a = await w.boot('a'); void a.say('Do it', 1e9, undefined, true); await w.advance(3000)
  w.store.set('s:a', { ...w.store.get('s:a'), v: { ...w.val('s:a'), title: 'Blue Gate' } }); a.set = { title: 'Blue Gate' }; await w.advance(3000)
  expect(words(all(await panel.term(160)).find(x => x?.props?.key === 'nm-a'))).toContain('Blue Gate')
})
test('sixteen sessions get sixteen colours, and the first eight keep the eight that differ most', () => {
  const beats = Array.from({ length: 16 }, (_, i) => ({ id: `id-${i * 7}`, startedAt: i })) as any[], k = assign(beats)
  expect(new Set(k.values()).size).toBe(16); expect([...k.values()].slice(0, 8).every(x => x < 8)).toBe(true); expect(new Set(SPIRITS.map(s => s.b)).size).toBe(16)
})
