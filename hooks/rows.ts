// Many sessions: one low line for each, so that all of them can be watched and worked at once. It has the
// lantern, the name, a mark for every step, the time, the step under way, its latest words and its buttons.
// Every line is as tall as any other, whatever happens in it, so nothing slips away under the pointer.
// A press on a line opens the whole card in its place.
import { SPIRITS, TONE, type Look, type Mood } from './figures'
import { breadth, letters } from './letters'
import { inWords } from './percent'
import { runner } from './race'
import { strip, tally, type Mark } from './stepsview'
import { barOf, sprite } from './term'
import { LIVE_RED } from './agentsview'

/** From this many sessions on, lines take the place of the chart and the cards. */
export const MANY = 4
/** From this many columns on, the letters are drawn and the texts stand side by side. */
const BROAD = 160
/** From this many on, the buttons stand beside the texts. */
const HALF = 92

export type Brief = {
  id: string; title: string; kind: number; mood: Mood; pct: number
  /** The time left or the state, and what is said under it. */
  big: string; small: string; tone: string
  /** "Step 7 of 113: Build the parser", always. */
  step: string
  marks: Mark[]
  /** What it asks, waits for or says: its own latest words where nothing else matters more. */
  latest: string; latestTone?: string
  /** What is still to come, for a terminal. */
  ahead?: string
  /** Sub-agents at work right now, in words. In the line and not under it, so a line never changes its height. */
  live?: string
  press: () => void
}
type Kit = { ui: any; T: any; L: any; c: Record<string, string>; look: Look; columns: number; letter: number; canSvg: boolean; /** The room the names of all lines share, as a part of the middle. */ share?: number }

const middleOf = (columns: number, letter: number) => {
  const whole = columns * 8 - 24 - 34, side = Math.round(letter * 18.5), end = Math.round(letter * (columns < 200 ? 11.4 : 16.4)), size = Math.round(letter * 2.4)
  return { side, end, size, middle: whole - side - end - size - 48 }
}
/** The longest name gets its room, as long as the marks beside it keep theirs. */
export function shareOf(titles: string[], columns: number, letter: number): number {
  const { middle } = middleOf(columns, letter)
  return Math.max(0.3, Math.min(0.56, (Math.max(0, ...titles.map(t => breadth(t, letter * 1.15))) + 8) / Math.max(1, middle)))
}

/** The line under the time: where it is too long, its first part alone, never a word cut in two. */
function smallIn(text: string, room: number): string {
  return breadth(text, 20, 400) <= room || !text.includes(',') ? text : text.slice(0, text.indexOf(','))
}

export function lineOf(r: Brief, buttons: any[], { ui, T, L, c, look, columns, letter, canSvg, share = 0.42 }: Kit): any {
  const { Box, Button, Svg } = ui
  const isBroad = columns >= BROAD && canSvg, isHalf = columns >= HALF, isNarrow = columns < 44
  const isAsk = r.mood === 'ask', isHold = r.mood === 'hold'
  const color = isAsk ? TONE.ask : isHold ? TONE.hold : r.mood === 'done' ? TONE.done : SPIRITS[r.kind % SPIRITS.length]!.b
  const row = (children: any[], p: Record<string, unknown> = {}) => Box({ flexDirection: 'row', alignItems: 'center', columnGap: 'sm', ...p, children: children.filter(Boolean) })
  const col = (children: any[], p: Record<string, unknown> = {}) => Box({ flexDirection: 'column', minWidth: 0, ...p, children: children.filter(Boolean) })
  const grow = { flexGrow: 1, flexShrink: 1, minWidth: 0 }
  const { side, end, size: broad, middle } = middleOf(columns, letter)
  const size = isBroad ? broad : isNarrow ? 36 : 44
  // Too little room for two texts side by side: each gets a row of its own, so both can be read.
  const isStacked = middle < letter * 40
  const lantern = canSvg ? Box({ flexShrink: 0, children: [Svg({ source: runner(r.kind, r.mood, look, size), alt: `${r.title}: ${inWords(r.pct)} done`, width: size, height: size })] }) : ui.isTerminal && columns >= 56 ? sprite(r.kind, r.mood, { Box, T }) : T('◉', { color })
  const done = r.marks.filter(x => x === 'done').length
  const marksIn = (width: number, height: number, isFixed: boolean) => {
    const alt = r.marks.length ? `${done} of ${r.marks.length} steps done` : 'no step list yet'
    return Svg({ source: strip(r.marks.length ? r.marks : ['todo'], color, look, width, height), alt, ...(isFixed ? { width, height } : {}) })
  }
  const latestTone = r.latestTone ?? c.soft
  // Beside the time, always: steps achieved of all, and how many are left.
  const tallied = tally(done, r.marks.length, isNarrow || (isBroad && columns < 200)), gold = look === 'dark' ? '#FFC94D' : '#8A5A00'
  // A name that has no room even in smaller letters stands whole above its line while the pointer is on it.
  let isCut = false

  const agents = r.live ? Box({ key: `crew-live-${r.id}`, flexShrink: 0, children: [(isBroad ? L : T)(`● ${r.live}`, { color: LIVE_RED[look], size: 'footnote', weight: 'bold', tabular: true })] }) : undefined
  const withAgents = (x: any) => (agents ? row([agents, Box({ ...grow, children: [x] })]) : x)

  let head: any
  if (isBroad) {
    // Every line has the same columns, so the eye goes straight down: names, marks, percents, times, buttons.
    const name = Math.floor((middle * share) / 8) * 8, pctSize = Math.round(letter * 1.15), pctRoom = breadth('99%', pctSize)
    const nameSize = Math.max(Math.round(letter * 0.95), Math.min(Math.round(letter * 1.15), Math.floor((letter * 1.15 * name) / Math.max(1, breadth(r.title, letter * 1.15)))))
    isCut = breadth(r.title, nameSize) > name
    const marks = Math.floor((middle - name - pctRoom - 24) / 8) * 8, step = Math.floor((middle * 0.56) / 8) * 8
    const cell = (width: number, child: any) => Box({ width: Math.floor(width / 8), flexShrink: 0, flexDirection: 'column', minWidth: 0, children: [child] })
    head = row([
      lantern,
      col([
        row([cell(name, Svg(letters(r.title, { size: nameSize, width: name, color: c.text! }))), cell(marks, marksIn(marks, Math.round(letter * 0.8), true)), Box({ flexShrink: 0, children: [Svg(letters(inWords(r.pct), { size: pctSize, width: pctRoom, color: c.text!, end: true }))] })], { columnGap: 'md' }),
        ...(isStacked ? [withAgents(L(r.step || ' ', { room: middle - (r.live ? breadth('● ' + r.live, letter) + 12 : 0), color: c.text, size: 'footnote', wrap: 'truncate-end' })), L(r.latest || ' ', { room: middle, color: latestTone, size: 'footnote', wrap: 'truncate-end' })]
          : [row([agents, cell(step - (r.live ? Math.ceil(breadth('● ' + r.live, letter) / 8) * 8 + 16 : 0), L(r.step || ' ', { room: step - (r.live ? breadth('● ' + r.live, letter) + 12 : 0), color: c.text, size: 'footnote', wrap: 'truncate-end' })), L(r.latest || ' ', { room: middle - step - 16, color: latestTone, size: 'footnote', wrap: 'truncate-end' })], { columnGap: 'md' })]),
      ], { ...grow, rowGap: 'xs' }),
      Box({ width: Math.ceil(end / 8), flexShrink: 0, flexDirection: 'column', alignItems: 'flex-end', children: [
        row([L(tallied || ' ', { end: true, size: 'footnote', weight: 'bold', color: gold, tabular: true, wrap: 'truncate-end' }), L(r.big, { end: true, size: 'heading', weight: 'bold', color: r.tone, wrap: 'truncate-end' })], { columnGap: 'md' }),
        L(smallIn(r.small, end) || ' ', { room: end, end: true, size: 'caption', color: c.soft, wrap: 'truncate-end' }),
      ] }),
    ], { columnGap: 'md' })
  } else {
    const room = columns * 8 - 60 - size - (isHalf ? 366 : 0), px = isHalf ? 21 : 17
    isCut = breadth(r.title, px) * 0.9 > room - breadth(r.big, px) - (tallied ? breadth(tallied, px) + 8 : 0)
    const cells = Math.max(10, Math.min(60, Math.floor(columns) - (isHalf ? 72 : 24)))
    const texts = [
      row([
        Box({ ...grow, children: [T(r.title, { size: 'body', weight: 'semibold', color: c.text, ...(isNarrow ? { maxLines: 2 } : { wrap: 'truncate-end' }) })] }),
        Box({ flexShrink: 0, children: [T(tallied || ' ', { size: 'footnote', weight: 'bold', color: gold, tabular: true })] }),
        Box({ flexShrink: 0, children: [T(r.big, { size: 'body', weight: 'bold', color: r.tone, tabular: true })] }),
      ]),
      canSvg ? row([Box({ ...grow, flexDirection: 'column', children: [marksIn(Math.max(120, room - 70), 13, false)] }), Box({ flexShrink: 0, children: [T(inWords(r.pct), { size: 'footnote', weight: 'bold', color: c.text, tabular: true })] })])
        : ui.isTerminal ? row([barOf(r.pct, color, cells, { Box, T, c }), T(inWords(r.pct), { weight: 'bold', color: c.text })])
        : T(`${'━'.repeat(Math.round(r.pct * cells))}${'─'.repeat(cells - Math.round(r.pct * cells))} ${inWords(r.pct)}`, { size: 'footnote', color }),
    ]
    const under = [
      withAgents(T(r.step || '\u00a0', { size: 'footnote', color: c.text, ...(isNarrow ? { maxLines: 2 } : { wrap: 'truncate-end' }) })),
      T(r.latest || '\u00a0', { size: 'footnote', color: latestTone, ...(isNarrow ? { maxLines: 2 } : { wrap: 'truncate-end' }) }),
    ]
    if (ui.isTerminal && r.ahead) under.push(T(r.ahead, { color: c.soft, wrap: 'truncate-end' }))
    head = isHalf || (ui.isTerminal && columns >= 56) ? row([lantern, col([...texts, ...under], { ...grow, rowGap: 'xs' })]) : col([row([lantern, col(texts, { ...grow, rowGap: 'xs' })]), ...under], { rowGap: 'xs' })
  }
  const press = Button({ key: `card-${r.id}`, label: `${r.title}: ${inWords(r.pct)} done, ${r.big}. ${r.step}. Show all of it`, plain: true, onPress: r.press, children: [head] })
  const keys = Box({ flexDirection: 'row', columnGap: 'sm', children: buttons })
  return Box({
    key: `box-${r.id}`, flexDirection: 'column', rowGap: 'xs', ...(isCut ? { position: 'relative' } : {}),
    backgroundColor: isAsk ? c.askCard : isHold ? c.holdCard : c.card, borderStyle: 'round', borderColor: isAsk ? c.askLine : isHold ? c.holdLine : c.line, paddingX: 'md', paddingY: 'xs',
    children: [
      isHalf ? row([Box({ ...grow, flexDirection: 'column', children: [press] }), Box({ width: Math.ceil((isBroad ? side : 352) / 8), flexShrink: 0, flexDirection: 'column', children: [keys] })], { columnGap: 'md' }) : press,
      !isHalf && keys,
      // Beside the button, never in it: the app refuses a whole panel for a hidden part inside a button.
      isCut && Box({ position: 'absolute', left: 4, top: -2, display: 'none', hover: { display: 'flex' }, backgroundColor: c.lift, borderStyle: 'round', borderColor: c.line, paddingX: 'md', paddingY: 'xs', children: [T(r.title, { size: 'body', weight: 'semibold', color: c.text })] }),
    ].filter(Boolean),
  })
}
