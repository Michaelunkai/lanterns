// How big an added demand is, from its own words: as many steps as it names, each timed like your own
// past steps of that kind. Earlier demands do not count, so a small one is not given their average.
import { estimate, type Learned, type Step } from './estimate'
import { wordSteps } from './plan'

const MIN = 60_000
export const whole = (ms: number) => (ms < 0.75 * MIN ? Math.max(20_000, ms) : Math.round(ms / MIN) * MIN)
/** The share of cases a demand's time should be enough in: the middle, as for every list. */
const SHARE = 0.5
const MOST = 12
const DO = 'add|also|make|fix|test|check|remove|delete|change|write|create|update|build|show|use|put|move|rename|run|find|read|set|turn|open|send|push|commit|verify|prove|document|explain|replace|install|deploy|release'

/** The separate things a demand asks for: its bulleted lines, or else its sentences and what "and" or "then" ties on. */
export function piecesOf(text: string): string[] {
  const lines = wordSteps(text).map(s => s.text)
  if (lines.length > 1) return lines.slice(0, MOST)
  const out = text.slice(0, 4000)
    .split(new RegExp(`\\n+|[.!?;]+\\s+|,?\\s+(?:and|then|also|plus)\\s+(?=(?:then\\s+|also\\s+)?(?:${DO})\\b)`, 'i'))
    .map(s => s.trim()).filter(s => (s.match(/[\p{L}\p{N}]+/gu) ?? []).length >= 2)
  return out.length > 0 ? out.slice(0, MOST) : [text.trim().slice(0, 200) || 'It']
}
const timed = (names: string[], own: Step[], t: number, l: Learned) => {
  const base = Math.max(0, ...own.map(s => s.id)) + 1
  const mine = names.map((text, i): Step => ({ id: base + i, text, status: 'todo' }))
  const e = estimate([...own, ...mine], t, l)
  const q = e.within!(SHARE) / Math.max(1, e.total!.mid)
  return mine.map(s => e.steps[s.id]!.mid * q)
}
/** An added demand starts from work already under way. Until your own steps show how long that takes, it is timed at less than half of a common step. */
const START = 0.8
const early = (l: Learned) => Math.exp(-START * Math.max(0, 1 - l.steps.length / 20))
const sum = (v: number[]) => v.reduce((a, x) => a + x, 0)

/** A figure for the words alone, there the moment you send it. */
export const sizeOf = (text: string, l: Learned, own: Step[] = [], t = 0): number => Math.max(MIN, whole(early(l) * sum(timed(piecesOf(text), own, t, l))))

/**
 * Its planned steps, timed at the session's own pace. A plan names every check and look-around of its own,
 * so many steps for few words are finer steps, not more work: plan and words each have half a say.
 */
export function sizePlan(text: string | undefined, names: string[], own: Step[], t: number, l: Learned): { text: string; ms: number }[] {
  const each = timed(names, own, t, l)
  const all = sum(each)
  const words = text === undefined ? all : early(l) * sum(timed(piecesOf(text), own, t, l))
  const k = words < all ? Math.sqrt(words / all) : 1
  return names.map((n, i) => ({ text: n, ms: whole(each[i]! * k) }))
}
