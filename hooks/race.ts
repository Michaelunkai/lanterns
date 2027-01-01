// Who finishes when: every session on a line of its own, from 0 to 100 percent. Its figure stands on the line
// where its work stands, with the figure in percent beside it, and the time it should be done at the end.
// The line is made of boxes that share the free room, so it fits any width without a guess at it.
import { BODY, EXTRA, face, SHAPES, SPIRITS, TONE, type Look, type Mood } from './figures'
import type { Left } from './due'
import { breadth, letters } from './letters'
import { grewBy, inWords } from './percent'
import { clockBy, left } from './words'

export type Runner = { id: string; title: string; kind: number; mood: Mood; pct: number; time: Left; /** The minutes as the card rounds them. */ shown: number; done: number; total: number }

/** The lantern alone, without its ring. It bobs only where the system does not ask for less motion. */
export function runner(kind: number, mood: Mood, look: Look, size: number): string {
  const k = kind % SHAPES
  const s = SPIRITS[kind % SPIRITS.length]!
  const still = (t: string) => t.replace(/<animate[^>]*\/>/g, '')
  const [behind, front] = EXTRA(k, s)
  const glow = mood === 'ask' ? TONE.ask : mood === 'hold' ? TONE.hold : s.b
  const badge = mood === 'ask'
    ? `<circle cx="54" cy="12" r="9" fill="${TONE.ask}"/><path d="M54 7V12.6" stroke="#3A2300" stroke-width="2.8" stroke-linecap="round"/><circle cx="54" cy="16.6" r="1.6" fill="#3A2300"/>`
    : mood === 'hold' ? `<circle cx="54" cy="52" r="9" fill="${TONE.hold}"/><path d="M51.4 48.6V55.4M56.6 48.6V55.4" stroke="#10164A" stroke-width="2.6" stroke-linecap="round"/>` : ''
  const move = mood === 'work' ? `<style>@media (prefers-reduced-motion:no-preference){.b{animation:b ${(2.2 + k * 0.13).toFixed(2)}s ease-in-out infinite}@keyframes b{50%{transform:translateY(-3px)}}}</style>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 68 68" width="${size}" height="${size}">${move}<defs><radialGradient id="g" cx=".38" cy=".25" r=".85"><stop offset="0" stop-color="${s.a}"/><stop offset=".5" stop-color="${s.b}"/><stop offset="1" stop-color="${s.c}"/></radialGradient><radialGradient id="h"><stop offset=".3" stop-color="${glow}" stop-opacity="${look === 'dark' ? 0.55 : 0.4}"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient></defs><circle cx="32" cy="34" r="32" fill="url(#h)"/><g class="b">${still(behind)}<path d="${BODY[k]}" fill="url(#g)"/>${still(front)}${still(face(k, s, mood))}</g>${badge}</svg>`
}
const flag = (color: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 22" width="18" height="22"><path d="M3 2V20.5" stroke="${color}" stroke-width="2" stroke-linecap="round"/><path d="M4 3H16L13 7.5L16 12H4Z" fill="${color}"/></svg>`

/** Whether a line moves so fast that one look a second would show it jump. */
let isFast = false
export const isQuick = () => isFast

type Kit = { Box: any; Svg?: any; T: (text: string, p?: Record<string, unknown>) => any; c: Record<string, string>; look: Look; columns: number; now: number }
export function race(list: Runner[], { Box, Svg, T, c, look, columns, now }: Kit): any {
  isFast = list.some(r => r.mood === 'work' && r.pct < 0.99 && r.time.total < 120_000 * (1 - r.pct))
  if (list.length === 0) return undefined
  const isNarrow = columns < 44
  // From here on the name, the line and the time stand side by side, and everything grows with the panel.
  const isWide = columns >= 160
  const em = isWide ? Math.max(24, Math.min(52, Math.round(columns / 8))) : isNarrow ? 18 : 22
  const row = (children: any[], p: Record<string, unknown> = {}) => Box({ flexDirection: 'row', alignItems: 'center', columnGap: 'sm', ...p, children: children.filter(Boolean) })
  const bar = (grow: number, backgroundColor: string, borderColor: string, key: string) => Box({ key, flexGrow: Math.max(0.01, grow), flexShrink: 1, minWidth: 0, paddingY: isWide ? 'sm' : 'xs', backgroundColor, borderStyle: 'round', borderColor, children: [] })
  /** Large letters where the app can draw them, else its own largest text. */
  const big = (text: string, size: number, width: number, color: string, end = false, weight = 700) => Box({ flexShrink: 0, children: [Svg ? Svg(letters(text, { size, width, color, end, weight })) : T(text, { size: 'heading', weight: 'bold', color, tabular: true, wrap: 'truncate-end' })] })
  const isMoving = (r: Runner) => r.mood === 'work' || r.mood === 'plain'
  // Soonest first. Those that stand still until you do something have no time of day, so they come after.
  const lanes = [...list].sort((x, y) => Number(isMoving(y)) - Number(isMoving(x)) || x.time.total - y.time.total)
  const whenOf = (r: Runner) => {
    const at = clockBy(now + r.time.total, now)
    return r.mood === 'ask' ? 'Needs you' : r.mood === 'hold' ? 'Paused' : r.time.total <= 0 ? 'Finishing' : r.time.isHeld ? `after ${at}` : at
  }
  // The same room on every line, so the lines start and end at the same place and can be compared.
  const pctSize = Math.round(em * 1.2), pctRoom = breadth('99%', pctSize)
  const whenRoom = Math.max(...lanes.map(r => breadth(whenOf(r), em)))
  const nameRoom = Math.round(columns * 8 * 0.27)
  // A long name gets somewhat smaller letters before it is cut, but none under the app's own title size.
  const sized = (t: string, size: number, least: number) => Math.max(least, Math.min(size, Math.floor((size * nameRoom) / Math.max(1, breadth(t, size)))))
  const nameSize = (t: string) => sized(t, em, 21), moreSize = (t: string) => sized(t, Math.max(21, Math.round(em * 0.75)), 17)
  const lane = (r: Runner) => {
    const s = SPIRITS[r.kind % SPIRITS.length]!
    const color = r.mood === 'ask' ? TONE.ask : r.mood === 'hold' ? TONE.hold : s.b
    const rest = r.time.total <= 0 ? '' : `${left(r.shown)} left`
    const steps = r.total > 0 ? `${r.done} of ${r.total} steps done` : ''
    const end = big(whenOf(r), em, whenRoom, (r.mood === 'ask' ? c.ask : r.mood === 'hold' ? c.hold : c.text)!, true)
    const grew = grewBy(r.id, now)
    const about = [rest, steps, grew ? `${grew} ${grew === 1 ? 'step' : 'steps'} added` : ''].filter(Boolean).join(' · ')
    const more = isWide ? big(about, moreSize(about), nameRoom, c.text!, false, 500) : T(about, { size: isNarrow ? 'footnote' : 'body', color: c.text, tabular: true, maxLines: 2 })
    const size = isWide ? Math.round(em * 2.5) : isNarrow ? 40 : 52
    const line = row([
      bar(r.pct * 100, color, color, 'gone'),
      Svg ? Box({ flexShrink: 0, children: [Svg({ source: runner(r.kind, r.mood, look, size), alt: `${r.title}: ${inWords(r.pct)} done, ${rest || 'finishing'}`, width: size, height: size })] }) : T('◉', { color }),
      big(inWords(r.pct), pctSize, pctRoom, c.text!),
      bar((1 - r.pct) * 100, c.line!, look === 'dark' ? c.faint! : c.line!, 'ahead'),
      Svg && Box({ flexShrink: 0, children: [Svg({ source: flag(c.soft!), alt: '', width: Math.round(em * 0.8), height: em })] }),
    ], { columnGap: isNarrow ? 'xs' : 'sm' })
    if (isWide) return row([
      Box({ width: Math.ceil(nameRoom / 8), flexShrink: 0, minWidth: 0, flexDirection: 'column', children: [big(r.title, nameSize(r.title), nameRoom, c.text!), more] }),
      Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: [line] }),
      end,
    ], { key: `lane-${r.id}`, columnGap: 'lg' })
    return Box({
      key: `lane-${r.id}`, flexDirection: 'column', rowGap: 'xs',
      children: [
        row([
          Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: [T(r.title, { size: isNarrow ? 'body' : 'heading', weight: 'semibold', color: c.text, maxLines: 2 })] }),
          end,
        ]),
        line, more,
      ],
    })
  }
  const title = 'Who finishes when'
  return Box({
    key: 'race', flexDirection: 'column', backgroundColor: c.card, borderStyle: 'round', borderColor: c.line, paddingX: isWide ? 'lg' : 'md', paddingY: 'md', rowGap: 'md',
    children: [isWide ? big(title, em, breadth(title, em), c.text!) : T(title, { size: 'heading', weight: 'bold', color: c.text }), ...lanes.map(lane)],
  })
}
