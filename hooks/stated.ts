// Lengths a step states itself, such as "sleep 100" or "watch it for 10 minutes": it cannot take less.
const UNIT: Record<string, number> = { s: 1000, m: 60_000, h: 3_600_000 }
const NUM = String.raw`(\d+(?:\.\d+)?)`
const TIME = String.raw`${NUM}(?:\s*(?:-|to|–)\s*\d+(?:\.\d+)?)?[\s-]*(s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?)\b`
const SLEEP = new RegExp(String.raw`\bsleep(?:s|ing)?\s+(?:for\s+)?${NUM}(?:\s*(s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?)\b)?`, 'gi')
const LASTS = new RegExp(String.raw`\b(?:wait|watch|run|soak|idle|pause|hold|observe|monitor|record|play|let)(?:s|ing|es)?\b([^.;\d]{0,30}?)\b${TIME}`, 'gi')
const LONG = new RegExp(String.raw`\b${TIME}\s+(?:soak|wait|sleep|pause|run|watch)\b`, 'gi')
/** Words that make a time a limit or a rhythm, not a length. */
const LIMIT = /\b(under|within|below|less|max|maximum|at most|limit|timeout|every|each|after|before|until|per|than|older|last|by)\b/i
const ms = (n: string, unit: string | undefined) => Number(n) * UNIT[(unit ?? 's')[0]!.toLowerCase()]!

export function statedIn(text: string): number {
  // Several sleeps follow each other; of other lengths the longest counts.
  let sleeps = 0
  for (const m of text.matchAll(SLEEP)) sleeps += ms(m[1]!, m[2])
  let best = 0
  for (const m of text.matchAll(LASTS)) if (!LIMIT.test(m[1]!)) best = Math.max(best, ms(m[2]!, m[3]))
  for (const m of text.matchAll(LONG)) if (!LIMIT.test(text.slice(Math.max(0, m.index - 12), m.index))) best = Math.max(best, ms(m[1]!, m[2]))
  const out = Math.max(sleeps, best)
  return out >= 1000 && out <= 24 * UNIT.h! ? out : 0
}
/** No step is put at less than this: steps ticked seconds apart would teach that steps take seconds. */
const LEAST = 45_000
/** The least an open step still needs, less what it has run: the length it states, or six tenths of the session's own guess. */
export const leastOf = (s: { text: string; status: string; a?: number; h?: number }, now: number): number =>
  Math.max(0, Math.max(LEAST, statedIn(s.text), 0.6 * (s.h ?? 0)) - (s.status === 'now' && s.a !== undefined ? Math.max(0, now - s.a) : 0))
