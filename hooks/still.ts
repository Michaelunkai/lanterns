// The panel must not get shorter for a moment and long again: the app then puts the view back at the top, which is
// the jump you see while scrolling. So a drawing that has lost cards is held back for a short while, unless you
// yourself did something that takes cards away.

export type Held = { tree: unknown; n: number; at: number; sig: string }

/** How many sessions a drawing shows: their cards and their one-line rows. */
export function cardsIn(tree: unknown): number {
  let n = 0
  const walk = (x: any): void => {
    const k = x?.props?.key ?? x?.key
    if (typeof k === 'string' && /^box-/.test(k)) n++
    const kids = Array.isArray(x?.children) ? x.children : Array.isArray(x?.props?.children) ? x.props.children : []
    for (const y of kids) walk(y)
  }
  walk(tree)
  return n
}

/** For how long a card that is gone is still drawn, in case it is only the records that blinked. */
export const HOLD = 2500

/**
 * What to draw now. `sig` names what you did yourself (a card opened, an archive under way, the panel's width): when
 * it changes, the new drawing is taken at once. Otherwise a drawing with fewer cards waits HOLD ms behind the last one.
 */
export function still(held: Held | undefined, tree: unknown, now: number, sig: string): { draw: unknown; held: Held } {
  const n = cardsIn(tree)
  if (held && sig === held.sig && n < held.n && now - held.at < HOLD) return { draw: held.tree, held }
  return { draw: tree, held: { tree, n, at: now, sig } }
}
