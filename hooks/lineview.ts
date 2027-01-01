// The queue at the top of the panel: how many run at once, and every session in the order it runs in.
// Switched off it shows the order it would run in, from the same function that turning it on uses.
import type { Beat } from './beat'
import { figure, SPIRITS, type Look, type Mood } from './figures'
import { planned, type Line, type LinePress, type Place } from './line'
import { clock } from './words'

const nth = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`
/** What a waiting card says of itself. */
export const waitWords = (spot: number) => (spot > 0 ? `In the queue, ${spot === 1 ? 'next' : nth(spot) + ' in line'}. It starts by itself and uses nothing until then.` : 'In the queue. It starts by itself and uses nothing until then.')

/** What the panel knows of a session: its figure, and how long it still needs. */
export type Seen = { b: Beat; kind: number; mood: Mood; pct: number; ms?: number }
export type Row = { id: string; title: string; state: Place['state']; no?: string; /** From now, when it gets its place. */ from?: number; ms?: number }

/** The row in its order, with the time each one gets its turn. A session of unknown length leaves those after it without a time. */
export function rowsOf(l: Line | undefined, seen: Seen[]): Row[] {
  const by = new Map(seen.map(s => [s.b.id, s]))
  const list: Row[] = (l?.isOn ? l.list : planned(l, seen.map(s => s.b), 0)).map(p => ({ id: p.id, title: by.get(p.id)?.b.title ?? p.title, state: p.state, no: p.no, ms: by.get(p.id)?.ms }))
  const free: (number | undefined)[] = list.filter(r => r.state === 'run' || r.state === 'stop').map(r => (r.state === 'stop' ? 0 : r.ms))
  while (free.length < (l?.most ?? 1)) free.push(0)
  for (const r of list) {
    if (r.state === 'run') r.from = 0
    if (r.state !== 'wait' && r.state !== 'stop') continue
    const known = free.filter((x): x is number => x !== undefined)
    if (known.length === 0) continue
    const at = Math.min(...known)
    // One whose end is not known may end sooner than all the others: then no time can be told.
    if (known.length === free.length) r.from = at
    free[free.indexOf(at)] = r.ms === undefined || r.from === undefined ? undefined : at + r.ms
  }
  return list
}

const toggle = (isOn: boolean, look: Look) => {
  const back = isOn ? (look === 'dark' ? '#4FDDA0' : '#0E7A4B') : look === 'dark' ? '#3A405E' : '#C3C8D8'
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 52 30" width="52" height="30"><rect x="1" y="1" width="50" height="28" rx="14" fill="${back}"/><circle cx="${isOn ? 37 : 15}" cy="15" r="11" fill="#FFFFFF"/></svg>`
}
const arrow = (isUp: boolean, color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" width="20" height="20"><path d="${isUp ? 'M10 16V4.5M4.8 9.6L10 4.4L15.2 9.6' : 'M10 4V15.5M4.8 10.4L10 15.6L15.2 10.4'}" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`

const MOST = 20
/** `kit`: the building blocks and colours of view.ts. */
export function lineBox(l: Line | undefined, seen: Seen[], press: (p: LinePress) => void, kit: any) {
  const { Box, Button, Svg, T, row, col, c, now, isNarrow } = kit
  const look: Look = kit.look
  const isOn = l?.isOn === true
  const most = l?.most ?? 1
  const list = rowsOf(l, seen)
  const by = new Map(seen.map(s => [s.b.id, s]))
  const grow = (children: any[], p = {}) => Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: children.filter(Boolean), ...p })
  const fixed = (children: any[], p = {}) => Box({ flexShrink: 0, flexDirection: 'row', columnGap: 'xs', alignItems: 'center', children: children.filter(Boolean), ...p })
  const key = (id: string, label: string, mark: any, onPress: (() => void) | undefined, back = c.lift, paddingX = 'sm') =>
    Button({ key: id, label, plain: true, onPress: onPress ?? (() => {}), children: [Box({ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', backgroundColor: back, borderStyle: 'round', borderColor: onPress ? c.line : back, paddingX, paddingY: 'xs', children: [mark] })] })
  const sign = (text: string, color = c.text) => T(text, { color, size: 'body', weight: 'bold' })

  const n = (...s: Place['state'][]) => list.filter(p => s.includes(p.state)).length
  const words = !isOn
    ? list.length > 1 ? 'Off: they run side by side. Turned on, they run in this order.' : 'Off. Turned on, sessions run one after another.'
    : [`${n('run', 'stop')} running`, `${n('wait')} waiting`, n('away') ? `${n('away')} set aside` : '', l!.isTrial ? 'test sessions only' : ''].filter(Boolean).join(', ')
  const head = row([
    grow([T('Queue', { color: c.text, size: 'heading', weight: 'bold' }), T(words, { size: 'caption', color: c.soft, tabular: true })]),
    Button({ key: 'line', label: isOn ? 'Turn the queue off' : 'Turn the queue on', plain: true, onPress: () => press({ do: isOn ? 'off' : 'on' }), children: [Svg ? fixed([Svg({ source: toggle(isOn, look), alt: '', width: 52, height: 30 }), T(isOn ? 'On' : 'Off', { color: isOn ? c.ok : c.soft, size: 'body', weight: 'bold' })], { columnGap: 'sm' })
      // Without a picture of a switch, a button that says what it does.
      : Box({ flexDirection: 'row', justifyContent: 'center', backgroundColor: c.lift, borderStyle: 'round', borderColor: c.line, paddingX: 'sm', children: [T(isOn ? 'On · turn off' : 'Off · turn on', { color: isOn ? c.ok : c.text, weight: 'bold' })] })] }),
  ])
  const many = row([
    grow([T(most === 1 ? '1 session at a time' : `${most} sessions at a time`, { color: c.text, size: 'footnote', weight: 'semibold', tabular: true })]),
    fixed([key('line-less', 'One fewer at a time', sign('−', most > 1 ? c.text : c.faint), () => press(most > 1 ? { do: 'less' } : { do: 'less', isEnd: true })), key('line-more', 'One more at a time', sign('+'), () => press({ do: 'more' }))]),
  ])

  const waits = list.filter(r => r.state === 'wait')
  const says = (r: Row) => {
    const at = r.from !== undefined && r.from > 0 ? clock(now + r.from) : ''
    const end = r.from !== undefined && r.ms !== undefined && r.ms > 0 ? clock(now + r.from + r.ms) : ''
    if (r.state === 'away') return isOn || r.no ? (r.no ?? 'Paused') : by.get(r.id)?.mood === 'ask' ? 'Waits for you' : 'Paused'
    if (r.state === 'run') return `${isOn ? 'Running' : 'Runs first'}${end ? (isNarrow ? `, to ${end}` : `, done around ${end}`) : ''}`
    if (r.state === 'stop') return isNarrow ? 'Stopping' : 'Stopping, then waits for its turn'
    if (r === waits[0]) return at ? (isNarrow ? `Next, ${at}` : `Next, starts around ${at}`) : 'Next'
    return at ? (isNarrow ? `From ${at}` : `Starts around ${at}`) : isOn ? 'Waiting' : 'After that'
  }
  const step = (r: Row, i: number, isUp: boolean) => {
    const can = isUp ? i > 0 : i < list.length - 1
    const mark = Svg ? Svg({ source: arrow(isUp, can ? c.text : c.line), alt: '', width: 22, height: 22 }) : sign(isUp ? '↑' : '↓', can ? c.text : c.faint)
    return key(`line-${isUp ? 'up' : 'down'}-${r.id}`, `Move ${r.title} ${isUp ? 'up' : 'down'}`, mark, () => press({ do: isUp ? 'up' : 'down', id: r.id, ...(can ? {} : { isEnd: true as const }) }), c.card, isNarrow ? 'sm' : 'md')
  }
  const rows = list.slice(0, MOST).map((r, i) => {
    const s = by.get(r.id)
    const isRun = r.state === 'run'
    const color = s ? (look === 'dark' ? SPIRITS[s.kind]!.b : SPIRITS[s.kind]!.c) : c.faint
    return Box({
      key: `line-row-${r.id}`, flexDirection: 'row', alignItems: 'center', columnGap: 'sm', backgroundColor: c.lift, borderStyle: 'round', borderColor: isRun ? color : c.lift, paddingX: 'sm', paddingY: 'xs',
      children: [
        fixed([T(String(i + 1), { color: isRun ? color : c.soft, size: 'heading', weight: 'bold', tabular: true }), Svg && s && !isNarrow && Svg({ source: figure(s.kind, isRun ? 'work' : r.state === 'away' ? s.mood : 'hold', s.pct, look, 34), alt: '', width: 34, height: 34 })], { columnGap: 'sm' }),
        grow([T(r.title, { color: c.text, size: 'footnote', weight: 'semibold', wrap: 'truncate' }), T(says(r), { size: 'caption', color: isRun ? color : r.state === 'away' ? c.ask : c.soft, wrap: 'truncate', tabular: true })]),
        list.length > 1 && fixed([step(r, i, true), step(r, i, false)]),
      ].filter(Boolean),
    })
  })
  return col([
    head,
    many,
    rows.length > 0 && col(rows, { rowGap: 'xs' }),
    list.length > MOST && T(`and ${list.length - MOST} more`, { size: 'caption', color: c.faint }),
  ].filter(Boolean), { rowGap: 'sm', backgroundColor: c.card, borderStyle: 'round', borderColor: isOn ? c.ok : c.line, paddingX: 'md', paddingY: 'sm' })
}
