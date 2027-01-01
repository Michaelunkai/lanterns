// The strip above the prompt of a terminal that is too narrow for the panel beside it: a few rows that say how every
// session stands, at any width, and a press that opens the whole panel. Takes plain data, returns a tree.
import { reading } from './beat'
import { leftOf } from './due'
import { SPIRITS, TONE } from './figures'
import { rootsOf } from './groups'
import { percentOf, inWords } from './percent'
import { whereOf } from './stepsview'
import { aheadOf, bar } from './term'
import { agree, assign, INK, moodOf, pressOf, type Acts, type Model } from './view'
import { brief, clock } from './words'

/** From this many columns on, Claude Code places the panel by itself, and no strip is drawn. */
export const ROOMY = 144

/** How many sessions get a row of their own. The prompt and the conversation keep the larger part of a low pane. */
export const rowsFor = (most: number, n: number, height = 40) => Math.min(n, Math.max(1, most - 2), height < 16 ? 1 : height < 24 ? 2 : height < 34 ? 3 : 6)

export function band(ui: any, m: Model, columns: number, most: number, acts: Acts & { full: () => void }, height?: number): any {
  const c = INK[m.look]
  const T = (text: string, p: Record<string, unknown> = {}) => ui.Text({ color: c.soft, wrap: 'truncate-end', ...p, children: [text] })
  const row = (children: any[], p: Record<string, unknown> = {}) => ui.Box({ flexDirection: 'row', columnGap: 1, ...p, children: children.filter(Boolean) })
  const fixed = (x: any) => ui.Box({ flexShrink: 0, children: [x] })
  const grow = (x: any) => ui.Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [x] })
  const key = (id: string, label: string, text: string, onPress: () => void, color = c.text) => fixed(ui.Button({ key: id, label, plain: true, onPress, children: [T(text, { color })] }))

  const roots = rootsOf(m.beats), kinds = assign(m.beats)
  const all = m.beats.filter(b => !roots.has(b.id)).map(b => {
    const { mood } = moodOf(b, m.now)
    const due = mood === 'done' || mood === 'rest' ? undefined : b.due
    const time = due && leftOf(due, reading(b, m.now))
    const live = b.steps.filter(s => s.status !== 'skip'), done = live.filter(s => s.status === 'done').length
    const ms = time && agree(time, b.steps, []).total
    return { b, mood, time, ms, pct: percentOf(b, due, time, m.now) ?? (live.length ? done / live.length : undefined), press: pressOf(b, m.now, m.orders.get(b.id)), where: whereOf(b.steps), kind: kinds.get(b.id)! }
  })
  if (all.length === 0) return undefined
  // One that needs you comes first, then those at work with this session ahead, then paused ones and those at rest.
  const rank = (x: (typeof all)[number]) => (x.mood === 'ask' ? 0 : x.mood === 'work' || x.mood === 'plain' ? 2 : x.mood === 'hold' ? 4 : 6) - (x.b.id === m.self && x.mood !== 'ask' ? 1 : 0)
  all.sort((x, y) => rank(x) - rank(y) || x.b.startedAt - y.b.startedAt)
  const n = rowsFor(most, all.length, height), list = all.slice(0, n), rest = all.length - n
  const asks = all.filter(x => x.mood === 'ask').length, works = all.filter(x => x.mood === 'work').length, holds = all.filter(x => x.mood === 'hold').length
  const timed = all.filter(x => x.ms !== undefined && (x.mood === 'work' || x.mood === 'plain'))
  const last = timed.length ? Math.max(...timed.map(x => x.ms!)) : undefined
  const isTiny = columns < 46, isBroad = columns >= 84

  // With room for it, a second row says what it does this moment and what is left.
  const isTold = (height ?? 40) >= 26 && list.length * 2 + 1 <= most
  const told = (x: (typeof all)[number]) => {
    if (!isTold || x.mood === 'rest' || x.mood === 'done') return undefined
    const does = x.mood === 'ask' ? x.b.ask ?? 'Waits for your answer' : x.mood === 'hold' ? 'Nothing runs until you resume' : x.b.doing ? `Now: ${x.b.doing.what}` : 'Now: thinking or writing'
    const ahead = aheadOf(x.b.steps)
    return ui.Box({ key: `band-now-${x.b.id}`, flexDirection: 'row', columnGap: 1, paddingLeft: 2, children: [ui.Box({ flexShrink: 1, flexGrow: 1, minWidth: 0, width: '50%', children: [T(does, { color: x.mood === 'ask' ? c.ask : c.text })] }), ahead !== '' && ui.Box({ flexShrink: 1, flexGrow: 1, minWidth: 0, width: '50%', children: [T(ahead)] })].filter(Boolean) })
  }
  const lane = (x: (typeof all)[number]) => {
    const { b, mood } = x
    const color = mood === 'ask' ? TONE.ask : mood === 'hold' ? TONE.hold : mood === 'done' ? TONE.done : m.look === 'dark' ? SPIRITS[x.kind]!.b : SPIRITS[x.kind]!.c
    const end = x.press === 'pausing' ? 'pausing' : x.press === 'resuming' ? 'resuming' : mood === 'ask' ? 'needs you' : mood === 'hold' ? 'paused' : mood === 'done' ? 'done' : x.ms !== undefined ? (x.ms <= 0 ? 'finishing' : isTiny ? brief(x.ms) : `${brief(x.ms)} left`) : mood === 'work' ? 'timing' : 'at rest'
    const w = isBroad ? 16 : 10, { on, off } = bar(x.pct ?? 0, w)
    const step = mood === 'ask' ? b.ask ?? '' : x.where.of ? `${x.where.n}/${x.where.of}${x.where.name ? ' ' + x.where.name : ''}` : b.doing?.what ?? ''
    const name = Math.max(8, Math.floor(columns * (isBroad ? 0.24 : 0.34)))
    return row([
      fixed(T(mood === 'ask' ? '◆' : mood === 'hold' ? '║' : '●', { color })),
      isBroad ? ui.Box({ width: name, flexShrink: 0, children: [T(b.title, { color: c.text, weight: 'semibold' })] }) : grow(T(b.title, { color: c.text, weight: 'semibold' })),
      !isTiny && fixed(ui.Box({ flexDirection: 'row', children: [on !== '' && T(on, { color }), off !== '' && T(off, { color: c.faint })].filter(Boolean) })),
      x.pct !== undefined && fixed(T(inWords(x.pct).padStart(4), { color: c.text })),
      isBroad && grow(T(step || ' ', { color: mood === 'ask' ? c.ask : c.soft })),
      fixed(T(end, { color: mood === 'ask' ? c.ask : mood === 'hold' ? c.hold : c.text, weight: 'bold' })),
      !isTiny && (x.press === 'pause' && !b.isNew ? key(`band-hold-${b.id}`, `Pause ${b.title}`, '║ pause', () => acts.hold([b])) : x.press === 'run' ? key(`band-hold-${b.id}`, `Resume ${b.title}`, '► resume', () => acts.run([b]), c.ok) : undefined),
    ], { key: `band-${b.id}` })
  }
  const words = [
    last !== undefined ? (last <= 0 ? 'Finishing now' : `All done ${clock(m.now + last)}`) : asks ? 'Waiting for you' : holds ? 'Paused' : 'Lanterns',
    asks ? `${asks} ${asks === 1 ? 'needs' : 'need'} you` : '', !isTiny && works ? `${works} working` : '', !isTiny && holds ? `${holds} paused` : '', rest > 0 ? `${rest} more` : '',
  ].filter(Boolean).join(' · ')
  return ui.Box({ flexDirection: 'column', children: [
    row([grow(T(words, { color: asks ? c.ask : c.text, weight: 'bold' })), key('band-full', 'Open the whole Lanterns panel', isTiny ? '[open]' : '[open panel]', acts.full, c.hold)], { key: 'band-top' }),
    ...list.flatMap(x => [lane(x), told(x)]).filter(Boolean),
  ] })
}
