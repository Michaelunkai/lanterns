// The lines at the top: one for each session that runs, with its own figures, and the time of them all together.
import { expect, test } from 'bun:test'
import { LIVE_RED } from '../hooks/agentsview'
import { leftOf } from '../hooks/due'
import { reading } from '../hooks/beat'
import { SPIRITS } from '../hooks/figures'
import { countdown } from '../hooks/lines'
import { easel } from '../hooks/relay'
import { GOLD, terminalUi } from '../hooks/term'
import { agree, draw, moodOf } from '../hooks/view'
import { clock, clockBy } from '../hooks/words'
import { model, NOW } from './drawn'

const acts = new Proxy({}, { get: () => () => undefined }) as any
const all = (n: any, out: any[] = []): any[] => { if (n && typeof n === 'object') { out.push(n); for (const x of n.c ?? []) all(x, out) } return out }
const says = (n: any): string => (typeof n === 'string' ? n : n?.t === 'Svg' ? n.p.alt ?? '' : (n?.c ?? []).map(says).join(' '))
const at = (tree: any, key: string) => all(tree).find(x => x.p?.key === key)
/** The fixed cells, their gaps and the page's own edges. */
const room = (row: any) => row.c.reduce((n: number, x: any) => n + (x.p.flexGrow ? 0 : x.p.width ?? says(x).length), 0) + row.c.length - 1
const kid = (i: number) => ({ id: `k${i}`, kind: 'agent', name: `Task ${i}`, state: 'work' })
function desk(n: number, over: any = {}) {
  const m = model(5, { crew: { all: { n: 3, at: NOW - 9000 }, own: new Map() }, ...over }), base = m.beats.map((b: any) => (b.hold || b.state === 'hold' ? { ...b, state: 'work', hold: undefined } : b))
  m.beats = Array.from({ length: n }, (_, i) => ({ ...structuredClone(base[i % base.length]), id: `s${i}`, title: `Session ${i}`, lid: undefined, at: NOW, helpers: 0, agents: { n: 3 }, kids: Array.from({ length: i % 4 }, (_, k) => kid(10 * i + k)), jobs: undefined, startedAt: NOW - 1000 * (100 - i) }))
  return m
}
const runs = (m: any) => m.beats.filter((b: any) => ['work', 'plain', 'ask'].includes(moodOf(b, NOW).mood) || b.kids.length > 0)

test('the seconds fall with the clock, and the minutes are those of the card', () => {
  const M = 60_000
  for (let ms = 90_000; ms < 4 * 3_600_000; ms += 7_777) {
    const shown = Math.round(ms / M) * M, text = countdown(shown, ms), h = Math.floor(shown / 3_600_000), min = Math.round((shown % 3_600_000) / M)
    expect(text).toMatch(h > 0 ? new RegExp(`^${h} h ${String(min).padStart(2, '0')} min \\d\\d s$`) : new RegExp(`^${min} min \\d\\d s$`))
  }
  expect(countdown(40_000, 31_000)).toBe('31 s'); expect(countdown(0)).toBe('finishing')
  expect(countdown(5 * M, 5 * M)).not.toBe(countdown(5 * M, 5 * M - 1000))
})
test('a finish on another day says which', () => {
  const noon = new Date(2027, 0, 1, 12).getTime()
  expect(clockBy(noon + 3_600_000, noon)).toBe('13:00'); expect(clockBy(noon + 27 * 3_600_000, noon)).toBe('Sat 15:00'); expect(clockBy(noon + 11 * 86_400_000, noon)).toBe('Jan 12 12:00')
})
for (const isTerm of [true, false]) for (const look of ['dark', 'light'] as const) for (const n of [1, 2, 3, 5, 8]) test(`${isTerm ? 'terminal' : 'desktop'}, ${look}, ${n} sessions: one line each, in one row, with every figure in its color`, () => {
  for (const cols of [40, 62, 84, 110, 150, 220]) {
    const m = desk(n, { look }), tree = draw(isTerm ? terminalUi(easel().ui) : easel().ui, m, cols, 'dock', acts), box = at(tree, 'run-lines'), list = runs(m)
    expect(box.c.length).toBe(list.length)
    const hues = new Set<string>()
    for (const b of list) {
      const row = at(tree, `run-${b.id}`), text = says(row), live = b.steps.filter((s: any) => s.status !== 'skip')
      expect(text).toContain(b.title)
      expect(text).toContain(cols < 64 ? `● ${b.kids.length}` : `● ${b.kids.length} agent${b.kids.length === 1 ? '' : 's'}`)
      expect(text).toContain(live.length === 0 ? "no list" : `${live.filter((s: any) => s.status === 'done').length}/${live.length}`)
      const colors = JSON.stringify(row)
      for (const x of [LIVE_RED[look], ...(moodOf(b, NOW).mood === 'ask' ? [] : [GOLD[look]])]) expect(colors).toContain(x)
      const hue = SPIRITS.map(s => (look === 'dark' ? s.b : s.c)).find(x => row.c[1].c[0].p.color === x); expect(hue).toBeDefined(); hues.add(hue!)
      if (isTerm) expect(room(row)).toBeLessThanOrEqual(cols - 2)
    }
    expect(hues.size).toBe(Math.min(list.length, SPIRITS.length))
  }
})
test('all done is when the last of all running sessions is done, also one another session started', () => {
  for (const n of [2, 3, 5]) {
    const m = desk(n), ms = m.beats.filter((b: any) => b.due && ['work', 'plain'].includes(moodOf(b, NOW).mood)).map((b: any) => { const t = leftOf(b.due, reading(b, NOW)); return t.total <= 0 ? 0 : agree(t, b.steps, []).total })
    const head = () => says(at(draw(terminalUi(easel().ui), m, 120, 'dock', acts), 'sec-top')).replace(/\s+/g, ' ')
    expect(head()).toMatch(new RegExp(`All done (around|after) (\\w+ )?${clock(NOW + Math.max(...ms))}`))
    // The longest one stands under another session: it counts all the same.
    const i = m.beats.findIndex((b: any) => b.due && ['work', 'plain'].includes(moodOf(b, NOW).mood) && agree(leftOf(b.due, reading(b, NOW)), b.steps, []).total === Math.max(...ms)), up = m.beats.find((_: any, k: number) => k !== i)
    m.beats[i].parent = 'local_up'; up.lid = 'local_up'
    expect(head()).toContain(clock(NOW + Math.max(...ms)))
    // One at work without a time yet: it may be later.
    m.beats.push({ ...structuredClone(m.beats[0]), id: 'new', title: 'New', state: 'work', due: undefined, hold: undefined, ask: undefined, parent: undefined, lid: undefined, steps: [], kids: [] })
    expect(head()).toContain('All done after'); expect(head()).toContain('timing it')
  }
})
test('nothing runs: no lines', () => { const m = model(0); expect(at(draw(terminalUi(easel().ui), m, 90, 'dock', acts), 'run-lines')).toBeUndefined() })
