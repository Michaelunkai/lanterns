// What you have folded, opened and typed in the search box. It lives in memory, so a press shows at once; only the
// folds that last go to the store, together and a moment later. Plain data and plain functions.
import { newRooms, type Rooms } from './tall'
import { newPlaces, type Places } from './groups'
import type { View } from './stepsview'

/** The session picked at the top of the panel, the order its buttons first came in, and the last demand sent there. */
export type Quick = { pick: string; name: string; order: string[]; said?: { spot: string; at: number }; n: number }

export type Nav = {
  /** Your own choice for a part that folds, by its key. Nothing here: as it comes. */
  folds: Map<string, boolean>
  /** The open cards. */
  cards: Set<string>
  /** Which steps each open card shows. */
  views: Map<string, View>
  find: string
  /** Changes when the box is emptied from outside, so that the app draws a new one. */
  findNo: number
  places: Places
  pressedAt: number
  /** The room each part of the panel has needed, see tall.ts. */
  rooms: Rooms
  quick: Quick
  /** The one dropdown that is open, by its key. */
  menu: string
  /** A button that ends work was pressed once: only a second press on that very button, soon after, does it. */
  sure?: { key: string; at: number }
}
export const newNav = (from?: Nav): Nav => ({ folds: new Map(from?.folds), cards: new Set(), views: new Map(), find: '', findNo: 0, places: newPlaces(), pressedAt: 0, quick: { pick: '', name: '', order: [], n: 0 }, rooms: newRooms(), menu: '' })

export const isUnfolded = (n: Nav, key: string, byItself: boolean) => n.folds.get(key) ?? byItself

/** `g:` a group of sessions, `k:` what stands under one session, `box:` the queue and the settings. Groups of steps are forgotten with the panel. */
const LASTS = /^(g|k|box):/
/** So many folds of single sessions are kept, the newest ones. */
const MOST = 60
export type Saved = { v: 1; folds: [string, boolean][] }
export const toSave = (n: Nav): Saved => ({ v: 1, folds: [...n.folds].filter(([k]) => LASTS.test(k)).slice(-MOST) })
export function fromSaved(n: Nav, s: unknown) {
  const list = (s as Saved | undefined)?.folds
  if (Array.isArray(list)) for (const x of list) if (Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'boolean' && !n.folds.has(x[0])) n.folds.set(x[0], x[1])
}

export type NavActs = {
  /** Folds or unfolds one part. */
  fold: (key: string, isOpen: boolean) => void
  find: (text: string) => void
  unfind: () => void
  /** Closes every open card. */
  shutAll: () => void
  view: (id: string, v: View) => void
  /** Brings one element into view. Only ever from a press. */
  show: (key: string) => void
  /** Picks the session the field at the top sends to. */
  choose: (spot: string) => void
  /** A demand has gone from that field. */
  sent: (spot: string, at: number) => void
  /** Opens this dropdown and closes any other; pressed again, or with a choice taken, it closes. */
  menu: (key: string) => void
  sure: (key: string | undefined, at: number) => void
}
export type Hands = { redraw: () => void; /** Writes the lasting folds, some time soon. */ save: () => void; /** Scrolls this session's own panel; absent where the panel is another session's. */ scroll?: (key: string) => void }
export const navActs = (n: Nav, h: Hands): NavActs => ({
  fold: (key, isOpen) => { n.folds.delete(key); n.folds.set(key, isOpen); if (LASTS.test(key)) h.save(); h.redraw() },
  find: text => { const t = text.trim(); if (t !== n.find) { n.find = t; h.redraw() } },
  unfind: () => { n.find = ''; n.findNo++; h.redraw() },
  shutAll: () => { n.cards.clear(); h.redraw() },
  view: (id, v) => { n.views.set(id, v); h.redraw() },
  show: key => { h.redraw(); h.scroll?.(key) },
  choose: spot => { n.quick.pick = spot; n.quick.said = undefined; h.redraw() },
  sent: (spot, at) => { n.quick.pick = spot; n.quick.said = { spot, at }; n.quick.n++; h.redraw() },
  sure: (key, at) => { n.sure = key === undefined ? undefined : { key, at }; h.redraw() },
  menu: key => { n.menu = n.menu === key ? '' : key; h.redraw() },
})
export const toggleCard = (n: Nav, id: string) => { if (!n.cards.delete(id)) n.cards.add(id); return n.cards.has(id) }
