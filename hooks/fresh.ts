// What the panel holds in memory, brought up to date without waiting for the store. Plain functions.
import type { Beat } from './beat'
import type { Demand } from './demand'
import { byAge } from './demand'

/** The records in memory with the newer ones from the sessions' own files in their place, and new sessions added. */
export function fresher(held: Beat[], files: Beat[], now: number): Beat[] {
  const by = new Map(files.filter(b => Array.isArray(b.steps)).map(b => [b.id, b]))
  const out = held.map(b => {
    const f = by.get(b.id)
    by.delete(b.id)
    return f && f.at > b.at ? f : b
  })
  // One not known yet comes in only while it is alive; what is older is weighed when all records are read.
  return [...out, ...[...by.values()].filter(b => now - b.at < 75_000)]
}

/**
 * A reading of all records, against the one held. A record that is missing from it, or older than the one held, is a
 * read that met a write, a refused store or a folder that gave no list: what is held stands while it shows life. One
 * whose id in the app another record now has was taken over by that one.
 */
export function heldOn(held: Beat[], got: Beat[], now: number): Beat[] {
  const live = new Map(held.filter(b => now - b.at <= 75_000).map(b => [b.id, b]))
  const out = got.map(b => {
    const h = live.get(b.id)
    live.delete(b.id)
    return h && h.at > b.at ? h : b
  })
  const lids = new Set(out.map(b => b.lid).filter(Boolean))
  return [...out, ...[...live.values()].filter(b => !b.lid || !lids.has(b.lid))]
}

/** Demands as the store has them, with what your last presses made of some of them. Undefined: taken off. */
export function overlaid(stored: Map<string, Demand[]>, pressed: Map<string, Demand | undefined>): Map<string, Demand[]> {
  if (pressed.size === 0) return stored
  const out = new Map<string, Demand[]>()
  for (const [sid, l] of stored) out.set(sid, l.filter(d => !pressed.has(d.id)))
  for (const d of pressed.values()) if (d) out.set(d.sid, [...(out.get(d.sid) ?? []), d].sort(byAge))
  return out
}
