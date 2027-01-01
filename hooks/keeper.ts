// Keeps a session at its work: sets it going again after a reply that ended early, an error, a limit,
// a request that never came back, or a process that closed. What it decides on stands in going.ts.
import type { Beat } from './beat'
import { drop, keysIn, put, take } from './store'
import { decide, fresh, goText, MOST, isGoText, isWanted, leftWork, openOf, type Facts, type Going, type Next } from './going'
import type { Job } from './pause'

/** The session as register.ts holds it. */
export type Seat = {
  k: State
  me: () => Beat | undefined
  turnId: () => string | undefined
  isHeld: () => boolean
  /** A fresh /alloff order names this session. */
  isOrdered: () => Promise<boolean>
  /** It has its turn in the queue, and goes on until it is finished also while going on is off. */
  isLined?: () => boolean
  /** The queue is on: one that asks you something gives its place to the next, and waits for you. */
  isQueueOn?: () => boolean
  /** A command, a demand, a resume or a handoff is about to start a reply of its own. */
  isTaken: () => boolean
  jobs: Map<string, Job>
  helpers: Set<string>
  waits: Set<string>
  limits: () => Facts['limits']
  wokeAt: () => number
  loadedAt: () => number
  save: () => Promise<void>
  /** The reply under way is over, though nothing said so. */
  close: (now: number) => Promise<void>
  say: (text: string) => void
}
/** A session another one is bringing back: how often, by whom, and why it stopped trying. */
export type Revival = { n: number; at: number; no?: string; press?: number }
/** What going on by itself has cost so far, as the server counted it: the first request of each go. */
export type Cost = { n: number; fresh: number; cached: number }

const MIN = 60_000
/** The app gives a request ten minutes. One that has not sent a byte for longer than that is lost. */
export const SILENT = 15 * MIN

/** What a loaded copy remembers while it runs. What has to outlive it stands in the session's record. */
export type State = {
  isOn: boolean
  /** On in this session alone, to try it out. */
  isTrial?: boolean
  cost?: Cost
  /** The request to the model under way, and when anything of it last arrived. */
  request?: { at: number }
  acts: number
  denied?: string
  failed?: { error: string; at: number }
  stoppedAt: number
  isQuietCut: boolean
  /** A reply that a late message of this kind started, with nothing left for it to do: it sends no request. */
  isIdleTurn?: string
  idleSince: number
  lookedAt: number
  agentsAt: number
  missing: Map<string, number>
  visible: Set<string>
  flying: number
  /** In this process a reply has come to its end, or a step was finished. */
  isAlive: boolean
}
export const newState = (): State => ({ isOn: true, acts: 0, stoppedAt: 0, isQuietCut: false, idleSince: 0, lookedAt: 0, agentsAt: 0, missing: new Map(), visible: new Set(), flying: 0, isAlive: false })

/**
 * On once you turn it on. Until then it runs only in a session named for a trial (`isTrial`), which
 * goes on by itself and never touches another session.
 */
export async function readSwitch($: any, k: State, isTrial = false) {
  const v = await take($, 'goon')
  // On by the owner's order of 31 Dec: a session goes on until every step is done, unless he stops it or turns this off.
  k.isTrial = false
  void isTrial
  k.isOn = v !== false
  k.cost = ((await take($, 'goes')) as Cost | undefined) ?? k.cost
}
export async function flip($: any, k: State) {
  k.isOn = !k.isOn
  await put($, 'goon', k.isOn)
}

// ---- heard from the session ----

export const requestBegins = (k: State, now: number) => { k.request = { at: now } }
export const requestMoves = (k: State, now: number) => { if (k.request) k.request.at = now }
export const requestEnds = (k: State) => { k.request = undefined }
/** Something of its own was done, or turned down. */
export function acted(k: State, r: any) {
  if (r?.deny !== undefined) k.denied = String(r.deny).replace(/\s+/g, ' ').slice(0, 140)
  else if (!r?.isError) { k.acts++; k.denied = undefined }
}
/** You pressed Stop or Escape. That ends it until you write or press Go on. */
export async function stopPressed($: any, seat: Seat) {
  const k = seat.k
  const now = await $.clock.now()
  k.stoppedAt = now
  const g = seat.me()?.go
  if (seat.turnId() !== undefined || !g || (!g.end && g.sent === undefined)) return
  g.end = { at: now, why: 'stopped' }
  g.sent = undefined
  await seat.save()
}
/** What the error was. It may be told before the reply is reported over, or after. */
export function apiFailed(k: State, me: Beat | undefined, error: unknown, now: number) {
  k.failed = { error: String(error ?? 'unknown'), at: now }
  const end = me?.go?.end
  if (end?.why === 'error' && end.error === 'unknown' && now - end.at < 10_000) end.error = k.failed.error
}

/** A reply begins. Returns true when it is a late message of ours that has nothing left to do. */
export function turnBegins(seat: Seat, text: unknown, turnId: string): boolean {
  const k = seat.k
  const me = seat.me()
  if (!me) return false
  const isOurs = isGoText(text)
  const g = me.go ?? fresh()
  if (isOurs && !isWanted(me, me.go)) {
    k.isIdleTurn = turnId
    return true
  }
  k.acts = 0
  k.denied = undefined
  k.failed = undefined
  k.stoppedAt = 0
  k.isQuietCut = false
  me.go = isOurs
    ? { ...g, n: g.n + 1, isOn: true, isTold: true, end: undefined, sent: undefined, no: undefined, check: g.check === 'due' ? 'asked' : g.check, miss: undefined }
    // You wrote, or something it waited for came in: it starts afresh.
    : { ...fresh(), done: g.done, open: openOf(me.steps), isTold: g.isTold }
  return false
}
export const isIdle = (k: State, turnId: string) => k.isIdleTurn === turnId
export const idleOver = (k: State, turnId: string) => { if (k.isIdleTurn !== turnId) return false; k.isIdleTurn = undefined; return true }

/** A reply has ended. What it leaves is written down; what follows is decided by the clock, so a restart changes nothing. */
export async function turnEnds($: any, seat: Seat, e: { reason: string; isAborted?: boolean; answer?: string }, count: (g: Going, steps: Beat['steps'], n: number) => Going) {
  const k = seat.k
  const me = seat.me()
  if (!me) return
  const now = await $.clock.now()
  const g = me.go ?? fresh()
  requestEnds(k)
  const why = e.isAborted || e.reason === 'aborted' ? (k.isQuietCut && !k.stoppedAt ? 'quiet' : 'stopped') : e.reason === 'error' ? 'error' : e.reason === 'refusal' ? 'refusal' : 'answer'
  k.isQuietCut = false
  const error = why === 'error' ? (k.failed?.error ?? 'unknown') : undefined
  // A failure is not the session's doing: it counts as a failure, not as a go that finished nothing.
  if (why === 'answer') k.isAlive = true
  const base = why === 'error' && error !== 'max_output_tokens' ? { ...g, isOn: undefined, tried: g.tried + 1 } : { ...count(g, me.steps, k.acts), tried: 0 }
  me.go = { ...base, end: { at: now, why, ...(error ? { error } : {}), ...(k.denied && why === 'answer' ? { denied: k.denied } : {}) } }
}
export const forgetTerms = (me: Beat | undefined) => { if (me?.go) me.go.isTold = undefined }
/** What the first request of a go sent. */
export async function costs($: any, k: State, me: Beat | undefined, index: number, usage: any) {
  if (index !== 0 || !me?.go?.isOn || !usage) return
  const more = { fresh: Number(usage.input_tokens ?? 0) + Number(usage.cache_creation_input_tokens ?? 0), cached: Number(usage.cache_read_input_tokens ?? 0) }
  if (more.fresh + more.cached === 0) return
  for (let i = 0; i < 6; i++) {
    const c = await take($, 'goes', { isVersioned: true })
    const old = (c?.value as Cost | undefined) ?? { n: 0, fresh: 0, cached: 0 }
    const sum = { n: old.n + 1, fresh: old.fresh + more.fresh, cached: old.cached + more.cached }
    if ((await put($, 'goes', sum, { ifVersion: c?.version ?? 0 }))?.isSet === false) continue
    k.cost = sum
    return
  }
}

// ---- twice a second ----

const mustGo = (seat: Seat) => seat.k.isOn || seat.isLined?.() === true

/** Whether a call was refused because you had stopped the session. */
const isYourStop = (no: string) => /stopped and nobody has sent input|removed from the queue before it ran/i.test(no)

export async function keepGoing($: any, seat: Seat) {
  const k = seat.k
  const me = seat.me()
  // A run inside another session is that session's business: it is never sent on from here.
  if (!me || me.under !== undefined) return
  const now = await $.clock.now()
  await pressed($, seat, now)
  await notice($, seat, now)
  const g = me.go
  if (!g?.end || seat.turnId() !== undefined || seat.isHeld()) return
  // Ordered to hand off: nothing of this mod sends it on.
  if (await seat.isOrdered()) return tellNext(seat, undefined)
  const word = decide(me, g, { isOn: mustGo(seat), isAwaited: seat.jobs.size > 0 || seat.helpers.size > 0 || (me.wakes ?? 0) > 0, hasJob: seat.jobs.size > 0 || seat.helpers.size > 0, limits: seat.limits() }, now)
  if (word.do === 'none' || (word.do !== 'stop' && word.kind === 'ask' && seat.isQueueOn?.())) return tellNext(seat, undefined)
  if (word.do === 'stop') {
    const last = me.says?.at(-1)?.text.trim().split('\n').filter(Boolean).pop()
    g.no = { why: word.why, at: now, ...(word.isRound ? { isRound: true } : {}) }
    g.sent = undefined
    me.state = 'ask'
    me.ask = `${word.why}.${last && g.end.why === 'answer' ? ` It last said: ${last.replace(/[*_`#]/g, '').slice(0, 200)}` : ''}`
    await tellNext(seat, undefined)
    return seat.save()
  }
  await tellNext(seat, { at: word.at, why: word.why })
  if (word.do === 'later' || seat.isTaken()) return
  // One that was handed over a minute ago and began nothing is handed over again. The first, should it still come, does nothing.
  if (g.sent !== undefined && now - g.sent < 60_000) return
  if (word.kind === 'round') { g.no = undefined; g.rounds = (g.rounds ?? 0) + 1; g.idle = MOST - 0.5; me.state = 'rest'; me.ask = undefined }
  if (word.kind === 'ask') g.asked = (g.asked ?? 0) + 1
  g.kind = word.kind
  await go($, seat, now, word.isAside === true)
}
async function tellNext(seat: Seat, n: Next | undefined) {
  const k = seat.k
  const me = seat.me()!
  if (me.next?.at === n?.at && me.next?.why === n?.why) return
  me.next = n
  await seat.save()
}
export async function go($: any, seat: Seat, now: number, isAside = false) {
  const k = seat.k
  const me = seat.me()!
  const g = me.go!
  const end = g.end!
  g.sent = now
  if (isAside) g.aside = (g.aside ?? 0) + 1
  g.wasAside = isAside || undefined
  const mine = ++k.flying
  // On the disk first: should the process close right here, the next one finds what it was about to do.
  await seat.save()
  // Its own words, under the panel's name. They are not yours, so they approve nothing.
  void $.prompt.submit({ text: goText(me, g, isAside) }).then((r: any) => (r?.drop === undefined ? undefined : String(r.drop)), (err: unknown) => String(err)).then(async (no: string | undefined) => {
    const h = seat.me()?.go
    if (no === undefined || mine !== k.flying || !h || h.end !== end) return
    h.sent = undefined
    const at = await $.clock.now()
    if (isYourStop(no)) h.end = { at, why: 'stopped' }
    else h.end = { ...end, at: at + 5000 }
    await seat.save()
  }).catch(() => undefined)
}

/** The button on the card: Go on, or Restart. */
async function pressed($: any, seat: Seat, now: number) {
  const k = seat.k
  const me = seat.me()!
  const c = await take($, 'g:' + me.id, { isVersioned: true })
  const r = c?.value as Revival | undefined
  if (!r) return
  // One that brought this session back is kept until it has got somewhere, so a session that keeps closing is not opened for ever.
  if (r.press === undefined && !k.isAlive) return
  if ((await drop($, 'g:' + me.id, { ifVersion: c.version }))?.isDeleted === false) return
  if (r.press === undefined || now - r.press > 10 * MIN || seat.isHeld()) return
  const g = me.go ?? fresh()
  if (seat.turnId() !== undefined) {
    k.isQuietCut = true
    k.stoppedAt = 0
    me.go = { ...g, idle: 0, tried: 0 }
    await $.turn.abort({ turnId: seat.turnId() }).catch(() => undefined)
    return
  }
  me.go = { ...fresh(), done: g.done, open: openOf(me.steps), isTold: g.isTold, end: { at: now - 10_000, why: g.end && g.end.why !== 'stopped' && g.end.why !== 'refusal' && g.end.why !== 'error' ? g.end.why : 'cut', lost: g.end?.lost } }
  me.isCut = undefined
  if (me.state === 'ask') { me.state = 'rest'; me.ask = undefined }
  await seat.save()
}

/** Signs that a reply or a background job is over though nothing said so. Silence alone is none. */
async function notice($: any, seat: Seat, now: number) {
  const k = seat.k
  const me = seat.me()!
  if (seat.isHeld() || now - seat.wokeAt() < 60_000) return
  if (seat.turnId() !== undefined) {
    // A request that has been open longer than the app allows one to be, with not a byte in all that time.
    if (mustGo(seat) && k.request && seat.waits.size === 0 && now - Math.max(k.request.at, seat.wokeAt(), seat.loadedAt()) > SILENT) {
      k.request = undefined
      k.isQuietCut = true
      await $.turn.abort({ turnId: seat.turnId() }).catch(() => { k.isQuietCut = false })
      return
    }
    if (now - k.lookedAt < 2000) return
    k.lookedAt = now
    // The app itself says that nothing runs here, ten seconds long.
    if ((await $.session.info().catch(() => undefined))?.state?.status !== 'idle') return void (k.idleSince = 0)
    if (k.idleSince === 0) return void (k.idleSince = now)
    if (now - k.idleSince < 10_000) return
    k.idleSince = 0
    await seat.close(now)
    me.go = { ...(me.go ?? fresh()), end: { at: now, why: k.stoppedAt ? 'stopped' : 'cut' } }
    return seat.save()
  }
  k.idleSince = 0
  if (!mustGo(seat) || seat.jobs.size === 0 || now - k.agentsAt < (k.missing.size > 0 ? 30_000 : 120_000)) return
  k.agentsAt = now
  const live = await alive($, seat.jobs)
  if (!live) return
  const gone: string[] = []
  for (const [id, j] of [...seat.jobs]) {
    const word = live.get(id)
    if (word === 'here') { k.visible.add(id); k.missing.delete(id); continue }
    // Only one that was seen running can be missed, and it gets a minute in which its own notice may still come.
    if (word !== 'gone' || (j.kind === 'command' && !k.visible.has(id))) continue
    if (!k.missing.has(id)) k.missing.set(id, now)
    if (now - k.missing.get(id)! < MIN) continue
    seat.jobs.delete(id)
    k.missing.delete(id)
    gone.push(j.what)
  }
  if (gone.length === 0) return
  const g = me.go ?? fresh()
  if (g.end && g.end.why !== 'stopped') me.go = { ...g, end: { ...g.end, at: now, lost: [...(g.end.lost ?? []), ...gone] } }
  await seat.save()
}

/** The longest plain words of a command: what its process shows on its command line, however it was quoted. */
export const wordsIn = (what: string) => [...new Set(what.match(/[A-Za-z0-9_.-]{6,}/g) ?? [])].sort((a, b) => b.length - a.length).slice(0, 3)
/** Which jobs still have a process or a helper of theirs. Undefined when that cannot be read. */
async function alive($: any, jobs: Map<string, Job>): Promise<Map<string, 'here' | 'gone' | 'unknown'> | undefined> {
  const out = new Map<string, 'here' | 'gone' | 'unknown'>()
  const list = [...jobs]
  if (list.some(([, j]) => j.kind === 'helper')) {
    const agents = (await $.agent.list().catch(() => undefined)) as { id: string; status: string }[] | undefined
    for (const [id, j] of list) if (j.kind === 'helper') out.set(id, !agents ? 'unknown' : agents.some(a => a.id === id && !/completed|k.failed|killed/.test(a.status)) ? 'here' : 'gone')
  }
  const shells = list.filter(([, j]) => j.kind === 'command')
  if (shells.length > 0) {
    const platform = (await $.session.info().catch(() => undefined))?.platform
    const argv = platform === 'windows' ? ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', 'Get-CimInstance Win32_Process | ForEach-Object { $_.CommandLine }'] : ['ps', '-eo', 'args']
    const r = await $.process.run(argv, { timeoutMs: 20_000 }).catch(() => undefined)
    const text = r?.exitCode === 0 && !r.isStdoutTruncated ? String(r.stdout ?? '') : ''
    // A list that is empty or cut tells nothing.
    for (const [id, j] of shells) {
      const words = wordsIn(j.what)
      out.set(id, text.length < 200 || words.length === 0 ? 'unknown' : words.some(w => text.includes(w)) ? 'here' : 'gone')
    }
  }
  return out
}

/** As this copy loads: work that the process before left in the middle is taken up again. */
export function reopened(k: State, old: Beat | undefined, me: Beat, now: number) {
  if (!k.isOn || !old?.go || !leftWork(old, now) || me.hold) return
  const lost = old.jobs?.length ? { lost: old.jobs } : {}
  const e = old.go.end
  // An error keeps its own waiting time: a limit does not end because the app was closed.
  me.go = { ...old.go, isOn: undefined, sent: old.go.sent !== undefined && now - old.go.sent < 5 * MIN && !old.isMid ? now : undefined, end: e && e.why === 'error' && !old.isMid ? { ...e, ...lost } : { at: now, why: 'cut', ...lost } }
  me.isCut = undefined
}

// ---- sessions whose process is gone ----

const REST = [0, 2 * MIN, 10 * MIN]
/**
 * Brings back sessions that closed in the middle. Every open session may do it; the store decides which one does.
 * `isOpen` asks the app: only one it still has, and in which nothing runs, is opened again.
 */
export async function reviveOthers($: any, k: State, list: Beat[], now: number, stale: number, mayRun: (id: string) => boolean, isOpen: (b: Beat) => Promise<'closed' | 'running' | 'gone' | 'unknown'>, send: (b: Beat, text: string) => Promise<string | undefined>): Promise<Map<string, Revival>> {
  const known = new Map<string, Revival>()
  for (const b of list) {
    const key = 'g:' + b.id
    const c = await take($, key, { isVersioned: true })
    const r = (Array.isArray((c?.value as { steps?: unknown } | undefined)?.steps) ? undefined : c?.value) as Revival | undefined
    if (r) known.set(b.id, r)
    if (k.isTrial) continue
    if (now - b.at <= stale || !b.lid) continue
    const isPressed = r?.press !== undefined && now - r.press < 10 * MIN
    if (!isPressed && (!k.isOn || r?.no || !leftWork(b, now) || !mayRun(b.id))) continue
    if (!isPressed && r && now - r.at < REST[Math.min(r.n, REST.length - 1)]!) continue
    const end = b.go?.end
    // One that was waiting for a limit or a server is left until its time has come.
    if (!isPressed && !b.isMid && end) {
      const word = decide(b, b.go, { isOn: k.isOn, isAwaited: false, limits: (await take($, 'lim')) ?? [] }, now)
      if (word.do === 'later') continue
    }
    const word = await isOpen(b)
    if (word === 'gone' || word === 'unknown') continue
    if (word === 'running') {
      // The app says it runs and it writes nothing here. That may be a long command, so it is never cut: you decide.
      if (!isPressed && now - b.at > SILENT && !r?.no) {
        const no: Revival = { n: r?.n ?? 0, at: now, no: `The app says it runs, but it has not been heard of for ${Math.round((now - b.at) / MIN)} minutes. A long command may still be at work` }
        if ((await put($, key, no, { ifVersion: c?.version ?? 0 }))?.isSet !== false) known.set(b.id, no)
      }
      if (!isPressed) continue
    }
    const n = isPressed ? 1 : (r?.n ?? 0) + 1
    const mine: Revival = n > REST.length ? { n, at: now, no: 'It was opened again several times and closed each time before it finished a step' } : { n, at: now }
    if ((await put($, key, mine, { ifVersion: c?.version ?? 0 }))?.isSet === false) continue
    known.set(b.id, mine)
    if (mine.no) continue
    const g: Going = { ...(b.go ?? fresh()), end: { at: now, why: 'cut', ...(b.jobs?.length ? { lost: b.jobs } : {}) } }
    // It opens as if you had pressed Resume there. Its record is ready first, so the reply counts as one of these.
    await put($, 's:' + b.id, { ...b, isMid: undefined, isCut: undefined, state: 'rest', next: undefined, go: { ...g, sent: now } })
    const no = await send(b, goText(b, g))
    if (no === undefined) continue
    await put($, 's:' + b.id, { ...b, isCut: true, isMid: undefined })
    if (n >= REST.length) {
      const last: Revival = { n, at: now, no: `The app could not open it: ${no}` }
      await put($, key, last)
      known.set(b.id, last)
    }
  }
  return known
}

export const stepDone = (k: State) => { k.isAlive = true }
