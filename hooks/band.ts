// The strip above the prompt of a terminal that is too narrow for the panel beside it: a few rows that say how every
// session stands, at any width, and a press that opens the whole panel. Takes plain data, returns a tree.
import { atWork, crewCount, doingOf, LIVE_RED } from './agentsview'
import { reading } from './beat'
import { isOpenDemand } from './demand'
import { leftOf } from './due'
import { SPIRITS, TONE } from './figures'
import { kidsOf, rootsOf } from './groups'
import { percentOf, inWords } from './percent'
import { STALE } from './roster'
import { tally, whereOf } from './stepsview'
import { aheadOf, bar, BOXED, GOLD, orangeBox, purpleBox } from './term'
import { agree, assign, heading, INK, moodOf, pressOf, type Acts, type Model } from './view'
import { brief, clockBy } from './words'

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

  const roots = rootsOf(m.beats), kinds = assign(m.own && !m.beats.some(b => b.id === m.own!.id) ? [...m.beats, m.own] : m.beats)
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
  // What is left of the room goes to the steps of the first one at work: what was done last, what is under way, what comes.
  const room = Math.max(0, Math.min((height ?? 40) >= 40 ? 7 : (height ?? 40) >= 26 ? 3 : 0, most - 4 - list.length * (isTold ? 2 : 1)))
  const spare = room
  const main = list.find(x => x.mood === 'work' || x.mood === 'plain' || x.mood === 'ask') ?? list[0]!
  // Its sub-agents at work come before its steps, each with what it does right now.
  const crew = atWork(main.b, kidsOf(main.b, m.runs), m.now - main.b.at > STALE).slice(0, spare)
  const helpers = () => crew.map(k => row([fixed(T('●', { color: LIVE_RED[m.look] })), grow(T(`${k.name}: ${doingOf(k)}`, { color: c.text }))], { key: `band-kid-${k.id}`, paddingLeft: 2 }))
  const near = () => {
    const spare = room - crew.length
    if (spare <= 0) return []
    const live = main.b.steps.filter(s => s.status !== 'skip'), i = live.findIndex(s => s.status === 'now'), at = i >= 0 ? i : Math.max(0, live.findIndex(s => s.status === 'todo'))
    const from = Math.max(0, Math.min(at - Math.floor((spare - 1) / 2), live.length - spare))
    return live.slice(from, from + spare).map((s, k) => row([fixed(T(BOXED[s.status]!, { color: s.status === 'done' ? c.ok : s.status === 'now' ? c.text : c.faint, weight: 'bold' })), grow(T(`${from + k + 1}. ${s.text}`, { color: s.status === 'done' ? c.ok : s.status === 'now' ? c.text : c.soft, weight: s.status === 'now' ? 'bold' : 'regular' }))], { key: `band-step-${s.id}`, paddingLeft: 2 }))
  }
  const last_ = m.demands.get(main.b.id) ?? [], pasted = m.pics?.get(main.b.id)
  const attachedTo = acts.picture && { has: pasted?.has ?? [], said: pasted?.said, drop: (i: number) => acts.picture!(main.b, i), Button: ui.Button, id: `band-${main.b.id}` }
  const field = (height ?? 40) >= 22 && most >= list.length + 5 && orangeBox({ Box: ui.Box, T, isTerm: true, isShort: isTiny }, m.look, 'band-add', ui.Input({ key: `band-add-${main.b.id}-${m.lastTyped?.get(main.b.id) ?? (last_.length ? last_[last_.length - 1]!.id : 0)}`, label: '', placeholder: `Type a demand or step for ${main.b.title.slice(0, 40)}`, submitLabel: 'Add', onSubmit: (text: string) => { if (text.trim() || m.pics?.get(main.b.id)?.has.length) acts.add(main.b, text) } }), pasted?.isFirst ? { has: [], drop: () => {}, Button: ui.Button, id: `band-${main.b.id}` } : attachedTo)
  const firstField = field && most >= list.length + 6 && purpleBox({ Box: ui.Box, T, isTerm: true, isShort: isTiny }, m.look, 'band-first', ui.Input({ key: `band-first-${main.b.id}-${m.lastTyped?.get(main.b.id) ?? (last_.length ? last_[last_.length - 1]!.id : 0)}`, label: '', placeholder: 'First in line: do next', submitLabel: 'First', onSubmit: (text: string) => { if (text.trim() || m.pics?.get(main.b.id)?.has.length) acts.add(main.b, text, true) } }), pasted?.isFirst ? attachedTo : undefined)
  const told = (x: (typeof all)[number]) => {
    if (!isTold || x.mood === 'rest' || x.mood === 'done') return undefined
    const does = x.mood === 'ask' ? x.b.ask ?? 'Waits for your answer' : x.mood === 'hold' ? 'Nothing runs until you resume' : x.b.doing ? x.b.doing.what : 'Thinking or writing'
    const ahead = isBroad ? aheadOf(x.b.steps) : ''
    const at = x.b.steps.find(s => s.status === 'now'), ms = at ? x.time?.steps[at.id] : undefined
    const stepEnd = x.mood === 'ask' || x.mood === 'hold' || ms === undefined ? '' : `${brief(ms)} to next`
    return ui.Box({ key: `band-now-${x.b.id}`, flexDirection: 'row', columnGap: 1, paddingLeft: 2, children: [ui.Box({ flexShrink: 1, flexGrow: 1, minWidth: 0, width: '50%', children: [T(`► ${does}`, { color: GOLD[m.look], weight: 'bold' })] }), stepEnd !== '' && fixed(T(stepEnd, { color: GOLD[m.look], weight: 'bold' })), ahead !== '' && ui.Box({ flexShrink: 1, flexGrow: 1, minWidth: 0, width: '50%', children: [T(ahead)] })].filter(Boolean) })
  }
  const lane = (x: (typeof all)[number]) => {
    const { b, mood } = x, live = crewCount(m.crew, b, m.now, STALE)
    const color = mood === 'ask' ? TONE.ask : mood === 'hold' ? TONE.hold : mood === 'done' ? TONE.done : m.look === 'dark' ? SPIRITS[x.kind]!.b : SPIRITS[x.kind]!.c
    const end = x.press === 'pausing' ? 'pausing' : x.press === 'resuming' ? 'resuming' : mood === 'ask' ? 'needs you' : mood === 'hold' ? 'paused' : mood === 'done' ? 'done' : x.ms !== undefined ? (x.ms <= 0 ? 'finishing' : isTiny ? brief(x.ms) : `${brief(x.ms)} left`) : mood === 'work' ? 'timing' : 'at rest'
    const w = isBroad ? 16 : 10, { on, off } = bar(x.pct ?? 0, w)
    const step = mood === 'ask' ? b.ask ?? '' : x.where.of ? x.where.name || x.where.word : b.doing?.what ?? ''
    const name = Math.max(8, Math.floor(columns * (isBroad ? 0.24 : 0.34)))
    return row([
      fixed(T(mood === 'ask' ? '◆' : mood === 'hold' ? '║' : '●', { color })),
      isBroad ? ui.Box({ width: name, flexShrink: 0, children: [T(b.title, { color: c.text, weight: 'semibold' })] }) : grow(T(b.title, { color: c.text, weight: 'semibold' })),
      !isTiny && fixed(ui.Box({ flexDirection: 'row', children: [on !== '' && T(on, { color }), off !== '' && T(off, { color: c.faint })].filter(Boolean) })),
      x.pct !== undefined && fixed(T(inWords(x.pct).padStart(4), { color: c.text })),
      live !== undefined && fixed(T(isTiny ? `●${live}` : `● ${live} ${live === 1 ? 'agent' : 'agents'}`, { color: LIVE_RED[m.look], weight: 'bold' })),
      isBroad && grow(T(step || ' ', { color: mood === 'ask' ? c.ask : c.soft })),
      x.where.of > 0 && fixed(T(tally(x.where.done, x.where.of, !isBroad), { color: GOLD[m.look], weight: 'bold' })),
      fixed(T(end, { color: mood === 'ask' ? c.ask : mood === 'hold' ? c.hold : c.text, weight: 'bold' })),
      !isTiny && (x.press === 'pause' && !b.isNew ? key(`band-hold-${b.id}`, `Pause ${b.title}`, '║ pause', () => acts.hold([b])) : x.press === 'run' ? key(`band-hold-${b.id}`, `Resume ${b.title}`, '► resume', () => acts.run([b]), c.ok) : undefined),
    ], { key: `band-${b.id}` })
  }
  const words = [
    // Whose strip this is, where its own row is not among those below.
    m.own && !list.some(x => x.b.id === m.own!.id) ? m.own.title.slice(0, isTiny ? 12 : 28) : '',
    last !== undefined ? (last <= 0 ? 'Finishing now' : `All done ${clockBy(m.now + last, m.now)}`) : asks ? 'Waiting for you' : holds ? 'Paused' : 'Lanterns',
    asks ? `${asks} ${asks === 1 ? 'needs' : 'need'} you` : '', !isTiny && works ? `${works} working` : '', !isTiny && holds ? `${holds} paused` : '', rest > 0 ? `${rest} more` : '',
  ].filter(Boolean).join(' · ')
  return ui.Box({ flexDirection: 'column', children: [
    row([grow(T(words, { color: asks ? c.ask : c.text, weight: 'bold' })), key('band-full', 'Open the whole Lanterns panel', isTiny ? '[open]' : '[open panel]', acts.full, c.hold)], { key: 'band-top' }),
    ...list.flatMap(x => [lane(x), told(x), ...(x === main && spare > 0 ? [...helpers(), ...near()] : [])]).filter(Boolean),
    // What you have just added, until it stands in the session's own list.
    ...(field ? [...last_.filter(d => isOpenDemand(d) && d.state !== 'listed' && !main.b.due?.took?.includes(d.id) && m.now - d.at < 60_000).slice(-1).map(d => row([fixed(T('[+]', { color: c.ask, weight: 'bold' })), grow(T(d.text.replace(/\s+/g, ' '), { color: c.text })), fixed(T(d.state === 'taken' ? 'it has it' : 'on its way', { color: c.soft }))], { key: 'band-new', paddingLeft: 2 })), firstField, field].filter(Boolean) : []),
  ] })
}

/** From this many rows down the top of the panel, with its totals and its two buttons, is out of sight. */
export const AWAY = 6
/**
 * While the panel is scrolled down, its totals, Pause all and Resume all stand in one line above the prompt: that place never
 * scrolls. It says and does what the top itself would, and goes when you are back there.
 */
export function topLine(ui: any, look: 'dark' | 'light', columns: number, acts: Pick<Acts, 'hold' | 'run'> & { top: () => void }, isTerm: boolean): any {
  const h = heading.now
  if (!h) return undefined
  const c = INK[look], back = isTerm ? { backgroundColor: c.lift } : {}
  const T = (text: string, p: Record<string, unknown> = {}) => ui.Text({ color: c.soft, wrap: 'truncate-end', ...p, children: [text] })
  const key = (id: string, label: string, text: string, onPress: () => void, color: string) => ui.Box({ flexShrink: 0, children: [ui.Button({ key: id, label, plain: true, onPress, children: [ui.Box({ ...back, ...(isTerm ? { paddingX: 1 } : { paddingX: 'sm', backgroundColor: c.lift, borderStyle: 'round', borderColor: c.line }), children: [T(text, { color, weight: 'bold' })] })] })] })
  const isSlim = columns < 90
  return ui.Box({ key: 'top-line', flexDirection: 'row', alignItems: isTerm ? undefined : 'center', columnGap: isTerm ? 1 : 'sm', children: [
    ui.Box({ flexShrink: 1, flexGrow: 1, minWidth: 0, children: [T(isSlim ? h.text : `${h.text}  ${h.sub}`, { color: h.asks ? c.ask : c.text, weight: 'bold' })] }),
    h.hold.length > 0 && key('top-hold', 'Pause all sessions', h.nHold > 1 ? `║ Pause all ${h.nHold}` : '║ Pause all', () => acts.hold(h.hold), c.text),
    h.run.length > 0 && key('top-run', 'Resume all sessions', h.nRun > 1 ? `► Resume all ${h.nRun}` : '► Resume all', () => acts.run(h.run), c.ok),
    key('top-up', 'Back to the top of the panel', '↑ Top', acts.top, c.hold),
  ].filter(Boolean) })
}
