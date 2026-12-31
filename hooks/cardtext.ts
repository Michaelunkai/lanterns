// The texts on a session's card. Up to a wide panel they are the app's own text. On a very wide one, where
// the app's largest letters are still small, they are drawn, in lines that fit the card.
import { breadth, wrapped } from './letters'

/** From this many columns on, the letters on the cards are drawn. */
export const VERY_WIDE = 160
export const cardSize = (columns: number): number => Math.max(22, Math.min(36, Math.round(columns / 13)))
/** The room inside one of the two cards that stand side by side: what the paddings and the gap leave. */
export const cardRoom = (columns: number): number => Math.floor(columns * 4) - 56

type Kit = { Svg?: any; T: (text: string, p?: Record<string, unknown>) => any; c: Record<string, string>; columns: number }
/** `room` is the width for the text; without it the text takes one line as wide as it is. `end` sets it against the right edge, `mid` in the middle. */
export function cardText({ Svg, T, c, columns }: Kit) {
  const isDrawn = Svg !== undefined && columns >= VERY_WIDE, size = cardSize(columns)
  const sizeOf = (p: Record<string, unknown>) => (p.size === 'body' || p.size === 'heading' ? Math.round(size * 1.15) : size)
  return {
    isDrawn, size,
    /** How wide these lines are, the widest of them. */
    breadthOf: (texts: (string | false | undefined)[], p: Record<string, unknown> = {}) => Math.max(0, ...texts.map(t => (t ? breadth(t, sizeOf(p)) : 0))),
    L(text: string, { room, end, mid, ...p }: Record<string, unknown> & { room?: number; end?: boolean; mid?: boolean } = {}): any {
      if (!isDrawn) return T(text, p)
      const px = sizeOf(p), lines = p.wrap ? 1 : Number(p.maxLines ?? 60)
      const weight = ({ medium: 500, semibold: 600, bold: 700 } as Record<string, number>)[String(p.weight)] ?? 400
      const color = String(p.color ?? c.soft)
      return Svg(wrapped(text, { size: px, width: room === undefined ? breadth(text, px, weight) : Math.min(Math.max(80, room), breadth(text, px, weight)), color: color === c.faint ? c.soft! : color, end, mid, weight }, lines))
    },
  }
}
