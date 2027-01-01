// Tokens and money. Tokens are added up from each reply as it comes in, helpers included. Money is the figure
// the app itself keeps for the session (its own estimate, as /cost shows it): no price list of our own.
import type { Beat } from './beat'
import { ageWords, OLD_LIMIT, safe } from './trust'
import { clock } from './words'

export type Spent = {
  /** New input tokens, those written to the cache included. */
  in: number
  out: number
  /** Tokens read back from the cache. */
  cached: number
  /** Replies counted, and when counting began and last happened. */
  n: number
  since: number
  at: number
  /** US dollars so far, as the app estimates it for this session. */
  usd?: number
  usdAt?: number
  /** A model without a known price is in it, so it is rough. */
  isRough?: boolean
}

const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : 0)
const none = (now: number): Spent => ({ in: 0, out: 0, cached: 0, n: 0, since: now, at: now })

/** One reply's usage on top. A reply that says nothing about tokens changes nothing. */
export function spend(s: Spent | undefined, u: any, now: number): Spent | undefined {
  if (!u || (typeof u.input_tokens !== 'number' && typeof u.output_tokens !== 'number')) return s
  const o = s ?? none(now)
  return { ...o, in: o.in + num(u.input_tokens) + num(u.cache_creation_input_tokens), out: o.out + num(u.output_tokens), cached: o.cached + num(u.cache_read_input_tokens), n: o.n + 1, at: now }
}
/** The app's running total of the cost: it replaces the one before, it is never added. */
export function priced(s: Spent | undefined, cost: any, now: number): Spent | undefined {
  if (typeof cost?.usd !== 'number' || !Number.isFinite(cost.usd)) return s
  return { ...(s ?? none(now)), usd: cost.usd, usdAt: now, ...(cost.hasUnknownPrice ? { isRough: true } : {}) }
}

export const tokens = (n: number) => (n < 1000 ? String(Math.round(n)) : n < 999_500 ? `${Math.round(n / 1000)}k` : `${(n / 1_000_000).toFixed(1)}M`)
export const money = (usd: number) => (usd > 0 && usd < 0.01 ? 'under $0.01' : `$${usd.toFixed(2)}`)
const words = (s: { in: number; out: number; cached: number }) => `${tokens(s.in)} in, ${tokens(s.out)} out, ${tokens(s.cached)} read from cache`

export function spentWords(s: Spent | undefined): string {
  if (!s) return 'Tokens and cost: not known for this session yet'
  const count = s.n ? `Tokens since ${clock(s.since)}: ${words(s)}` : 'Tokens: none counted yet'
  return `${count}. ${s.usd === undefined ? 'Cost not known' : `Cost of the whole session: about ${money(s.usd)}${s.isRough ? ', rough' : ''}${s.usdAt === undefined ? '' : `, as of ${clock(s.usdAt)}`}`}`
}

export function totals(beats: Pick<Beat, 'spent'>[]) {
  const t = { in: 0, out: 0, cached: 0, usd: 0, counted: 0, priced: 0, all: beats.length, isRough: false }
  for (const { spent: s } of beats) {
    if (!s) continue
    if (s.n) { t.in += s.in; t.out += s.out; t.cached += s.cached; t.counted++ }
    if (s.usd !== undefined) { t.usd += s.usd; t.priced++; t.isRough ||= s.isRough === true }
  }
  return t
}
/** The one line at the top: all the sessions on the panel, and the week's limit with its reset. */
export function totalWords(beats: Pick<Beat, 'spent'>[], limits: { kind: string; pct: number; resets?: number; at: number }[], now: number): string {
  const t = totals(beats)
  const parts: string[] = []
  if (t.counted || t.priced) {
    const of = (n: number) => (n === t.all ? '' : ` (${n} of ${t.all} sessions)`)
    if (t.counted) parts.push(`All sessions here: ${words(t)}${of(t.counted)}`)
    if (t.priced) {
      const cost = `about ${money(t.usd)}${t.isRough ? ', rough' : ''}${of(t.priced)}`
      parts.push(t.counted ? `${parts.pop()}, ${cost}` : `All sessions here: ${cost}`)
    }
  }
  const week = limits.find(l => l.kind === 'seven_day')
  if (week) {
    const isAnew = week.resets !== undefined && week.resets <= now
    const d = week.resets === undefined ? undefined : new Date(week.resets)
    const reset = d && !isAnew ? `, resets ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]} ${clock(week.resets!)}` : ''
    const age = now - week.at
    parts.push(isAnew ? 'the week began anew, new figure with the next reply' : `${Math.round(week.pct)}% of this week used${reset}${age > OLD_LIMIT ? `, ${ageWords(age)} old` : ''}`)
  }
  const text = parts.join('. ')
  return text && text[0]!.toUpperCase() + text.slice(1)
}

type Kit = { T: (text: string, p?: Record<string, unknown>) => any; c: { faint: string; soft: string } }

export const spentCard = safe((k: Kit, b: Beat) => k.T(spentWords(b.spent), { size: 'caption', color: k.c.faint, tabular: true }))
export const spentTop = safe(spentTopOf)
function spentTopOf(k: Kit, beats: Beat[], limits: { kind: string; pct: number; resets?: number; at: number }[], now: number) {
  const text = totalWords(beats, limits, now)
  return text ? k.T(text, { size: 'caption', color: k.c.soft, tabular: true }) : undefined
}
