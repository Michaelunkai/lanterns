// The figure of the sub-agents that run right now: in red, exact, on every session, with what each one does.
import { expect, test } from 'bun:test'
import { LIVE_RED } from '../hooks/agentsview'
import { band } from '../hooks/band'
import type { Kid } from '../hooks/kids'
import { easel } from '../hooks/relay'
import { terminalUi } from '../hooks/term'
import { draw } from '../hooks/view'
import { World } from './world'
import { model, NOW } from './drawn'

const acts = new Proxy({}, { get: () => () => undefined }) as any
const all = (n: any, out: any[] = []): any[] => { if (n && typeof n === 'object') { out.push(n); for (const x of n.c ?? []) all(x, out) } return out }
const says = (n: any): string => (typeof n === 'string' ? n : n?.t === 'Svg' ? n.p.alt ?? '' : (n?.c ?? []).map(says).join(' '))
const at = (tree: any, key: string) => all(tree).find(x => x.p?.key === key)
const red = (tree: any, look: 'dark' | 'light') => all(tree).filter(x => JSON.stringify(x.p ?? {}).includes(LIVE_RED[look]))
const kid = (i: number, state: Kid['state'] = 'work'): Kid => ({ id: `k${i}`, kind: 'agent', name: `Task number ${i}`, state, doing: `Reading file ${i}`, model: 'claude-sonnet-5-6', effort: 'medium', since: NOW - 65_000 })
const order = { n: 5, at: NOW - 9000 } as any
function desk(n: number, kids: (i: number) => Kid[] | undefined, over: any = {}) {
  const m = model(n, { crew: { all: order, own: new Map() }, ...over })
  m.beats.forEach((b: any, i: number) => { b.at = NOW; b.helpers = 0; b.agents = { n: 5 }; b.jobs = undefined; b.kids = kids(i) })
  return m
}

for (const look of ['dark', 'light'] as const) for (const n of [1, 3, 5]) for (const cols of [50, 85, 140]) test(`terminal, ${look}, ${n} sessions, ${cols} columns: the figure is red and exact on each, 0 too, and each row says what it does`, () => {
  const m = desk(n, i => (i === 1 ? undefined : [...Array.from({ length: i + 2 }, (_, k) => kid(10 * i + k)), kid(10 * i + 9, 'done')]), { look })
  const tree = draw(terminalUi(easel().ui), m, cols, 'dock', acts)
  let sum = 0
  m.beats.forEach((b: any, i: number) => {
    const live = i === 1 ? 0 : i + 2; sum += live
    const count = at(tree, `crew-live-${b.id}`)
    expect(says(count)).toBe(`● ${live} running now`)
    expect(red(count, look).length).toBeGreaterThan(0)
    for (let k = 0; k < live; k++) {
      const rows = all(tree).filter(x => x.p?.key === `kid-k${10 * i + k}`)
      expect(rows.length).toBe(1)
      for (const w of [`Task number ${10 * i + k}`, `Reading file ${10 * i + k}`, 'Sonnet 5.6 · medium', '1m 05s']) expect(says(rows[0])).toContain(w)
    }
    // They stand above the steps.
    if (live > 0) { const text = JSON.stringify(tree), step = text.indexOf(`"now-${b.id}"`); if (step > 0) expect(text.indexOf(`"kid-k${10 * i}"`)).toBeLessThan(step) }
  })
  expect(says(at(tree, 'crew-live-*') ?? all(tree).find(x => /^crew-live-/.test(String(x.p?.key)) && !m.beats.some((b: any) => x.p.key.endsWith(b.id))))).toBe(`● ${sum} running now`)
})
test('not in use: no figure. A session that has gone runs none', () => {
  const off = draw(terminalUi(easel().ui), desk(3, () => undefined, { crew: { own: new Map() } }), 85, 'dock', acts)
  expect(all(off).filter(x => /^crew-live-/.test(String(x.p?.key)))).toEqual([])
  const m = desk(1, () => [kid(1)]); m.beats[0].at = NOW - 3_600_000
  const said = says(at(draw(terminalUi(easel().ui), m, 85, 'dock', acts), `crew-live-${m.beats[0].id}`))
  expect(said === '' || said === '● 0 running now').toBe(true)
})
test('desktop: on cards and on single lines', () => {
  for (const n of [1, 3, 5]) for (const cols of [60, 120, 200]) {
    const m = desk(n, () => [kid(1), kid(2)]), tree = draw(easel().ui, m, cols, 'dock', acts)
    for (const b of m.beats) { const x = at(tree, `crew-live-${b.id}`); expect(says(x)).toContain('2 running now'); expect(JSON.stringify(x)).toContain(LIVE_RED.dark) }
  }
})
test('the narrow strip: the figure on each session, and what those of the first one do', () => {
  for (const cols of [40, 60, 90, 120]) {
    const m = desk(3, i => (i === 2 ? undefined : [kid(10 * i), kid(10 * i + 1)])), tree = band(easel().ui, m, cols, 20, acts, 50)
    for (const [i, b] of m.beats.entries()) { const r = at(tree, `band-${b.id}`); expect(says(r)).toContain(cols < 46 ? `●${i === 2 ? 0 : 2}` : `● ${i === 2 ? 0 : 2} agents`); expect(red(r, 'dark').length).toBe(1) }
    expect(all(tree).filter(x => /^band-kid-/.test(String(x.p?.key))).map(says).join()).toMatch(/Task number \d+: Reading file \d+/)
  }
})
test('live, in another session’s panel: it goes up and down with them, also past 30', async () => {
  const w = new World() as any, panel = await w.boot('crp'), a = await w.boot('crw1')
  void a.say('Do it'); await w.advance(3000)
  await panel.press('crew-five-crw1'); await w.advance(3000)
  const count = async () => /(\d+) running now/.exec(JSON.stringify(await panel.tree(85)).split('crew-live-crw1')[1] ?? '')?.[1]
  expect(await count()).toBe('0')
  const start = (id: string) => { a.agents.set(id, { id, description: 'Step ' + id, type: 'general-purpose', status: 'running', model: 'claude-opus-5-6', startTime: w.now, kill: () => {} }); void a.fire('turn.start', { agentId: id, turnId: 'h' + id, text: '' }, async (e: any) => ({ turnId: e.turnId })) }
  for (let i = 0; i < 3; i++) start('g' + i)
  await w.advance(3000); expect(await count()).toBe('3')
  a.agents.get('g1').status = 'completed'
  await w.advance(4000); expect(await count()).toBe('2')
  for (let i = 10; i < 45; i++) start('g' + i)
  await w.advance(4000); expect(await count()).toBe('37')
  for (const x of a.agents.values()) x.status = 'completed'
  await w.advance(4000); expect(await count()).toBe('0')
}, 60_000)
