// Who finishes when: every session on a line of its own, from 0 to 100 percent. Its figure stands on the line
// where its work stands, with the figure in percent beside it, and the time it should be done at the end.
// The line is made of boxes that share the free room, so it fits any width without a guess at it.
import { BODY, EXTRA, face, SPIRITS, TONE, type Look, type Mood } from './figures'
import type { Left } from './due'
import { inWords } from './percent'
import { clock, left } from './words'

export type Runner = { id: string; title: string; kind: number; mood: Mood; pct: number; time: Left; /** The minutes as the card rounds them. */ shown: number; done: number; total: number }

/** The lantern alone, without its ring. It bobs only where the system does not ask for less motion. */
export function runner(kind: number, mood: Mood, look: Look, size: number): string {
  const k = kind % SPIRITS.length
  const s = SPIRITS[k]!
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

type Kit = { Box: any; Svg?: any; T: (text: string, p?: Record<string, unknown>) => any; c: Record<string, string>; look: Look; isNarrow: boolean; isWide: boolean; now: number }
export function race(list: Runner[], { Box, Svg, T, c, look, isNarrow, isWide, now }: Kit): any {
  isFast = list.some(r => r.mood === 'work' && r.pct < 0.99 && r.time.total < 120_000 * (1 - r.pct))
  if (list.length === 0) return undefined
  const row = (children: any[], p: Record<string, unknown> = {}) => Box({ flexDirection: 'row', alignItems: 'center', columnGap: 'sm', ...p, children: children.filter(Boolean) })
  const bar = (grow: number, backgroundColor: string, key: string) => Box({ key, flexGrow: Math.max(0.01, grow), flexShrink: 1, minWidth: 0, paddingY: 'xs', backgroundColor, borderStyle: 'round', borderColor: backgroundColor, children: [] })
  const isMoving = (r: Runner) => r.mood === 'work' || r.mood === 'plain'
  // Soonest first. Those that stand still until you do something have no time of day, so they come after.
  const lanes = [...list].sort((x, y) => Number(isMoving(y)) - Number(isMoving(x)) || x.time.total - y.time.total)
  const lane = (r: Runner) => {
    const s = SPIRITS[r.kind % SPIRITS.length]!
    const color = r.mood === 'ask' ? TONE.ask : r.mood === 'hold' ? TONE.hold : s.b
    const at = clock(now + r.time.total)
    const when = r.mood === 'ask' ? 'Needs you' : r.mood === 'hold' ? 'Paused' : r.time.total <= 0 ? 'Finishing' : r.time.isHeld ? `after ${at}` : at
    const rest = r.time.total <= 0 ? '' : `${left(r.shown)} left`
    const steps = r.total > 0 ? `${r.done} of ${r.total} steps done` : ''
    const end = T(when, { size: 'body', weight: 'bold', tabular: true, color: r.mood === 'ask' ? c.ask : r.mood === 'hold' ? c.hold : c.text, wrap: 'truncate-end' })
    const more = T([rest, steps].filter(Boolean).join(' · '), { size: isNarrow ? 'caption' : 'footnote', color: c.soft, tabular: true, wrap: 'truncate-end' })
    const size = isNarrow ? 38 : 48
    const name = T(r.title, { size: isNarrow ? 'footnote' : 'body', weight: 'semibold', color: c.text, wrap: 'truncate-end' })
    const line = row([
      bar(r.pct * 100, color, 'gone'),
      Svg ? Box({ flexShrink: 0, children: [Svg({ source: runner(r.kind, r.mood, look, size), alt: `${r.title}: ${inWords(r.pct)} done, ${rest || 'finishing'}`, width: size, height: size })] }) : T('◉', { color }),
      Box({ flexShrink: 0, children: [T(inWords(r.pct), { size: isNarrow ? 'body' : 'heading', weight: 'bold', color: c.text, tabular: true })] }),
      bar((1 - r.pct) * 100, c.line!, 'ahead'),
      Svg && Box({ flexShrink: 0, children: [Svg({ source: flag(c.faint!), alt: '', width: 14, height: 17 })] }),
    ], { columnGap: isNarrow ? 'xs' : 'sm' })
    // Wide enough, the name, the line and the time stand side by side, in columns that line up.
    if (isWide) return row([
      Box({ width: '24%', flexShrink: 0, minWidth: 0, flexDirection: 'column', children: [name, more] }),
      Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: [line] }),
      Box({ width: 15, flexShrink: 0, flexDirection: 'column', alignItems: 'flex-end', children: [end] }),
    ], { key: `lane-${r.id}`, columnGap: 'md' })
    return Box({
      key: `lane-${r.id}`, flexDirection: 'column', rowGap: isNarrow ? 'xs' : 0,
      children: [
        row([
          Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: [name] }),
          Box({ flexShrink: 0, children: [end] }),
        ]),
        !isNarrow && more, line, isNarrow && more,
      ].filter(Boolean),
    })
  }
  return Box({
    key: 'race', flexDirection: 'column', backgroundColor: c.card, borderStyle: 'round', borderColor: c.line, paddingX: 'md', paddingY: 'md', rowGap: isWide ? 'sm' : 'md',
    children: [T('Who finishes when', { size: isNarrow ? 'body' : 'heading', weight: 'bold', color: c.text }), ...lanes.map(lane)],
  })
}
