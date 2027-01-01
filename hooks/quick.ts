// High on the panel: one button per session, and under them the field that sends a demand to the one picked.
import type { Beat } from './beat'
import type { Mood } from './figures'
import type { Nav } from './nav'

/** From this many sessions on the buttons are shorter. */
const CROWD = 12
const MARK: Record<Mood, [mark: string, word: string]> = { work: ['▶', 'working'], ask: ['!', 'needs you'], plain: ['◔', 'waiting'], hold: ['‖', 'paused'], done: ['✓', 'done'], rest: ['·', 'at rest'] }
const cut = (s: string, n: number) => { const l = [...s]; return l.length > n ? l.slice(0, n - 1).join('').trimEnd() + '…' : s }

export type QuickItem = { b: Beat; mood: Mood; color: string; step: number; of: number }
type Kit = { Box: (p: any) => any; Button: any; Input: any; T: (text: string, p?: Record<string, unknown>) => any; row: (c: any[], p?: any) => any; col: (c: any[], p?: any) => any; pill: (key: string, label: string, onPress: () => void) => any; c: Record<string, string>; ink: string }
export type QuickHands = { choose: (spot: string) => void; send: (b: Beat, spot: string, text: string) => void; card: (b: Beat) => void; /** Absent where that session cannot be opened. */ open: (b: Beat) => (() => void) | undefined; /** Every session as a line of its own, which picks it when pressed. */ lines?: (list: Beat[], pick: (b: Beat) => boolean, choose: (b: Beat) => void) => any }

export function quickBox(k: Kit, nav: Nav, items: QuickItem[], self: string, now: number, columns: number, unsaved: { sid: string }[], hands: QuickHands): any {
  if (items.length === 0) return undefined
  const q = nav.quick, { Box, T, row, col, c } = k
  // The app's id where there is one: a session first known from the app alone keeps its place and your choice.
  const spotOf = (x: QuickItem) => x.b.lid ?? x.b.id
  for (const x of items) {
    const spot = spotOf(x)
    if (spot === x.b.id) continue
    const at = q.order.indexOf(x.b.id)
    if (at >= 0) q.order[at] = spot
    if (q.pick === x.b.id) q.pick = spot
  }
  // Each keeps the place it first had: a button never moves under the pointer.
  const known = new Set(q.order)
  q.order.push(...items.filter(x => !known.has(spotOf(x))).sort((a, b) => a.b.startedAt - b.b.startedAt || (a.b.id < b.b.id ? -1 : 1)).map(spotOf))
  // Never one twice: the app refuses two buttons of one key, and the panel then stays empty.
  q.order = [...new Set(q.order)]
  const by = new Map(items.map(x => [spotOf(x), x]))
  const list = q.order.flatMap(s => by.get(s) ?? [])
  // Until you press one it follows what is there: only your own press is remembered.
  const pick = q.pick || spotOf(list.find(x => x.b.id === self) ?? list[0]!)
  const picked = by.get(pick)
  if (picked) q.name = picked.b.title
  const isCrowd = list.length >= CROWD, longest = columns < 60 ? 12 : isCrowd ? 16 : 28

  const button = (x: QuickItem) => {
    const spot = spotOf(x), isPicked = spot === pick, [sign, word] = MARK[x.mood]
    const step = x.of ? (isCrowd ? `${x.step}/${x.of}` : `step ${x.step} of ${x.of}`) : ''
    const say = (text: string, color: string, more: Record<string, unknown> = {}) => T(text, { color: isPicked ? k.ink : color, size: 'footnote', wrap: 'truncate-end', ...more })
    return k.Button({
      key: `q-${spot}`, plain: true, onPress: () => hands.choose(spot),
      label: `${isPicked ? 'Picked: ' : ''}${x.b.title}, ${word}${x.of ? `, step ${x.step} of ${x.of}` : ''}`,
      children: [Box({ flexDirection: 'row', columnGap: 'xs', alignItems: 'center', backgroundColor: isPicked ? c.ask : c.lift, borderStyle: 'round', borderColor: isPicked ? c.ask : x.mood === 'ask' ? c.askLine : c.line, paddingX: isCrowd ? 'xs' : 'sm', children: [
        say('●', x.color),
        say(cut(x.b.title, longest), c.text, { weight: isPicked ? 'bold' : 'medium' }),
        say(sign, x.mood === 'ask' ? c.ask : c.soft, { weight: 'bold' }),
        ...(step ? [say(step, c.soft, { tabular: true })] : []),
      ] })],
    })
  }

  const under = () => {
    if (!picked) return [T(`${cut(q.name, 60)} is not running now. Pick another session above.`, { size: 'footnote', color: c.ask })]
    const b = picked.b, name = cut(b.title, 60), open = hands.open(b)
    const said = q.said && q.said.spot === pick && now - q.said.at < 60_000
    const isHeldBack = unsaved.some(x => x.sid === b.id)
    return [
      T(`Add a demand to ${name}`, { size: 'body', weight: 'bold', color: c.text }),
      // A new key after each one empties the field without touching what you are typing meanwhile.
      col([k.Input({ key: `q-add-${pick}-${q.n}`, label: '', placeholder: `Add a demand to ${name}`, submitLabel: 'Add', rows: 3, onSubmit: (text: string) => { if (text.trim()) hands.send(b, pick, text) } })], { alignItems: 'stretch' }),
      row([
        k.pill(`q-card-${b.id}`, 'Show its card', () => hands.card(b)),
        open && k.pill(`go-q-${b.id}`, 'Open session', open),
        said && T(isHeldBack ? `Not saved yet for ${name}. Lanterns keeps trying.` : `Added to ${name}`, { size: 'footnote', weight: 'semibold', color: isHeldBack ? c.slow : c.ok }),
      ], { flexWrap: 'wrap', rowGap: 'xs' }),
    ]
  }
  const spotBy = new Map(list.map(x => [x.b.id, spotOf(x)]))
  const lines = hands.lines?.(list.map(x => x.b), b => spotBy.get(b.id) === pick, b => hands.choose(spotBy.get(b.id) ?? b.id))
  return col([
    ...(lines ? [lines] : [
      row(['Send to a session:', '▶ working', '◔ waiting', '! needs you'].map(t => Box({ flexShrink: 0, children: [T(t, { size: 'caption', color: c.faint })] })), { flexWrap: 'wrap', columnGap: 'md', rowGap: 0 }),
      Box({ flexDirection: 'row', flexWrap: 'wrap', columnGap: 'xs', rowGap: 'xs', children: list.map(button) }),
    ]),
    ...under(),
  ], { key: 'quick', rowGap: 'xs', backgroundColor: c.card, borderStyle: 'round', borderColor: c.line, paddingX: 'md', paddingY: 'sm' })
}
