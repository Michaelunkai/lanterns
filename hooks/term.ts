// The panel in a terminal. A terminal draws no pictures, and a frame around a button costs it two rows. So the
// building blocks it is given here have no Svg, which turns on every wording in characters that view.ts has, and
// each button is one row of colour. What only the terminal draws, bars and the finish chart, stands here too.
// Nothing of this is used on the desktop. Plain functions.
import { SPIRITS, TONE, type Look, type Mood } from './figures'
import type { Runner } from './race'
import { inWords } from './percent'
import type { Pic } from './pictures'
import { cellsOf, type Mark } from './stepsview'
import { clockBy, left } from './words'

/** The face of a button: a framed row with its word in the middle, or one of the small ones at the end of a row. */
const isFace = (p: Record<string, unknown>) => p.borderStyle !== undefined && p.flexDirection === 'row' && (p.justifyContent === 'center' || (p.paddingY === undefined && p.paddingX === 'sm'))

/** A look of its own for each button: the colour behind it, its letters, and how they stand. `l`: letters on light ground. */
type Tone = { bg?: string; fg: string; l?: string; weight?: string; italic?: boolean; underline?: boolean }
const TONES: [RegExp, Tone][] = [
  // For all sessions: solid colours.
  [/^all$|^pause-all$/, { bg: '#A3B0FF', fg: '#10164A', weight: 'bold' }],
  [/^resume-all$/, { bg: '#4FDDA0', fg: '#06331F', weight: 'bold', underline: true }],
  [/^all-handall$/, { bg: '#3FC6D6', fg: '#04272C', weight: 'bold', italic: true }],
  [/^all-alloff$/, { bg: '#FF7A7A', fg: '#3A0808', weight: 'bold', underline: true }],
  [/^sweep$/, { bg: '#FFB36B', fg: '#3B1C00', italic: true }],
  [/^clean$/, { bg: '#C6A8FF', fg: '#24104D', underline: true }],
  [/^look$/, { bg: '#E9ECF8', fg: '#1B1E2C', italic: true }],
  [/^mv-start$/, { bg: '#F48FC4', fg: '#4A1035', weight: 'bold' }],
  [/^mv-many$/, { bg: '#FFE066', fg: '#3A2E00', italic: true }],
  [/^mv-sort$/, { bg: '#9BD66B', fg: '#17330A', underline: true }],
  [/^crew-more-all$/, { bg: '#7C5CE0', fg: '#FFFFFF', weight: 'bold' }],
  [/^crew-five-all$/, { bg: '#9C7BFF', fg: '#FFFFFF', weight: 'bold', underline: true }],
  [/^crew-less-all$/, { bg: '#56429A', fg: '#FFFFFF', weight: 'bold' }],
  [/^crew-stop-/, { bg: '#B3353F', fg: '#FFFFFF', weight: 'bold' }],
  // On each session: the same hues in the letters, on the card's own ground.
  [/^hold-/, { fg: '#AAB5FF', l: '#3F4DB8', weight: 'bold' }],
  [/^hand-/, { fg: '#6FE3E1', l: '#0C7C80', italic: true }],
  [/^arch-/, { fg: '#FFB36B', l: '#A8481C', underline: true }],
  [/^go-/, { fg: '#7FD0FF', l: '#1C5FA0', weight: 'bold', underline: true }],
  [/^copy-said-/, { fg: '#9BD66B', l: '#2F6E1B', italic: true }],
  [/^mv-more-/, { fg: '#F48FC4', l: '#A12A6F', weight: 'bold', italic: true }],
  [/^q-card-/, { fg: '#F48FC4', l: '#A12A6F', underline: true }],
]
export const toneOf = (key: string): Tone | undefined => TONES.find(([k]) => k.test(key))?.[1]
/** The gold of what a session does this very moment. */
export const GOLD = { dark: '#FFD24A', light: '#8A5300' }
/** The same elements in another tone. */
function painted(x: any, t: Tone, isLight: boolean): any {
  if (!x || typeof x !== 'object') return x
  const type = x.type ?? x.t, p = x.props ?? x.p ?? {}, kids = x.children ?? x.c ?? p.children
  const q: Record<string, unknown> = { ...p }
  if (type === 'Box' && p.backgroundColor !== undefined && t.bg) q.backgroundColor = t.bg
  if (type === 'Text') { q.color = isLight && !t.bg ? t.l ?? t.fg : t.fg; q.weight = t.weight ?? 'regular'; if (t.italic) q.italic = true; if (t.underline) q.underline = true }
  const list = Array.isArray(kids) ? kids.map(k => painted(k, t, isLight)) : kids
  if (p.children !== undefined) q.children = list
  const out: any = { ...x, [x.props ? 'props' : 'p']: q }
  if (x.children !== undefined) out.children = list
  if (x.c !== undefined) out.c = list
  return out
}
const lettersIn = (x: any): number => typeof x === 'string' ? x.length : Array.isArray(x) ? x.reduce((n, y) => n + lettersIn(y), 0) : x && typeof x === 'object' ? lettersIn(x.children ?? x.c ?? x.props?.children) : 0
/** The same elements, as a terminal can draw them. */
export function terminalUi(ui: any): any {
  const Box = (p: Record<string, unknown>) => {
    if (!isFace(p)) return ui.Box(p)
    const { borderStyle: _s, borderColor: _c, paddingY: _y, ...rest } = p
    // A sign of one or two letters would be a target of three cells: it gets seven.
    return ui.Box({ ...rest, paddingX: lettersIn(p.children) <= 3 ? 3 : 1 })
  }
  // Faces of another make, such as an answer with its note, lose their frame here.
  const bare = (x: any): any => {
    const p = x?.props ?? x?.p
    if ((x?.type ?? x?.t) !== 'Box' || p?.borderStyle === undefined) return x
    const { borderStyle: _s, borderColor: _c, paddingY: _y, ...rest } = p, q = { ...rest, paddingX: 1 }
    return x.props ? { ...x, props: q } : { ...x, p: q }
  }
  const out: any = {}
  const Button = ({ isPlainTone, ...p }: Record<string, unknown>) => {
    const tone = isPlainTone ? undefined : toneOf(String(p.key))
    return ui.Button(Array.isArray(p.children) ? { ...p, children: p.children.map(bare).map(x => (tone ? painted(x, tone, out.look === 'light') : x)) } : p)
  }
  return Object.assign(out, { Box, Text: ui.Text, Button, // Enter sends from a field of one row; in a taller one it would only begin a new line.
    Input: ({ rows: _r, ...p }: Record<string, unknown>) => ui.Input(p), Select: ui.Select, isTerminal: true })
}

const whole = (n: number, most: number) => Math.max(0, Math.min(most, Math.round(n)))
/** A bar of `width` cells. What is begun shows at least one cell, and only what is over fills it. */
export function bar(share: number, width: number): { on: string; off: string } {
  const w = Math.max(4, Math.floor(width))
  const n = share <= 0 ? 0 : share >= 1 ? w : Math.max(1, Math.min(w - 1, whole(share * w, w)))
  return { on: '━'.repeat(n), off: '─'.repeat(w - n) }
}
type Kit = { Box: any; T: (text: string, p?: Record<string, unknown>) => any; c: Record<string, string>; look: Look }
const line = (Box: any, children: any[], p: Record<string, unknown> = {}) => Box({ flexDirection: 'row', ...p, children: children.filter(Boolean) })
const fixed = (Box: any, x: any) => Box({ flexShrink: 0, children: [x] })

/** The same with the session's light standing where its work stands, and the finish at its end. */
export function laneOf(share: number, color: string, width: number, { Box, T, c }: Pick<Kit, 'Box' | 'T' | 'c'>): any {
  const { on, off } = bar(share, width - 4)
  return fixed(Box, line(Box, [on !== '' && T(on, { color }), T('◉', { color, weight: 'bold' }), off !== '' && T(off, { color: c.line }), T(' ┤ ', { color: c.soft })]))
}
export function barOf(share: number, color: string, width: number, { Box, T, c }: Pick<Kit, 'Box' | 'T' | 'c'>): any {
  const { on, off } = bar(share, width)
  return fixed(Box, line(Box, [on !== '' && T(on, { color }), off !== '' && T(off, { color: c.line })]))
}
/** One cell a step while they fit, and always within `width`: done, under way, open. */
export function stepBar(marks: Mark[], color: string, width: number, { Box, T, c }: Pick<Kit, 'Box' | 'T' | 'c'>): any {
  const most = Math.max(4, Math.floor(width))
  const cells = cellsOf(marks, most)
  const each = Math.max(1, Math.min(6, Math.floor(most / Math.max(1, cells.length))))
  const runs: { text: string; tone: string }[] = []
  for (const x of cells) {
    const tone = x.isNow ? c.text! : x.done >= 0.5 ? color : c.line!
    const text = (x.isNow ? '◆' : x.done >= 0.5 ? '━' : '─').padEnd(each, x.isNow || x.done < 0.5 ? '─' : '━')
    const last = runs[runs.length - 1]
    if (last && last.tone === tone) last.text += text
    else runs.push({ text, tone })
  }
  return fixed(Box, line(Box, runs.map(r => T(r.text, { color: r.tone }))))
}

/** Who finishes when, in characters: two rows a session, and one where there is room. */
export function termRace(list: Runner[], columns: number, now: number, { Box, T, c, look }: Kit): any {
  if (list.length < 2) return undefined
  const isMoving = (r: Runner) => r.mood === 'work' || r.mood === 'plain'
  const lanes = [...list].sort((x, y) => Number(isMoving(y)) - Number(isMoving(x)) || x.time.total - y.time.total)
  const room = columns - 8, name = Math.max(10, Math.min(34, Math.floor(room * 0.34)))
  const isLow = room >= 60
  const grow = (x: any) => Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [x] })
  const lane = (r: Runner) => {
    const s = SPIRITS[r.kind % SPIRITS.length]!
    const color = r.mood === 'ask' ? TONE.ask : r.mood === 'hold' ? TONE.hold : look === 'dark' ? s.b : s.c
    const at = clockBy(now + r.time.total, now)
    const when = r.mood === 'ask' ? 'needs you' : r.mood === 'hold' ? 'paused' : r.time.total <= 0 ? 'finishing' : r.time.isHeld ? `after ${at}` : at
    const title = T(r.title, { color: c.text, weight: 'semibold', wrap: 'truncate-end' })
    const end = fixed(Box, T(when.padStart(11), { color: r.mood === 'ask' ? c.ask : r.mood === 'hold' ? c.hold : c.text, weight: 'bold' }))
    const pct = fixed(Box, T(inWords(r.pct).padStart(4), { color: c.text }))
    if (isLow) return line(Box, [Box({ width: name, flexShrink: 0, children: [title] }), laneOf(r.pct, color, room - name - 20, { Box, T, c }), pct, end], { key: `lane-${r.id}`, columnGap: 1 })
    return Box({ key: `lane-${r.id}`, flexDirection: 'column', children: [
      line(Box, [grow(title), end], { columnGap: 1 }),
      line(Box, [laneOf(r.pct, color, room - 5, { Box, T, c }), pct], { columnGap: 1 }),
      r.shown > 0 && isMoving(r) && T(`${left(r.shown)} left`, { color: c.soft }),
    ].filter(Boolean) })
  }
  return Box({ key: 'race', flexDirection: 'column', backgroundColor: c.card, borderStyle: 'round', borderColor: c.line, paddingX: 1, children: [T('Who finishes when', { weight: 'bold', color: c.text }), ...lanes.map(lane)] })
}

// ---------- the spirits, in half cells ----------

// Nine by six points each: light, middle and dark of its own colour, and its eyes. Two points stand in one cell.
const SPRITES = [
  '....a....|...aab...|..aabbb..|.abkbkbb.|.abbbbbc.|..bbbcc..',
  '..a...b..|.aaa.bbb.|.aabbbbb.|..bkbkb..|.bbbbbbc.|.bb.b.cc.',
  '.....cc..|...ccc...|.aabbbb..|abkbbkbb.|abbbbbbc.|.bbbbcc..',
  '...a.....|..aab..a.|..abbbab.|.abkbkbb.|.bbbbbbc.|..bbccc..',
  '.a.....b.|.ab...bb.|.aabbbbb.|.abkbkbb.|.bbbbbbc.|.b.bb.cc.',
  '.........|..aabb...|.aabbbbb.|abkbbkbb.|bbbbbbbcc|bb.bbb.cc',
  '....a....|...aab...|..aabbb..|.abkbkbc.|..bbbcc..|....c....',
  '.a.....c.|..aabbb..|.aabbbbb.|.abkbkbb.|.bbbbbbc.|..bbccc..',
].map(s => s.split('|'))
export const SPRITE = 9
/** A session's own spirit, three rows high. It sleeps with its eyes shut while it is paused, and dims when it is over. */
export function sprite(kind: number, mood: Mood, { Box, T }: Pick<Kit, 'Box' | 'T'>): any {
  const k = kind % SPRITES.length, s = SPIRITS[kind % SPIRITS.length]!, map = SPRITES[k]!
  const isOff = mood === 'rest' || mood === 'done'
  const tone = (x: string | undefined): string | undefined => x === undefined || x === '.' ? undefined : x === 'k' ? (mood === 'hold' ? s.c : s.ink) : isOff ? s.c : x === 'a' ? s.a : x === 'b' ? s.b : s.c
  const rows = [0, 2, 4].map(y => {
    const runs: { text: string; color?: string; back?: string }[] = []
    for (let x = 0; x < SPRITE; x++) {
      const up = tone(map[y]![x]), low = tone(map[y + 1]![x])
      const cell = up && low ? { text: '▀', color: up, back: low } : up ? { text: '▀', color: up, back: undefined } : low ? { text: '▄', color: low, back: undefined } : { text: ' ', color: undefined, back: undefined }
      const last = runs[runs.length - 1]
      if (last && last.color === cell.color && last.back === cell.back) last.text += cell.text
      else runs.push(cell)
    }
    return line(Box, runs.map(r => T(r.text, { ...(r.color ? { color: r.color } : {}), ...(r.back ? { backgroundColor: r.back } : {}) })))
  })
  return Box({ flexDirection: 'column', flexShrink: 0, width: SPRITE, children: rows })
}
/** What is left of a session, in plain words: how many steps, and the next ones by name. */
export function aheadOf(steps: { text: string; status: string }[], added = 0, first: string[] = []): string {
  const todo = steps.filter(s => s.status === 'todo'), n = todo.length + added
  if (steps.length + added === 0) return ''
  if (n === 0) return steps.some(s => s.status === 'now') ? 'Left: only this step' : 'Nothing left'
  const at = steps.findIndex(s => s.status === 'now'), next = [...first.map(text => ({ text })), ...todo.filter(s => steps.indexOf(s) > at), ...todo.filter(s => steps.indexOf(s) < at)]
  return `Left: ${n} ${n === 1 ? 'step' : 'steps'}${next[0] ? ` · next: ${next[0].text}` : ''}${next[1] ? ` · then: ${next[1].text}` : ''}`
}
/** What stands before the word on a button. */
export const SIGN: Record<string, string> = { pause: '║', run: '►', hand: '→', box: '▪', off: '×' }

// ---------- every step, as a list with boxes ----------

/** The box before a step: an X as soon as it is done. */
export const BOXED: Record<string, string> = { done: '[x]', now: '[►]', todo: '[ ]', skip: '[-]' }
/** More rows than this in one drawing and the app would refuse it: then finished steps give way first. */
export const MOST_ROWS = 1500
/** The app draws the first 100,000 characters of a panel. This many of them go to the steps of all sessions together. */
export const STEP_TEXT = 70_000
/** The longest a step's text may be so that all of them fit: no step loses its row, and short ones are never cut. */
export function longestFor(lengths: number[], budget = STEP_TEXT, each = 16): number {
  const sorted = [...lengths].sort((a, b) => a - b)
  let left = budget - each * sorted.length
  for (let i = 0; i < sorted.length; i++) {
    const share = Math.floor(left / (sorted.length - i))
    if (sorted[i]! > share) return Math.max(12, share)
    left -= sorted[i]!
  }
  return Infinity
}
export type StepLine = { key: string; status: string; n: number; text: string; time: string }

/** Every step of a session on a row of its own, in the order of its list. `isWhole`: long ones are written out. */
export function stepList(id: string, list: StepLine[], color: string, isWhole: boolean, most: number, { Box, T, c }: Pick<Kit, 'Box' | 'T' | 'c'>, longest = Infinity): any[] {
  const wide = String(list.length).length
  const over = Math.max(0, list.length - most)
  let gone = 0
  // Only where there are more than can be drawn: the earliest finished ones first, then the last open ones.
  const shown = list.filter(x => !(x.status === 'done' && gone < over && ++gone > 0))
  const late = Math.max(0, shown.length - most)
  const rows = (late ? shown.slice(0, most) : shown).map(x => {
    const isNow = x.status === 'now', isDone = x.status === 'done'
    return Box({
      key: isNow ? `now-${id}` : `s-${id}-${x.key}`, flexDirection: 'row', columnGap: 1, ...(isNow ? { backgroundColor: c.lift } : {}),
      children: [
        fixed(Box, T(BOXED[x.status] ?? '[ ]', { color: isDone ? c.ok : isNow ? color : c.faint, weight: isDone || isNow ? 'bold' : 'regular' })),
        fixed(Box, T(String(x.n || '-').padStart(wide), { color: isNow ? color : c.faint })),
        Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T(!isNow && x.text.length > longest ? x.text.slice(0, longest - 1) + '…' : x.text, { color: isNow ? c.text : isDone ? c.ok : x.status === 'skip' ? c.faint : c.soft, weight: isNow ? 'bold' : 'regular', ...(isWhole || isNow ? {} : { wrap: 'truncate-end' }) })] }),
        x.time !== '' && fixed(Box, T(x.time, { color: isNow ? c.text : c.faint })),
      ].filter(Boolean),
    })
  })
  return [gone > 0 && T(`${gone} earlier steps done`, { color: c.ok }), ...rows, late > 0 && T(`and ${late} more`, { color: c.faint })].filter(Boolean)
}

/** The room of the names before the rows of buttons: one for all of them, so that every row begins in the same place. */
export const LANE = 11
/** A row of buttons with its name before it, the buttons under each other from row to row. */
export function lane({ Box, T, c, columns }: { Box: any; T: any; c: Record<string, string>; columns: number }, name: string, buttons: any[], cell = 0): any {
  const list = buttons.filter(Boolean), room = columns - LANE - 1
  // As many equal columns as fit. Where not even two do, the buttons stand as they come.
  const wide = cell > 0 && room >= cell * 2 ? cell : 0
  return list.length > 0 && Box({ flexDirection: 'row', children: [
    Box({ width: LANE, flexShrink: 0, children: [T(name, { color: c.soft })] }),
    Box({ flexDirection: 'row', flexWrap: 'wrap', flexGrow: 1, flexShrink: 1, minWidth: 0, columnGap: wide ? 0 : 1, children: list.map(x => Box({ flexShrink: 0, ...(wide ? { width: wide } : {}), children: [x] })) }),
  ] })
}

/** The orange of the box that takes new demands: nothing else on the panel has it. */
export const ORANGE = { dark: { line: '#FF8A1F', back: '#3B220C', text: '#FFB066' }, light: { line: '#D96500', back: '#FFE8D1', text: '#9A4700' } }
/** The pictures that go with what you type next: each can be taken off again. */
export type Attached = { has: Pic[]; drop: (i: number) => void; said?: string; Button: any; id: string }
function attached({ Box, T, isTerm }: { Box: any; T: any; isTerm: boolean }, look: 'dark' | 'light', color: string, p?: Attached): any {
  const off = (x: Pic, i: number) => Box({ flexShrink: 0, children: [p!.Button({ key: `pic-off-${p!.id}-${i}`, label: `Take image ${i + 1} off: ${x.name}`, plain: true, onPress: () => p!.drop(i), children: [Box({ flexDirection: 'row', justifyContent: 'center', backgroundColor: color, paddingX: isTerm ? 1 : 'sm', children: [T(`Image #${i + 1} ${x.name.length > 28 ? x.name.slice(0, 27) + '…' : x.name} ×`, { color: look === 'dark' ? '#1E1030' : '#FFFFFF', weight: 'bold' })] })] })] })
  return p && (p.has.length > 0 || p.said) ? Box({ key: `pics-${p.id}`, flexDirection: 'row', flexWrap: 'wrap', columnGap: isTerm ? 1 : 'sm', children: [...p.has.map(off), ...(p.said ? [T(p.said, { color })] : [])] }) : undefined
}
/** A field in an orange box, the same on every card, line and strip. */
export function orangeBox({ Box, T, isTerm, isShort }: { Box: any; T: any; isTerm: boolean; isShort?: boolean }, look: 'dark' | 'light', key: string, field: any, picture?: Attached): any {
  const o = ORANGE[look]
  const under = attached({ Box, T, isTerm }, look, o.line, picture)
  return Box({ key, flexDirection: 'row', alignItems: isTerm ? undefined : 'center', columnGap: isTerm ? 1 : 'sm', backgroundColor: o.back, borderStyle: 'round', borderColor: o.line, paddingX: isTerm ? 1 : 'sm', ...(isTerm ? {} : { paddingY: 'xs' }), children: [
    Box({ flexShrink: 0, children: [T(isShort ? '+' : '+ Add', { color: o.line, weight: 'bold' })] }),
    Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: [field, under].filter(Boolean) }),
    // Alt+V, as at the prompt: no button for it, only the word that it works here.
    ...(picture && !isShort ? [Box({ flexShrink: 0, children: [T('Alt+V: picture', { color: o.line, ...(isTerm ? {} : { size: 'caption' }) })] })] : []),
  ] })
}

/** The purple of the small box for what goes first in line: nothing else on the panel has it. */
export const PURPLE = { dark: { line: '#B98CFF', back: '#2A1B45' }, light: { line: '#6B35C9', back: '#EFE6FF' } }
/** A field much smaller than the orange one, right above it: one low row with no frame. */
export function purpleBox({ Box, T, isTerm, isShort }: { Box: any; T: any; isTerm: boolean; isShort?: boolean }, look: 'dark' | 'light', key: string, field: any, picture?: Attached): any {
  const o = PURPLE[look], under = attached({ Box, T, isTerm }, look, o.line, picture)
  return Box({ key, flexDirection: 'row', alignSelf: 'flex-start', alignItems: isTerm ? undefined : 'center', columnGap: isTerm ? 1 : 'sm', width: isShort ? '100%' : '55%', backgroundColor: o.back, paddingX: isTerm ? 1 : 'sm', children: [
    Box({ flexShrink: 0, children: [T(isShort ? '▲' : '▲ First', { color: o.line, weight: 'bold', ...(isTerm ? {} : { size: 'caption' }) })] }),
    Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: [field, under].filter(Boolean) }),
  ] })
}
