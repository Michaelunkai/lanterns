// Nothing on a card is shown as fresh when it is not. Every figure says where it comes from and how old it is,
// and one that missed its normal refresh is marked old.
import type { Beat } from './beat'
import type { Basis } from './estimate'
import type { Due } from './due'

/** A session says it is alive every 20 seconds: past a minute without it, its figures are old. */
export const OLD = 60_000
/** The app is asked for your limits at least once a minute while a panel is open. */
export const OLD_LIMIT = 150_000

export const ageWords = (ms: number) =>
  ms < 60_000 ? `${Math.max(0, Math.floor(ms / 1000))} s` : ms < 3_600_000 ? `${Math.floor(ms / 60_000)} min` : `${Math.floor(ms / 3_600_000)} h`

/** How long this session's figures have stood still, or undefined while they are fresh. A final figure never ages. */
export function staleFor(b: Beat, now: number): number | undefined {
  if (b.state === 'done') return undefined
  // One without the mod writes nothing while it rests: only silence in the middle of work says something.
  if (b.ver === undefined && b.state !== 'work' && b.state !== 'ask') return undefined
  const age = now - (b.heard ?? b.at)
  return age > OLD ? age : undefined
}
/** "3 min old", or nothing while the figures are fresh. */
export const oldWords = (b: Beat, now: number): string => {
  const age = staleFor(b, now)
  return age === undefined ? '' : `${ageWords(age)} old`
}

const FROM: Record<Basis, string> = {
  session: 'the steps this session has finished',
  history: 'work finished before on this computer',
  turns: 'the length of earlier replies',
  tail: 'the closing words still to come',
  guess: 'a common length',
  none: 'nothing measured yet',
}

export type Fact = { figure: string; from: string; at?: number }
/** Where each figure of one card comes from, and when that was last heard. `due` is the clock the card shows. */
export function facts(b: Beat, due: Due | undefined, limits: { kind: string; at: number; src?: string }[] = []): Fact[] {
  const out: Fact[] = []
  const heard = b.heard ?? b.at
  if (b.state === 'done') out.push({ figure: 'Time taken', from: 'the working clock of this session' })
  else if (due) out.push({ figure: 'Time left', from: `${due.isRough ? 'a first guess from ' : 'worked out from '}${FROM[due.basis]}`, at: heard })
  const live = b.steps.filter(s => s.status !== 'skip')
  if (live.length) out.push({ figure: 'Percent', from: `${live.filter(s => s.status === 'done').length} of ${live.length} steps ticked${b.isRead ? " in the session's own file" : ''}`, at: heard })
  else if (due) out.push({ figure: 'Percent', from: 'time used against time left', at: heard })
  if (b.model) out.push({ figure: 'Model', from: b.ver === undefined ? 'what the app says of it' : 'its last request to the model', at: heard })
  if (b.spent?.n) out.push({ figure: 'Tokens', from: 'counted from each reply', at: b.spent.at })
  const week = limits.find(l => l.kind === 'seven_day')
  if (week) out.push({ figure: 'Weekly limit', from: week.src === 'app' ? "the app's own figure" : week.src === 'answer' ? 'the figure sent with a reply' : 'a figure an earlier version saved', at: week.at })
  return out
}
export const factLine = (f: Fact, now: number) => `${f.figure}: ${f.from}${f.at === undefined ? '' : `, ${ageWords(now - f.at)} ago`}`

type Kit = { T: (text: string, p?: Record<string, unknown>) => any; col: (children: any[], p?: Record<string, unknown>) => any; c: { faint: string; slow: string } }

/** The sources of one open card. */
/** A component that fails leaves its lines out, never the panel. */
export const safe = <A extends unknown[], R>(f: (...a: A) => R) => (...a: A): R | undefined => { try { return f(...a) } catch { return undefined } }

function trustBoxOf(k: Kit, b: Beat, due: Due | undefined, limits: { kind: string; at: number; src?: string }[], now: number) {
  const list = facts(b, due, limits)
  if (!list.length) return undefined
  return k.col(list.map(f => {
    const isOld = f.at !== undefined && staleFor(b, now) !== undefined && f.figure !== 'Weekly limit' ? true : f.figure === 'Weekly limit' && now - f.at! > OLD_LIMIT
    return k.T(`${factLine(f, now)}${isOld ? ', old' : ''}`, { size: 'caption', color: isOld ? k.c.slow : k.c.faint })
  }), { key: `trust-${b.id}` })
}
export const trustBox = safe(trustBoxOf)
