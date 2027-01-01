// Who belongs on the panel: sessions that run, wait for you, or that you paused. Plain functions.
import type { Beat } from './beat'
import type { Order } from './pause'
import type { Want } from './models'

/** A session not heard of for this long is closed, or stuck. */
export const STALE = 75_000
/** A session in a terminal tells of itself every five seconds: with its window closed it is off the panel in twenty. */
export const TERM_STALE = 20_000
export const staleOf = (b: { term?: boolean }) => (b.term ? TERM_STALE : STALE)

/** One line of the desktop app's own list of open sessions. */
export type Row = { lid: string; title: string; label: string; cwd: string; state: string; isRunning: boolean; at: number; /** The app's id of the session that started it. */ parent?: string; isPinned?: boolean }
/** What the app says of one session that its list left out. */
export type Verdict = 'open' | 'gone' | 'unknown'
/** A pause of a session that runs without this mod, kept under the app's id. */
export type AppHold = { at: number; /** Held by the queue, not by you. */ by?: 'line'; title: string; tries: number; /** A change of model or effort, kept until it is resumed. */ want?: Want }

export const appId = (lid: string) => 'app:' + lid
export const isApp = (b: { id: string }) => b.id.startsWith('app:')
const flat = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
export const isAtWork = (r: Row) => r.isRunning || r.state === 'working' || r.state === 'needs_input'

/** Which session it stands under in the app's own list, by either of its words for it. */
export function parentIn(r: any): string | undefined {
  for (const x of [r?.nestedUnder, r?.startedBy, r?.parentSessionId]) {
    const id = typeof x === 'string' ? x : typeof x?.sessionId === 'string' ? x.sessionId : ''
    if (id !== '' && id !== r?.sessionId) return id
  }
  return undefined
}
/** The app answers with a list, or in words when no other session is open. Anything else is no answer. */
export function rowsOf(text: string): Row[] | undefined {
  const i = text.indexOf('[')
  if (i < 0) return /\bno\b[^.]*\bsessions?\b/i.test(text) ? [] : undefined
  try {
    const list = JSON.parse(text.slice(i, text.lastIndexOf(']') + 1))
    if (!Array.isArray(list)) return undefined
    return list.filter(r => r?.sessionId && r.isArchived !== true && r.sideChat !== true).map((r): Row => ({
      lid: String(r.sessionId), title: String(r.title ?? 'Session'), label: String(r.label ?? r.title ?? 'Session'), cwd: String(r.cwd ?? ''),
      state: String(r.state ?? ''), isRunning: r.isRunning === true, at: Date.parse(r.lastActivityAt) || 0, ...(parentIn(r) ? { parent: parentIn(r) } : {}), ...(typeof r.pinned === 'boolean' ? { isPinned: r.pinned } : {}),
    }))
  } catch {
    return undefined
  }
}

/** The app's word on one session: archived, deleted, or still there. */
export function verdictOf(text: string): Verdict {
  const i = text.indexOf('{')
  if (i >= 0) {
    try {
      const s = JSON.parse(text.slice(i, text.lastIndexOf('}') + 1))
      if (s?.sessionId) return s.isArchived === true ? 'gone' : 'open'
    } catch {
      // not the session itself
    }
  }
  // Only words about a session: a refused or missing tool says 'not found' too, and that is no word on the session.
  return /session (was )?not found|no such session|unknown session|session\b[^.]{0,80}\b(not found|does(n't| not) exist|deleted|archived)/i.test(text) ? 'gone' : 'unknown'
}

export type World = {
  now: number
  self: string
  beats: Beat[]
  /** The app's open sessions, or undefined while it gives no answer. The asking session is never in it. */
  rows: Row[] | undefined
  /** Since when the app has called a session idle. */
  idle: Map<string, number>
  /** Since when the app has shown a session at work. */
  busy: Map<string, number>
  verdicts: Map<string, Verdict>
  orders: Map<string, Order>
  holds: Map<string, AppHold>
  /** Sessions with a demand still on its way to them. */
  wants?: Set<string>
  /** Sessions that closed in the middle and could not be brought back: they stay in sight with the reason. */
  stuck?: Set<string>
}

/** A session cut off in the middle of work stays in sight this long for its Resume, then it is gone. */
const KEEP = 24 * 3_600_000
/** Nothing is left to do in it: every step it listed is done or dropped. */
const isThrough = (b: Beat) => b.steps.length > 0 && b.steps.every(s => s.status === 'done' || s.status === 'skip')
/** A run started from inside another session (`claude -p`, a memory helper): part of that session, never a card of its own. */
export const isUnder = (b: Beat, all: Beat[], now: number) => b.under !== undefined && all.some(p => p.id === b.under && now - p.at <= STALE)
/** A terminal session that closed paused or in the middle of a reply: Resume opens it again, so its record stays a day. */
export const isShut = (b: Beat, now: number) => b.term === true && b.away === undefined && (b.hold !== undefined || b.isCut === true || b.isMid === true) && now - b.at < KEEP
/**
 * Whether a record is of a session that no longer runs and that nothing can start again: it has sent no sign of
 * life, and the app does not know it. Such a record is deleted wherever it is met, paused or not.
 */
export const isDead = (b: Beat, now: number, self: string) => b.id !== self && now - b.at > 2 * staleOf(b) && !b.lid && !isShut(b, now)
/** Something of its own still runs or is about to: a helper, a background job, a hand-off under way. */
const hasWork = (b: Beat) => b.helpers > 0 || (b.jobs?.length ?? 0) > 0 || b.handoff?.state === 'waiting' || b.handoff?.state === 'running'
/** A go-on that is still to come: never for a finished list, and one that did not happen within a minute is not one. */
const isToGo = (b: Beat, now: number) => b.next !== undefined && !isThrough(b) && now < b.next.at + 60_000
/** At work, waiting for you, or with helpers or background work. One that has handed off or finished is over. */
const isBusy = (b: Beat, now: number) => b.state === 'work' || (b.handoff?.state !== 'done' && (b.state === 'ask' || isToGo(b, now) || hasWork(b)))
/** What its check found in a handoff is told on the card for a minute; one that misses something of yours, for ten. */
const isNews = (b: Beat, now: number) => (b.handoff?.state === 'failed' || b.handoff?.state === 'missing' || (b.handoff?.state === 'done' && b.handoff.sum !== undefined && b.handoff.sum.is !== 'none')) && now - b.moved < (b.handoff.sum?.is === 'fail' ? 600_000 : 60_000)

/** The cards to draw, and the sessions the app has to be asked about one by one. */
export function roster(w: World): { show: Beat[]; ask: string[] } {
  const show: Beat[] = []
  const ask: string[] = []
  const rows = new Map((w.rows ?? []).map(r => [r.lid, r]))
  const taken = new Set<string>()
  // A session that does not know its own id in the app yet is found by its folder.
  const lids = new Set(w.beats.map(b => b.lid).filter(Boolean))
  const rowFor = (b: Beat): Row | undefined => {
    if (b.lid) return rows.get(b.lid)
    // One in a terminal is none of the app's, whatever else stands in its folder.
    if (b.term) return undefined
    if (b.id === w.self || w.now - b.at > staleOf(b) || !b.cwd) return undefined
    const near = [...rows.values()].filter(r => !lids.has(r.lid) && !taken.has(r.lid) && flat(r.cwd) === flat(b.cwd!))
    return near.length === 1 ? near[0] : near.find(r => isAtWork(r) === isBusy(b, w.now))
  }
  for (const b0 of w.beats) {
    const isSelf = b0.id === w.self
    if (b0.term && b0.away !== undefined) continue
    if (!isSelf && (isUnder(b0, w.beats, w.now) || isDead(b0, w.now, w.self))) continue
    const row = isSelf ? undefined : rowFor(b0)
    if (b0.lid) taken.add(b0.lid)
    if (row) taken.add(row.lid)
    let b: Beat = row ? { ...b0, lid: row.lid, title: row.title || b0.title, ...(row.parent || b0.parent ? { parent: row.parent } : {}) } : b0
    const isGone = !isSelf && w.now - b.at > staleOf(b)
    const app = row !== undefined && isAtWork(row)
    // Where the app gave a list and this session is not in it, only the app's word on it counts.
    const isBorn = b.isNew === true && !isGone && w.now - b.startedAt < 60_000
    // The app's list can be short. One that still sends signs of life stays while the app is asked about it: only
    // the answer 'gone' takes it off.
    const word: Verdict | 'asking' = isSelf || row || isBorn ? 'open' : !w.rows || !b.lid ? 'unknown' : w.verdicts.get(b.lid) ?? (isGone ? 'asking' : 'unknown')
    const order = w.orders.get(b.id)
    const held = b.lid && b.ver === undefined ? w.holds.get(b.lid) : undefined
    if (held) b = { ...b, state: 'hold', hold: { at: held.at, isStopped: !app, isMidway: true, jobs: [], held: 0 } }
    // It did not answer the pause itself, but the app has stopped it.
    else if (order?.want === 'pause' && !b.hold && row && !app && w.now - order.at > 8000 && w.now - (w.idle.get(row.lid) ?? w.now) > 1000) b = { ...b, state: 'hold', helpers: 0, doing: undefined, since: undefined, hold: { at: order.at, isStopped: true, isMidway: true, jobs: [], held: 0 } }
    const isCut = b.isCut === true || (isGone && (b.isMid === true || w.stuck?.has(b.id) === true))
    const isAwaited = w.wants?.has(b.id) === true
    // One brought back by Undo stands there though nothing runs in it: ten minutes.
    const isBack = !isGone && b.back !== undefined && w.now - b.back < 600_000
    const isWanted = b.hold !== undefined || isCut || (!isGone && isBusy(b, w.now)) || (!isGone && isNews(b, w.now)) || app || (!isGone && (isAwaited || isBack || b.isNew === true))
    if (!isWanted) continue
    if (b.lid && !row && !isBorn && !isSelf && w.rows) ask.push(b.lid)
    if (word === 'gone' || word === 'asking') continue
    if (b.hold) {
      // Paused, and its process is gone: it stays only while the app itself has the session, so Resume can start it.
      // One the app does not know (no id there, or no answer about it) is not a session any more.
      if (!isGone || isShut(b, w.now) || (b.lid !== undefined && (word === 'open' || !w.rows))) show.push(b)
    } else if (isCut && !app) {
      // Cut off by a crash or a restart: Resume still works, as long as the app has the session.
      // One that had finished its list has nothing to resume: it is over, and not shown.
      if ((word === 'open' || b.term) && !b.handoff &&w.now - b.at < KEEP && !isThrough(b)) show.push(isSelf || !isGone ? b : { ...b, isCut: true })
    } else if (!isGone && isBusy(b, w.now)) {
      // The app has called it idle for a while and nothing in it moves: it has finished.
      const isOver = row && !app && b.state === 'work' && b.helpers === 0 && !b.jobs?.length && w.now - b.moved > 12_000 && w.now - (w.idle.get(row.lid) ?? w.now) > 4_000
      if (!isOver || isAwaited) show.push(b)
    } else if (!isGone && (b.isNew || isBack || isNews(b, w.now))) show.push(b)
    else if (app && (isGone || w.now - b.moved > 8000)) show.push({ ...b, heard: b.at, at: w.now, moved: Math.max(b.moved, row!.at), state: row!.state === 'needs_input' ? 'ask' : 'work', ask: row!.state === 'needs_input' ? 'It asked you something. Open it to answer.' : undefined, handoff: undefined, isCut: undefined, ...(isGone ? { ver: undefined } : {}) })
    // Its reply ended just as you added something: that starts the next one.
    else if (isAwaited && !isGone) show.push({ ...b, state: 'work', moved: w.now, doing: { what: 'Starting on what you added', since: w.now } })
  }
  // Sessions the app runs that have written nothing here: the mod is not loaded in them.
  for (const r of rows.values()) {
    if (taken.has(r.lid)) continue
    const held = w.holds.get(r.lid)
    if (!held && !isAtWork(r) && !w.wants?.has(appId(r.lid))) continue
    show.push(plainBeat(r, held, w.now, w.busy.get(r.lid)))
  }
  for (const [lid, held] of w.holds) {
    if (rows.has(lid) || taken.has(lid)) continue
    const word = w.rows ? w.verdicts.get(lid) ?? 'asking' : 'unknown'
    if (w.rows) ask.push(lid)
    if (word === 'gone' || word === 'asking') continue
    show.push(plainBeat({ lid, title: held.title, label: held.title, cwd: '', state: 'idle', isRunning: false, at: held.at }, held, w.now))
  }
  return { show, ask: [...new Set(ask)] }
}

function plainBeat(r: Row, held: AppHold | undefined, now: number, since?: number): Beat {
  const isAsk = r.state === 'needs_input'
  return {
    v: 1, id: appId(r.lid), lid: r.lid, title: r.title, folder: r.cwd.split(/[\\/]/).filter(Boolean).pop() ?? '', at: now, moved: r.at || now, startedAt: r.at || now, ms: 0, turn: 0, steps: [], first: 0, helpers: 0,
    since: held || isAsk ? undefined : since, isMid: isAtWork(r),
    ...(r.parent ? { parent: r.parent } : {}),
    state: held ? 'hold' : isAsk ? 'ask' : 'work', ask: isAsk && !held ? 'It asked you something. Open it to answer.' : undefined,
    ...(held ? { hold: { at: held.at, ...(held.by ? { by: held.by } : {}), isStopped: !isAtWork(r), isMidway: true, jobs: [], held: 0 } } : {}),
  }
}
