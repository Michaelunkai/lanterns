// One line for every session that runs, at the very top: its name in its own color, the time it still needs, ticking, the
// sub-agents at work in red, the steps done of all, and what it does this moment. Plain data in, a tree out.
import { SPIRITS, type Look, type Mood } from './figures'
import { inWords } from './percent'
import { clockBy } from './words'

export type RunLine = {
  id: string; title: string; kind: number; mood: Mood
  /** The minutes as its card shows them, and the exact figure behind them. Unset while it is not timed yet. */
  shown?: number; exact?: number
  /** It may take longer: something it waits for has no known end. */
  isLeast?: boolean
  /** Sub-agents at work now. Unset where it uses none. */
  agents?: number
  done: number; of: number; pct: number
  doing: string
  model: string; ctx?: number; jobs: number
  /** Another session started it. */
  isChild?: boolean
  /** The one the field under the lines sends to, and the press that picks it. */
  isPicked?: boolean
  spot?: string
  press?: () => void
}
const two = (n: number) => String(n).padStart(2, '0')
/** "3 h 28 min 05 s": what is left to the second, falling with the clock. A card rounds the same figure to minutes. */
export function countdown(ms: number, isShort = false): string {
  if (ms <= 0) return 'finishing'
  const s = Math.max(1, Math.round(ms / 1000))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  if (isShort) return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`
  return h > 0 ? `${h} h ${two(m)} min ${two(s % 60)} s` : m > 0 ? `${m} min ${two(s % 60)} s` : `${s} s`
}
const SIGNS: Partial<Record<Mood, string>> = { work: '▶', plain: '◔', ask: '!', hold: '║' }

const STATES: Partial<Record<Mood, string>> = { ask: 'needs you', hold: 'paused', done: 'done', rest: 'at rest' }
type Kit = { Box: any; Button?: any; T: (text: string, p?: Record<string, unknown>) => any; c: Record<string, string>; look: Look; columns: number; now: number; red: string; gold: string; /** How much wider a letter is than a cell: the app's letters grow with the panel. */ scale?: number }
export function runLines(list: RunLine[], { Box, Button, T, c, look, columns: cells, now, red, gold, scale = 1 }: Kit): any {
  if (list.length === 0) return undefined
  // Counted in letters: where they are wider than a cell, fewer of them fit.
  const columns = Math.floor(cells / scale)
  // In a narrow panel the figures keep their places and the words give way.
  const isTiny = columns < 48, isNarrow = columns < 64, isBroad = columns >= 100, isWide = columns >= 128
  const fixed = (x: any, width?: number, isEnd = false) => Box({ flexShrink: 0, ...(width ? { width: Math.ceil(width * scale) } : {}), ...(isEnd ? { flexDirection: 'row', justifyContent: 'flex-end' } : {}), children: [x] })
  const grow = (x: any) => Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [x] })
  const row = (key: string, kids: any[], p: Record<string, unknown> = {}) => Box({ key, flexDirection: 'row', columnGap: 1, ...p, children: kids.filter(Boolean) })
  const timeOf = (r: RunLine) => (STATES[r.mood] ?? (r.shown === undefined ? 'timing it' : `${r.isLeast && r.shown > 0 ? '≥ ' : ''}${countdown(r.exact ?? r.shown, isTiny)}`))
  const endOf = (r: RunLine) => (r.shown === undefined || r.shown <= 0 || STATES[r.mood] !== undefined ? '' : clockBy(now + (r.exact ?? r.shown), now))
  const wide = (f: (r: RunLine) => string, least: number, most: number) => Math.max(least, Math.min(most, Math.max(...list.map(r => f(r).length))))
  // Only where some work now: the number in red is then all there is to see.
  const agentsOf = (r: RunLine) => (!r.agents ? '' : isNarrow ? `● ${r.agents}` : `● ${r.agents} ${r.agents === 1 ? 'agent' : 'agents'}`)
  const stepsOf = (r: RunLine) => (r.of > 0 ? `${r.done}/${r.of}` : 'no list')
  const named = wide(r => (r.isChild ? '└ ' : '') + r.title, 6, isNarrow ? 14 : isBroad ? 24 : 16), time = wide(timeOf, 4, 20), agents = wide(agentsOf, 0, 10), steps = wide(stepsOf, 3, 9), end = wide(endOf, 0, 14)
  // What the figures leave belongs to the name.
  const name = Math.max(5, Math.min(named, columns - 1 - time - agents - steps - (isTiny ? 0 : 5) - 4 - (isNarrow ? 0 : end + 1)))
  const model = wide(r => r.model, 0, 22)
  return Box({ key: 'run-lines', flexDirection: 'column', children: list.map(r => {
    const s = SPIRITS[r.kind % SPIRITS.length]!, hue = look === 'dark' ? s.b : s.c
    const facts = [r.jobs > 0 ? `${r.jobs} ${r.jobs === 1 ? 'job' : 'jobs'}` : '', r.ctx !== undefined ? `ctx ${Math.round(r.ctx)}%` : ''].filter(Boolean).join(' ')
    const tree = row(`run-${r.id}`, [
      fixed(T(SIGNS[r.mood] ?? '●', { color: r.mood === 'ask' ? c.ask : hue, weight: 'bold' })),
      fixed(T((r.isChild ? '└ ' : '') + r.title, { color: hue, weight: 'bold', wrap: 'truncate-end' }), name),
      fixed(T(timeOf(r), { color: r.mood === 'ask' ? c.ask : STATES[r.mood] ? c.soft : gold, weight: 'bold', tabular: true }), time, true),
      agents > 0 && fixed(T(agentsOf(r) || ' ', { color: red, weight: 'bold', tabular: true }), agents),
      fixed(T(stepsOf(r), { color: r.of > 0 ? c.ok : c.faint, weight: 'semibold', tabular: true }), steps, true),
      !isTiny && (r.of > 0 || isBroad) ? fixed(T(r.of > 0 ? inWords(r.pct) : '', { color: c.text, tabular: true }), 4, true) : undefined,
      !isNarrow && grow(T(r.doing || ' ', { color: r.mood === 'ask' ? c.ask : c.soft, wrap: 'truncate-end' })),
      isWide && facts !== '' && fixed(T(facts, { color: c.faint, tabular: true })),
      isBroad && model > 0 && fixed(T(r.model || ' ', { color: c.faint, wrap: 'truncate-end' }), model),
      !isNarrow && end > 0 && fixed(T(endOf(r) || ' ', { color: c.hold, tabular: true }), end, true),
    ], r.isPicked ? { backgroundColor: c.lift } : {})
    return Button && r.press ? Button({ key: `q-${r.spot ?? r.id}`, label: `${r.isPicked ? 'Picked: ' : ''}${r.title}, ${STATES[r.mood] ?? 'running'}, ${timeOf(r)}, ${stepsOf(r)} steps`, plain: true, onPress: r.press, children: [tree] }) : tree
  }) })
}
