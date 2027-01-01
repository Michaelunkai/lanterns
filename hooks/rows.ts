// Many sessions: one low line for each, so that all of them can be watched and worked at once. It has the
// lantern, the name, how far it is, the time, the step under way, its latest words and its buttons.
// A press on a line opens the whole card in its place, one at a time.
import { SPIRITS, TONE, type Look, type Mood } from './figures'
import { breadth, letters } from './letters'
import { inWords } from './percent'
import { runner } from './race'

/** From this many sessions on, lines take the place of the chart and the cards. */
export const MANY = 4
/** From this many columns on, the name, the bar and the texts stand side by side. */
const BROAD = 160

export type Brief = {
  id: string; title: string; kind: number; mood: Mood; pct: number
  /** The time left or the state, and what is said under it. */
  big: string; small: string; tone: string
  /** What it does now, and its own latest words. */
  step: string; latest: string
  /** Working sessions only: the action under way this very moment, and the ones just before it. */
  live?: string; before?: string
  press: () => void
}
type Kit = { ui: any; T: any; L: any; c: Record<string, string>; look: Look; columns: number; letter: number; canSvg: boolean }

/** `buttons` stand beside the line, `first` (the one press it waits for) with them, `more` (a question to answer, a failed demand) under it. */
export function lineOf(r: Brief, buttons: any[], first: any, more: any[], { ui, T, L, c, look, columns, letter, canSvg }: Kit): any {
  const { Box, Button, Svg } = ui
  const isBroad = columns >= BROAD && canSvg, isNarrow = columns < 44
  const isAsk = r.mood === 'ask', isHold = r.mood === 'hold'
  const color = isAsk ? TONE.ask : isHold ? TONE.hold : SPIRITS[r.kind % SPIRITS.length]!.b
  const size = isBroad ? Math.round(letter * 2.7) : isNarrow ? 40 : 48
  const row = (children: any[], p: Record<string, unknown> = {}) => Box({ flexDirection: 'row', alignItems: 'center', columnGap: 'sm', ...p, children: children.filter(Boolean) })
  const col = (children: any[], p: Record<string, unknown> = {}) => Box({ flexDirection: 'column', minWidth: 0, ...p, children: children.filter(Boolean) })
  const grow = { flexGrow: 1, flexShrink: 1 }
  const bar = (share: number, fill: string, edge: string, key: string) => Box({ key, flexGrow: Math.max(0.01, share), flexShrink: 1, minWidth: 0, paddingY: 'xs', backgroundColor: fill, borderStyle: 'round', borderColor: edge, children: [] })
  const lantern = canSvg ? Box({ flexShrink: 0, children: [Svg({ source: runner(r.kind, r.mood, look, size), alt: `${r.title}: ${inWords(r.pct)} done`, width: size, height: size })] }) : T('◉', { color })
  const pct = isBroad
    ? Box({ flexShrink: 0, children: [Svg(letters(inWords(r.pct), { size: Math.round(letter * 1.2), width: breadth('99%', Math.round(letter * 1.2)), color: c.text!, end: true }))] })
    : Box({ flexShrink: 0, children: [T(inWords(r.pct), { size: 'body', weight: 'bold', color: c.text, tabular: true })] })
  const line = [bar(r.pct * 100, color, color, 'gone'), bar((1 - r.pct) * 100, c.line!, look === 'dark' ? c.faint! : c.line!, 'ahead')]

  let head: any
  if (isBroad) {
    // Every line has the same columns, so the eye goes straight down: names, bars, percents, times, buttons.
    const whole = columns * 8 - 24 - 34, side = Math.round(letter * 18.5), end = Math.round(letter * 9)
    const middle = whole - side - end - size - 48, name = Math.floor((middle * 0.43) / 8) * 8
    const nameSize = Math.max(Math.round(letter * 0.95), Math.min(Math.round(letter * 1.25), Math.floor((letter * 1.25 * name) / Math.max(1, breadth(r.title, letter * 1.25)))))
    const cell = (width: number, child: any) => Box({ width: Math.floor(width / 8), flexShrink: 0, flexDirection: 'column', minWidth: 0, children: [child] })
    head = row([
      lantern,
      col([
        row([cell(name, Svg(letters(r.title, { size: nameSize, width: name, color: c.text! }))), Box({ ...grow, minWidth: 0, flexDirection: 'row', columnGap: 'xs', children: line }), pct], { columnGap: 'md' }),
        row([cell(name, L(r.step || ' ', { room: name, color: isAsk ? c.ask : c.text, size: 'footnote', wrap: 'truncate-end' })), r.latest !== '' && L(r.latest, { room: middle - name - 16, color: c.soft, size: 'footnote', maxLines: 3 })], { columnGap: 'md', alignItems: 'flex-start' }),
        r.live && L(r.live, { room: middle - 16, color: c.text, size: 'footnote', weight: 'semibold', maxLines: 2 }),
        r.before && L(r.before, { room: middle - 16, color: c.soft, size: 'caption', maxLines: 2 }),
      ], { ...grow, rowGap: 'xs' }),
      Box({ width: Math.ceil(end / 8), flexShrink: 0, flexDirection: 'column', alignItems: 'flex-end', children: [
        L(r.big, { room: end, end: true, size: 'heading', weight: 'bold', color: r.tone, wrap: 'truncate-end' }),
        r.small !== '' && L(r.small, { room: end, end: true, size: 'caption', color: c.soft, wrap: 'truncate-end' }),
      ].filter(Boolean) }),
    ], { columnGap: 'md' })
  } else {
    head = col([
      row([
        lantern,
        col([
          row([
            Box({ ...grow, minWidth: 0, children: [T(r.title, { size: 'body', weight: 'semibold', color: c.text, wrap: 'truncate-end' })] }),
            Box({ flexShrink: 0, children: [T(r.big, { size: 'body', weight: 'bold', color: r.tone, tabular: true })] }),
          ]),
          row([Box({ ...grow, minWidth: 0, flexDirection: 'row', columnGap: 'xs', children: line }), pct]),
        ], { ...grow, rowGap: 'xs' }),
      ]),
      r.step !== '' && T(r.step, { size: 'footnote', color: isAsk ? c.ask : c.text, ...(isNarrow ? { maxLines: 2 } : { wrap: 'truncate-end' }) }),
      r.live && T(r.live, { size: 'footnote', color: c.text, weight: 'semibold', maxLines: 2 }),
      r.before && T(r.before, { size: 'caption', color: c.soft, maxLines: 2 }),
      r.latest !== '' && T(r.latest, { size: 'footnote', color: c.soft, maxLines: 3 }),
    ], { rowGap: 'xs' })
  }
  const press = Button({ key: `card-${r.id}`, label: `${r.title}: ${inWords(r.pct)} done, ${r.big}. Show all of it`, plain: true, onPress: r.press, children: [head] })
  const side = Math.round(letter * 18.5)
  return Box({
    key: `box-${r.id}`, flexDirection: 'column', rowGap: 'xs',
    backgroundColor: isAsk ? c.askCard : isHold ? c.holdCard : c.card, borderStyle: 'round', borderColor: isAsk ? c.askLine : isHold ? c.holdLine : c.line, paddingX: 'md', paddingY: 'xs',
    children: [
      isBroad ? row([Box({ ...grow, minWidth: 0, flexDirection: 'column', children: [press] }), col([Box({ flexDirection: 'row', columnGap: 'sm', children: buttons }), first], { width: Math.ceil(side / 8), flexShrink: 0, rowGap: 'xs' })], { columnGap: 'md' })
        : press,
      !isBroad && Box({ flexDirection: 'row', columnGap: 'sm', children: buttons }),
      !isBroad && first,
      ...more,
    ].filter(Boolean),
  })
}

/** Lines keep their place while the figures run, so none slips away under the pointer: who needs you first, then by name. */
export const byPlace = (order: (m: Mood) => number) => (x: { mood: Mood; b: { title: string; id: string } }, y: { mood: Mood; b: { title: string; id: string } }) =>
  order(x.mood) - order(y.mood) || x.b.title.localeCompare(y.b.title, 'en', { numeric: true }) || x.b.id.localeCompare(y.b.id)
