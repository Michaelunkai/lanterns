// The app keeps your place in the panel as a number of pixels from its top. So whatever grows or shrinks above what
// you look at moves it: a line more in a list up there, and you see what stood higher. Here each part that changes by
// itself keeps the room it has once had: it may fill it or leave some of it empty, and nothing below it moves.

const GAP: Record<string, number> = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 }
const PAD: Record<string, number> = { xs: 6, sm: 8, md: 10, lg: 14, xl: 18 }
const LINE: Record<string, number> = { caption: 16, footnote: 18, body: 20, heading: 24, title: 28 }
const num = (v: unknown, t: Record<string, number>): number => (typeof v === 'number' ? v * 20 : t[String(v)] ?? 0)

/** About how tall it is drawn, in pixels. What counts is how it changes, so a steady error does no harm. */
export function tall(x: any): number {
  if (!x || typeof x !== 'object') return 0
  if (Array.isArray(x)) return x.reduce((s, y) => s + tall(y), 0)
  const p = x.props ?? {}, kids = [x.children ?? p.children ?? []].flat().filter(Boolean)
  if (x.type === 'Svg' || x.type === 'Image') return Number(p.height ?? 0)
  if (x.type === 'Text') return (LINE[String(p.size)] ?? 18) * String(kids.filter((k: unknown) => typeof k === 'string').join('')).split('\n').length
  if (x.type === 'Input') return 34 + 20 * Math.max(0, Number(p.rows ?? 1) - 1)
  // A part that is cut is as tall as its cut, whatever stands in it.
  if (typeof p.height === 'number' && p.overflow === 'hidden') return p.height * ROW
  const own = 2 * num(p.paddingY ?? p.padding, PAD) + (p.borderStyle ? 2 : 0)
  if (kids.length === 0) return x.type === 'Button' ? 32 : own
  const all = kids.map(tall)
  if (p.flexDirection === 'row' || x.type === 'Button') return own + Math.max(...all)
  return own + all.reduce((a: number, b: number) => a + b, 0) + num(p.rowGap ?? p.gap, GAP) * (kids.length - 1)
}

/** What each part has needed: `max`, and when it last needed all of it. */
export type Rooms = { /** You are scrolled down and have pressed nothing just now. */ isDown: boolean; by: Map<string, { max: number; at: number }> }
export const newRooms = (): Rooms => ({ isDown: false, by: new Map() })
/** Room that nothing has filled for this long is given back. */
export const IDLE = 15 * 60_000

/** One row of a box's height in the app, in pixels. */
export const ROW = 18.2
/**
 * How a part of this height is to stand: `left` pixels empty under it, or cut at `cut` pixels. It never gets shorter by
 * itself, and while you are scrolled down it does not get taller either: what is more waits until you are back at the
 * top or press something.
 */
export function spare(r: Rooms, key: string, height: number, now: number, ahead = 0): { left: number; cut?: number } {
  const was = r.by.get(key)
  if (r.isDown && (was ? height > was.max + 1 : height > 0 && key.startsWith('~'))) return { left: 0, cut: was?.max ?? 0 }
  if (!was || height > was.max || (now - was.at > IDLE && !r.isDown)) {
    // Room in advance, so that the next line does not move everything again.
    const max = height > 0 ? height + ahead : 0
    r.by.set(key, { max, at: now })
    if (r.by.size > 600) r.by.delete(r.by.keys().next().value!)
    return { left: Math.round(max - height) }
  }
  if (height === was.max) was.at = now
  return { left: Math.round(was.max - height) }
}
