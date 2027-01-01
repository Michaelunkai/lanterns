// When a session goes on by itself, when it waits, and when it stops. Plain data and plain functions.
import type { Beat } from './beat'
import type { Step } from './estimate'
import { putBack } from './pace'

/** How the last reply ended. Only the session itself writes it, and the next reply clears it. */
export type End = {
  at: number
  /** `stopped`: you pressed Stop or Escape. `cut`: its process ended in the middle. `quiet`: a request never got an answer. */
  why: 'answer' | 'error' | 'refusal' | 'stopped' | 'cut' | 'quiet'
  /** What the server called the error. */
  error?: string
  said?: string
  /** An action you or a rule turned down, with nothing done after it. */
  denied?: string
  /** Background jobs that ended with nobody told. */
  lost?: string[]
}
export type Going = {
  end?: End
  /** Handed over, and the reply it starts has not begun. */
  sent?: number
  /** The present reply was started by this. */
  isOn?: boolean
  /** All goes since you last wrote. */
  n: number
  /** Goes in a row that finished no step. One that did real work counts half. */
  idle: number
  /** Failures in a row. */
  tried: number
  done: number
  open: number
  /** It has read the terms once in this conversation. */
  isTold?: boolean
  /** Sent on while a background job of its own ran, since its last finished step: once, so it never goes in circles. */
  aside?: number
  /** When it was last told to work beside a job, and the jobs that ran then. A finished step does not clear these. */
  asideAt?: number
  asideJobs?: string[]
  /** The last reply finished a step with work behind it: steps are free. */
  ticked?: boolean
  /** It has handed off. Nothing of this mod sends it on again, whatever you write there. Only a press on Go on or Restart lifts it. */
  handed?: boolean
  /** When you last pressed Go on or Restart: a hand-off saved before that holds it back no more. */
  lifted?: number
  /** The last go was one of those beside a running job: a reply that only waits on is then no failure. */
  wasAside?: boolean
  /** Steps were ticked with no action behind them: asked about once. */
  check?: 'due' | 'asked'
  /** Missing from a finished list: it is sent on once to put them back. */
  miss?: string[]
  /** It stands still until you press the button, and why. */
  no?: { why: string; at: number; /** Going round without a finished step: tried another way after a long break, by itself. */ isRound?: boolean }
  rounds?: number
  /** Its question stood unanswered and it was sent on with what needs no answer. */
  asked?: number
  kind?: 'ask' | 'round'
}
/** What it does next, for the card. */
export type Next = { at: number; why: string }

export const fresh = (): Going => ({ n: 0, idle: 0, tried: 0, done: 0, open: 0 })
export const openOf = (l: Step[]) => l.filter(s => s.status === 'now' || s.status === 'todo').length
export const doneOf = (l: Step[]) => l.filter(s => s.status === 'done').length

const MIN = 60_000
/** Long enough for your own message or a demand to go first, and for the last ticks in the step file to be read: 600 was too short for that. */
export const PAUSE = 1200
/** So many goes in a row without a finished step, and it asks for you. */
export const MOST = 2
/** Stands in every message of this kind, to know it again. */
export const MARK = '(lanterns-go)'

/** Errors that no waiting mends. */
const YOURS: Record<string, string> = {
  authentication_failed: 'the sign-in no longer works. Sign in again',
  oauth_org_not_allowed: 'your organization does not allow this sign-in',
  account_on_hold: 'the account is on hold',
  verification_required: 'the account has to be verified',
  billing_error: 'there is a billing problem',
  model_not_found: 'the chosen model is not available. Pick another one',
  invalid_request: 'the server turned the request down',
  cloud_credential_error: 'the cloud sign-in no longer works',
}
/** A few seconds apart per session, so that not all of them go in the same moment. */
const spread = (id: string) => ([...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 20) * 1000
const later = (n: number, l: number[]) => l[Math.max(0, Math.min(n, l.length - 1))]!

/** When a limit that is used up begins anew, as the server gave it. */
export function resetOf(limits: { kind: string; pct: number; resets?: number }[], now: number): number | undefined {
  const full = limits.filter(l => l.pct >= 99.5 && l.resets !== undefined && l.resets > now).map(l => l.resets!)
  return full.length ? Math.max(...full) : undefined
}

export type Facts = {
  isOn: boolean
  /** Background jobs, helpers and wake-ups of its own: these bring it back without help. */
  isAwaited: boolean
  /** One of them is a job or a helper, not only a wake-up it has set. */
  hasJob?: boolean
  /** The jobs and helpers that run now. */
  jobIds?: string[]
  limits: { kind: string; pct: number; resets?: number }[]
}
export type Word = { do: 'none' } | { do: 'go' | 'later'; at: number; why: string; /** A job of its own still runs: it works on the rest meanwhile. */ isAside?: boolean; /** The short message, beside a running job. */ isPlain?: boolean; kind?: 'ask' | 'round' } | { do: 'stop'; why: string; isRound?: boolean }

/** What follows from how the last reply ended. The same facts always give the same word, in whichever copy asks. */
export function decide(b: Pick<Beat, 'id' | 'steps' | 'state' | 'handoff'>, g: Going | undefined, f: Facts, now: number): Word {
  const end = g?.end
  if (f.isOn && g?.no?.isRound && !g.handed && !b.handoff && openOf(b.steps) > 0) {
    const t = g.no.at + later((g.rounds ?? 0), ROUNDS) * MIN
    return { do: now >= t ? 'go' : 'later', at: t, why: 'It made no progress. It tries another way', kind: 'round' }
  }
  if (!f.isOn || !g || !end || g.no || end.why === 'stopped' || g.handed || b.handoff) return { do: 'none' }
  const open = openOf(b.steps)
  if (end.why === 'refusal') return { do: 'stop', why: 'Claude declined to go on with this. Its last message says why' }
  const at = (ms: number, why: string): Word => (now >= end.at + ms ? { do: 'go', at: end.at + ms, why } : { do: 'later', at: end.at + ms, why })
  if (end.why === 'error') {
    const e = end.error ?? 'unknown'
    if (YOURS[e]) return { do: 'stop', why: `It stopped because ${YOURS[e]}` }
    if (e === 'max_output_tokens') return g.idle >= MOST ? { do: 'stop', why: 'Its answers keep running past the longest length allowed' } : at(PAUSE, 'Going on')
    const reset = e === 'rate_limit' || e === 'unknown' ? resetOf(f.limits, end.at) : undefined
    if (reset !== undefined) {
      const t = reset + 20_000 + spread(b.id)
      return { do: now >= t ? 'go' : 'later', at: t, why: 'Your limit is used up. It goes on when that resets' }
    }
    if (e === 'rate_limit') return at(later(g.tried - 1, [1, 2, 5, 10, 15, 30]) * MIN + spread(b.id), 'The server asked for a break. It tries again')
    return at(later(g.tried - 1, [0.5, 1, 2, 5, 10, 15]) * MIN + spread(b.id), 'The server had an error. It tries again')
  }
  if (g.idle >= MOST) return { do: 'stop', why: 'It went on several times without finishing a step', isRound: true }
  if (end.why === 'cut' || end.why === 'quiet') return at(PAUSE + 1500, 'Going on where it left off')
  if (g.check === 'due') return at(PAUSE, 'Checking the steps it ticked')
  if (g.miss?.length && b.state !== 'ask') return at(PAUSE, 'Putting dropped steps back')
  if (open === 0) return { do: 'none' }
  // One thing was refused, by you or by a guard: that one stays undone, and the other steps go on.
  if (end.denied) return at(PAUSE, 'One thing was refused: going on with the rest')
  // A question is yours, and so is anything held for your word. A job or a wake-up brings it back by itself.
  // Not answered for a while, it goes on with all that needs no answer, and where a sound default exists it takes that.
  // Once for each question: what truly needs your word keeps waiting for it.
  if (b.state === 'ask') return open > 0 && !(g.asked ?? 0) ? { ...at(ASKED, 'It asked you something. Without an answer it goes on with what needs none'), kind: 'ask' } as Word : { do: 'none' }
  if (f.isAwaited && !end.lost?.length) {
    // The owner's rule: no session sits idle on a background job while other steps are open. It is sent on once to
    // work on those. If all of them need the job it waits, and looks at the job itself every now and then: one that
    // hangs or has failed quietly would otherwise hold it for ever, and its time left would be a guess.
    const n = g.aside ?? 0
    if ((n > 0 || open < 2) && !f.hasJob) return { do: 'none' }
    // Told so a short while ago, and no job has ended since: not said again yet. Where the last reply finished a step
    // there is free work, and the short message does; else it waits until the ten minutes are over.
    if (n === 0 && open >= 2 && g.asideAt !== undefined && end.at < g.asideAt + ASIDE && !(g.asideJobs ?? []).some(id => !f.jobIds?.includes(id))) {
      const w = g.ticked ? at(PAUSE, 'Going on') : at(g.asideAt + ASIDE - end.at, 'Waiting for its background job. It looks at it again')
      return w.do === 'none' || w.do === 'stop' ? w : { ...w, ...(g.ticked ? { isPlain: true } : { isAside: true }) }
    }
    const w = n > 0 || open < 2 ? at(later(n - 1, LOOKS) * MIN + spread(b.id), 'Waiting for its background job. It looks at it again') : at(PAUSE, 'A job runs in the background: working on the other steps meanwhile')
    return w.do === 'none' || w.do === 'stop' ? w : { ...w, isAside: true }
  }
  return at(PAUSE, 'Going on')
}

/** Minutes until a session that waits for its own job looks at it, the first time and after that. */
const LOOKS = [10, 15, 20, 30]
/** Minutes until one that went in circles tries another way: seldom enough to cost next to nothing. */
const ROUNDS = [20, 60, 120, 240]
/** So long after one message to work beside a job the next one waits. */
const ASIDE = 10 * MIN
/** So long a question is left to you alone. */
export const ASKED = 2 * MIN

// ---- what it says ----

const cut = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1) + '…' : t)
/** The terms, given once per conversation: about 130 tokens. Later goes are about 45. */
export const TERMS = `If you have a task-list tool, publish the remaining steps with it in your first message. This message is automatic. It answers nothing you asked me and approves nothing you hold for my word. If all that is left waits for me, ask me in one question and stop there. Otherwise do not stop to report or to ask whether to go on. Tick a step only once it is really done and checked, and never tick, drop or merge steps to be finished sooner. If something blocks a step, say in one line what, and do the others.`

/** Rides along with the first request for a detailed list: a reply that never stops early costs less than one started again. */
export const WHOLE = ' Work through the whole list before you end a reply; stop early only for a question that only I can answer.'

export function goText(b: Pick<Beat, 'steps'>, g: Going, isAside = false): string {
  const live = b.steps.filter(s => s.status !== 'skip')
  const next = live.find(s => s.status === 'now') ?? live.find(s => s.status === 'todo')
  const open = openOf(b.steps)
  const end = g.end!
  const place = next ? `${open} of ${live.length} steps are open. Next is step ${live.indexOf(next) + 1}: ${cut(next.text, 120)}.` : 'Go on where you left off.'
  const out: string[] = []
  if (g.kind === 'ask') out.push(`Your question stands on the user's card and may be answered at any time. Nobody has answered it yet, and this is no answer and no approval. Do not wait: where a sound, reversible default exists, take it, say which one, and go on; then do every open step that does not depend on the answer. Leave only what truly needs the user's word: money, accounts, messages to others, or anything that cannot be undone; repeat that question in your last line. ${place}`)
  else if (g.kind === 'round') out.push(`You went on several times without finishing a step. Do not repeat what failed: find out in a minute or two why it failed, then take another way, or cut the step into parts and finish the first. A step that cannot be done now: note why in its text, leave it open and do the next ones. ${place}`)
  else if (g.check === 'due') out.push(`You ticked steps in your last reply without doing anything in it. Check that each one is really done, open again what is not, and go on. ${open ? place : ''}`.trim())
  else if (g.miss?.length) out.push(putBack(g.miss))
  else if (end.why === 'cut') out.push(`Go on: this session was cut off when its process ended. ${place} Check what was already changed before you repeat anything.${end.lost?.length ? '' : ' Anything that ran in the background then has ended.'}`)
  else if (end.why === 'quiet') out.push(`Go on: the last request got no answer. ${place}`)
  else if (end.why === 'error') out.push(`Go on: the last reply broke off on ${end.error === 'rate_limit' ? 'a usage limit' : end.error === 'max_output_tokens' ? 'the length limit for one answer, so work in smaller parts' : 'a server error'}. ${place}`)
  else if (isAside && (g.aside ?? 0) + (open < 2 ? 1 : 0) > 1) out.push(`Look at the background job you wait for, now: read the end of its output and check that it still moves. Hung, failed or ended: fix it or start it again, and go on. Still moving: work out from its own progress how long it has left, set that as the minutes of its step in your step list, and work on every open step that does not need it. Nothing free: one line with the job, its progress and its minutes left, then end the reply. ${place}`)
  else if (isAside) out.push(`Go on now, do not wait: a background job of yours is still running, and the user wants no session to sit idle on one. Work on every open step that does not need its result: prepare, write and test the other parts. Only if every open step truly needs it, say in one line which job you wait for and how long it has left, and end the reply. ${place}`)
  else out.push(`Go on until every step is done. ${place}`)
  if (end.denied) out.push(`The last thing you tried was refused (${cut(end.denied, 120)}). That answer stands: do not try it again or work around it. If a step needs it, note that in the step, leave it open, and do the others.`)
  if (end.lost?.length) out.push(`These background jobs ended and nothing told you so. Read their output, and start again only what is still needed:\n${end.lost.slice(0, 6).map(j => '- ' + cut(j, 120)).join('\n')}`)
  out.push(g.isTold ? 'The same terms as before: automatic, no answer and no approval; tick only what is done.' : TERMS)
  return `${out.join('\n')} ${MARK}`
}
/** Whether a message of this kind still has something to do here. One that comes late starts nothing. */
export const isWanted = (b: Pick<Beat, 'steps' | 'state' | 'handoff'>, g: Going | undefined): boolean =>
  !isHandOff(b) && !g?.handed && (!g || (!g.no && g.end?.why !== 'stopped' && (g.sent !== undefined || (g.end !== undefined && (b.state !== 'ask' || g.kind === 'ask' || g.kind === 'round') && (g.end.why !== 'answer' || openOf(b.steps) > 0 || !!g.miss?.length)))))
/** A hand-off runs here, or has been done. */
export const isHandOff = (b: Pick<Beat, 'handoff'>) => b.handoff?.state === 'running' || b.handoff?.state === 'done'
export const isGoText = (text: unknown) => typeof text === 'string' && text.includes(MARK)

// ---- what a reply leaves ----

/**
 * Whether the last lines leave something in your hands without a question mark. Narrow on purpose:
 * what it misses gets a message that approves nothing, and the session then asks outright.
 */
export function waitsForYou(answer: string): string | undefined {
  const tail = answer.trim().split(/\n\s*\n/).slice(-2).join('\n').slice(-700)
  const say = /[^.!?\n]*\b(?:(?:waiting|wait) (?:for|on) you(?:r)?\b(?! (?:machine|computer|pc|server|build|job))|need(?:s)? your (?:approval|permission|confirmation|go-ahead|decision|answer|ok|okay|sign-in|password)|(?:please|just) (?:confirm|approve|choose|decide|pick one|tell me|reply)|(?:won't|will not|can't|cannot|not going to) [^.!?\n]{0,80}(?:without|until|before) you(?:r)?\b|(?:once|when|after|until|as soon as) you(?:'ve| have)? (?:confirm|approve|decide|choose|answer|reply|say so|sign|log|plug|connect|allow)\w*|\bblocked\b[^.!?\n]{0,90}\b(?:until|unless|without|needs?|waits?)\b[^.!?\n]{0,60}\b(?:you|your|message|approval|press|answer)\b|(?:still|same) block(?:ed)?\b|reply [“"'`]?(?:yes|no|ok)\b|(?:send|type|run|press|do) [^.!?\n]{0,60}\byourself\b|(?:a|your)(?: new| own)? message from you|only you can|tell me (?:which|whether|when)|let me know (?:which|whether|when|once)|your (?:call|decision|go-ahead|approval)\b)[^.!?\n]*[.!?]?/i.exec(tail)
  return say?.[0].replace(/[*_`#]/g, '').trim().slice(0, 140)
}

/** Counts a reply that has ended. `acts`: what it did besides keeping its list. */
export function counted(g: Going, steps: Step[], acts: number): Going {
  const done = doneOf(steps)
  const open = openOf(steps)
  const next: Going = { ...g, isOn: undefined, done, open }
  next.ticked = done > g.done && acts > 0 || undefined
  if (done > g.done) { next.aside = undefined; next.asked = undefined; next.rounds = undefined }
  if (!g.isOn || done > g.done) next.idle = 0
  // A go that did nothing at all counts whole: two of those and it stops. One that worked on a long step counts a third.
  else if (!g.wasAside) next.idle = g.idle + (acts > 0 ? 0.34 : 1)
  // Steps closed by a reply that did nothing else: real, or ticked to be done with it? The session looks once.
  if (g.isOn && acts === 0 && g.open - open >= 2 && !g.check) next.check = 'due'
  return next
}

/** Whether a session whose process is gone left work behind that nobody told it to leave. */
export function leftWork(b: Beat, now: number): boolean {
  if (!b.go || b.go.no || b.go.end?.why === 'stopped' || b.go.handed || b.handoff || now - b.moved > 24 * 3_600_000) return false
  if (b.hold) return b.hold.by === 'line'
  if (b.isMid || b.isCut || b.go.sent !== undefined) return true
  if (b.state === 'ask') return false
  const e = b.go.end
  if (e && (e.why === 'cut' || e.why === 'quiet' || e.why === 'error')) return true
  return openOf(b.steps) > 0 && e !== undefined && !(b.wakes ?? 0)
}
