// Every button of the panel, in the app and in a terminal, pressed once in a fresh copy of the same moment: a press that
// leaves everything as it would have been without it is a dead button.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(600_000)
const all = (x: any): any[] => [x, ...(Array.isArray(x?.children) ? x.children.flatMap(all) : [])]
const words = (x: any): string => (typeof x === 'string' || typeof x === 'number' ? String(x) : (Array.isArray(x?.children) ? x.children : []).map(words).join(' '))
const list = (n: number, done: number) => ({ todos: Array.from({ length: n }, (_, i) => ({ content: `Part ${i + 1} (~2 min)`, status: i < done ? 'completed' : i === done ? 'in_progress' : 'pending' })) })
/** One that works, one paused, one that asks, one over, one with a job and a sub-agent; the first and the second card open. */
async function moment(isTerm: boolean, opened: string) {
  // The same chance in every copy, or two untouched ones would differ.
  let seed = 7; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const w = new World() as any, panel = await w.boot('panel', isTerm ? { lid: 'term' } : {})
  for (const id of ['a', 'b', 'c', 'd', 'e']) { const p = await w.boot(id); void p.say('Do it ' + id, 1e9, undefined, true); await w.advance(400); await p.tool('TodoWrite', list(6, 2)) }
  const P = (id: string) => w.procs.get(id)
  await P('a').shell('j1', 'npm run build'); P('a').helper('h1')
  P('c').ask('Which colour?'); P('d').tool('TodoWrite', list(6, 6)); await w.advance(500); await P('d').finish('All of it is done.')
  await w.advance(2500); await panel.press('pause-b').catch(() => 0); await w.advance(3000)
  if (opened) { await panel.press('card-' + opened).catch(() => 0); await w.advance(1500); await panel.press('more-' + opened).catch(() => 0); await w.advance(1000) }
  return { w, panel }
}
const draw = async (panel: any, isTerm: boolean) => (isTerm ? panel.term(150) : panel.tree(70))
const look = async (w: any, panel: any, isTerm: boolean) => JSON.stringify([words(await draw(panel, isTerm)), [...w.store].map(([k, x]: any) => [k, x.v]), [...w.beats].map(([k, x]: any) => [k, x.v]), w.copied, w.scrolls, [...w.procs.values()].map((p: any) => [p.prompts, p.submits, p.panes, p.ranCommands, p.toasts, p.box, p.set, p.bg.size, p.agents.size])]).replace(/\b(t|x|u|n|ask|m)\d+\b/g, '$1')
const buttons = async (panel: any, isTerm: boolean) => all(await draw(panel, isTerm)).filter(x => typeof x?.props?.onPress === 'function').map(x => ({ key: String(x.props.key), label: String(x.props.label ?? ''), isIdle: /nothing to do right now|already/i.test(String(x.props.label ?? '')) }))
for (const isTerm of [false, true]) for (const opened of ['', 'a', 'b', 'c', 'd']) test(`${isTerm ? 'terminal' : 'app'}, ${opened ? 'card ' + opened : 'no card'} open: every button does something`, async () => {
  const { w, panel } = await moment(isTerm, opened); const keys = await buttons(panel, isTerm)
  await w.advance(1500); const still = await look(w, panel, isTerm); { const m = await moment(isTerm, opened); await buttons(m.panel, isTerm); await m.w.advance(1500); const again = await look(m.w, m.panel, isTerm); if (again !== still) { let i = 0; while (again[i] === still[i]) i++; console.log('UNEQUAL', still.slice(i - 80, i + 80), '<>', again.slice(i - 80, i + 80)) } expect(again === still).toBe(true) }
  if (process.env.ONE) return
  const dead: string[] = [], broken: string[] = []
  for (const k of keys) {
    if (process.env.TELL) console.log(k.key, Math.round(performance.now()))
    const m = await moment(isTerm, opened)
    try { const b = all(await draw(m.panel, isTerm)).find(x => x?.props?.key === k.key); if (!b) throw new Error('not drawn'); void Promise.resolve(b.props.onPress()).catch((e: unknown) => broken.push(`${k.key}: ${String(e).slice(0, 90)}`)) } catch (e) { broken.push(`${k.key}: ${String(e).slice(0, 90)}`); continue }
    await m.w.advance(1500)
    // Idle itself, its session goes with the others, and its panel with it: nobody is left to draw.
    if (!m.panel.alive) continue
    if (await look(m.w, m.panel, isTerm) === still && !k.isIdle) dead.push(`${k.key} (${k.label})`)
  }
  console.log(isTerm ? 'terminal' : 'app', opened || '-', 'buttons', keys.length, 'idle', keys.filter(k => k.isIdle).length); if (dead.length) console.log(' DEAD', dead); if (broken.length) console.log(' BROKEN', broken)
  if (process.env.LIST) console.log(keys.map(k => `${k.key} | ${k.label}`).join('\n'))
  expect([dead, broken]).toEqual([[], []])
})
