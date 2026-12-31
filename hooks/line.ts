// The queue: how many sessions run at once, and in what order. One record in the store says who runs and
// who waits. It is changed only by compare-and-set, so no two sessions can take the same place. A session
// without a place is held at its own door, before its first request, and costs nothing until its turn.
import type { Beat } from './beat'
import { decide, leftWork, openOf, type Facts } from './going'
import { needsWord, resumeText, type Hold } from './pause'
import { isApp, STALE } from './roster'

export type Place = {
  id: string
  lid?: string
  title: string
  at: number
  /**
   * `run`: it has one of the places. `stop`: it lost its place and still counts until it has really stopped.
   * `wait`: its turn comes. `away`: it waits for you, is paused, or could not be opened; it keeps its spot in the order.
   */
  state: 'run' | 'stop' | 'wait' | 'away'
  /** When it got into this state. */
  since: number
  /** Its reply has begun since it got its place. */
  isBegun?: boolean
  /** When it was last set going, and how often without a reply. */
  woken?: number
  tries?: number
  /** Why it was set aside. */
  no?: string
  /** Its process ended then. */
  ended?: number
  /** For a session without this mod: since when the app has shown it at rest. */
  quiet?: number
}
export type Line = { isOn: boolean; most: number; /** Only sessions named "Lanterns test…" take part. */ isTrial?: boolean; list: Place[] }
/** What a press asks of the queue. */
export type LinePress = { do: 'on' | 'off' | 'more' | 'less' | 'up' | 'down' | 'first'; id?: string }

export const KEY = 'line'
const TEST = /^\W*Lanterns test/
const MIN = 60_000
/** A session that waits for you uses nothing. After this long the next one gets its place. */
export const ASKED = 2 * MIN
/** The same for one that waits for a command or a wake-up of its own. */
export const AWAITED = 15 * MIN
const TRIES = 3

// ---- the record, as plain functions ----

export const empty = (): Line => ({ isOn: false, most: 1, list: [] })
export const taken = (l: Line) => l.list.filter(p => p.state === 'run' || p.state === 'stop').length
/** Gives free places to those who wait, in order. Never takes one away. */
export function deal(l: Line, now: number) {
  if (!l.isOn) return
  let free = l.most - taken(l)
  for (const p of l.list) if (free > 0 && p.state === 'wait') { put(p, 'run', now); free-- }
}
export function put(p: Place, state: Place['state'], now: number) {
  p.state = state
  p.since = now
  for (const k of ['isBegun', 'woken', 'quiet'] as const) delete p[k]
  if (state !== 'away') delete p.no
}
/** Another number. With fewer places the last ones in the order stop, and wait for their turn. */
export function setMost(l: Line, most: number, now: number) {
  l.most = Math.max(1, Math.min(20, Math.round(most) || 1))
  let over = l.list.filter(p => p.state === 'run').length + l.list.filter(p => p.state === 'stop').length - l.most
  for (const p of [...l.list].reverse()) if (over > 0) { if (p.state === 'run') put(p, 'stop', now); if (p.state === 'stop') over-- }
}
/** Changes the order among those that do not run. */
export function move(l: Line, id: string, how: 'up' | 'down' | 'first') {
  const i = l.list.findIndex(p => p.id === id)
  const isFree = (p: Place) => p.state === 'wait' || p.state === 'away'
  if (i < 0 || !isFree(l.list[i]!)) return
  const p = l.list[i]!
  const others = l.list.map((q, k) => ({ q, k })).filter(x => isFree(x.q) && x.k !== i)
  const to = how === 'first' ? others.find(x => x.k < i) : how === 'up' ? others.filter(x => x.k < i).at(-1) : others.find(x => x.k > i)
  if (!to) return
  l.list.splice(i, 1)
  l.list.splice(to.k, 0, p)
}
/** Which one in the waiting row it is, from 1. */
export const spotOf = (l: Line | undefined, id: string) => (l?.isOn ? l.list.filter(p => p.state === 'wait').findIndex(p => p.id === id) + 1 : 0)
/** Whether a closed session left something for its turn. */
export const owes = (b: Beat, now: number) => b.handoff?.state !== 'done' && (b.isMid === true || b.isCut === true || (b.hold?.by === 'line' && needsWord(b)) || leftWork(b, now))

// ---- one session at its door ----

/** The session, and its hands in the app, as register.ts holds them. */
export type Desk = {
  k: State
  me: () => Beat | undefined
  isRetired: () => boolean
  turnId: () => string | undefined
  isHeld: () => boolean
  /** One of your own commands, such as handoff, is about to run or runs. */
  isCommand: () => boolean
  /** Helpers at work, or a message of its own on the way in. */
  isPending: () => boolean
  waits: () => number
  /** Commands, watches and wake-ups that bring it back by themselves. */
  awaited: () => number
  limits: () => Facts['limits']
  loadedAt: () => number
  wokeAt: () => number
  /** Shuts the door. With the time given, the hold stands at once, before anything is awaited. */
  hold: (at?: number) => Promise<void>
  save: () => Promise<void>
  /** Opens the door. Unless `isQuiet` it says so in the chat too; false when there was nothing to go on with. */
  lift: (isQuiet: boolean) => Promise<boolean>
  isOpen: (b: Beat) => Promise<'closed' | 'running' | 'gone' | 'unknown'>
  wake: (b: Beat, text: string) => Promise<string | undefined>
  /** Sessions without this mod, as the app shows them now. Undefined while it gives no answer. */
  far: () => Promise<Beat[] | undefined>
  holdFar: (b: Beat) => Promise<void>
  runFar: (b: Beat) => Promise<void>
}

/** What a loaded copy remembers: the record as last read, since when its session stands still, and records it could not find. */
export type State = { line?: Line; idleAt: number; missing: Map<string, number> }
export const newState = (): State => ({ idleAt: 0, missing: new Map() })
export const hasPlace = (k: State, id: string) => k.line?.isOn === true && k.line.list.some(p => p.id === id && p.state !== 'away')
/** This session has its turn in the queue: it goes on until it is finished. */
export const isRunning = (k: State, id: string | undefined) => k.line?.isOn === true && k.line.list.some(p => p.id === id && p.state === 'run')

export async function read($: any, k: State): Promise<Line | undefined> {
  // What cannot be read just now is taken to stand as it did.
  return (k.line = (await $.store.get(KEY).catch(() => k.line)) as Line | undefined)
}
/** One change of the record. The next in the row gets a free place in the same write. */
async function change($: any, k: State, fn: (l: Line, now: number) => boolean | void): Promise<Line | undefined> {
  for (let i = 0; i < 25; i++) {
    // All sessions write to one store, and it refuses one while another is at it.
    if (i > 0) await $.clock.sleep(10 + Math.floor(Math.random() * 30 * Math.min(i, 6)))
    const c = await $.store.get(KEY, { isVersioned: true }).catch(() => null)
    if (c === null) continue
    const l: Line = c?.value ? JSON.parse(JSON.stringify(c.value)) : empty()
    const now = await $.clock.now()
    if (fn(l, now) === false) return (k.line = c?.value as Line | undefined)
    deal(l, now)
    if ((await $.store.set(KEY, l, { ifVersion: c?.version ?? 0 }).catch(() => ({ isSet: false })))?.isSet === false) continue
    return (k.line = l)
  }
  return undefined
}
const placeOf = (l: Line | undefined, id: string) => l?.list.find(p => p.id === id)
const isMine = (l: Line, me: Beat, text = '') => !l.isTrial || TEST.test(me.title) || TEST.test(text) || placeOf(l, me.id) !== undefined
const drop = (id: string) => (l: Line) => { const n = l.list.length; l.list = l.list.filter(p => p.id !== id); return l.list.length !== n }
const setTo = (id: string, state: Place['state'], no?: string) => (l: Line, now: number) => {
  const p = placeOf(l, id)
  if (!p || (p.state === state && p.no === no)) return false
  put(p, state, now)
  if (no) p.no = no
}

/** Before a reply, and before each request of it: with a place it goes on, without one the door shuts. */
export async function enter($: any, d: Desk, text = '') {
  const me = d.me()
  if (!me || d.isRetired()) return
  const l = await read($, d.k)
  if (!l?.isOn || !isMine(l, me, text)) return
  const isCommand = d.isCommand()
  // Your own pause stands above the queue.
  if (d.isHeld() && me.hold?.by !== 'line' && !isCommand) return
  let p = placeOf(l, me.id)
  if (p?.state !== 'run' || !p.isBegun) {
    p = placeOf(await change($, d.k, (x, now) => {
      let q = placeOf(x, me.id)
      if (!q) x.list.push((q = { id: me.id, lid: me.lid, title: me.title, at: now, state: 'wait', since: now }))
      if (q.state === 'away') put(q, 'wait', now)
      deal(x, now)
      // A command you pressed runs at once. It takes a place all the same, so nothing else starts beside it.
      if (isCommand && q.state !== 'run') put(q, 'run', now)
      if (q.state !== 'run') return
      if (q.isBegun) return false
      q.isBegun = true
      delete q.tries
      delete q.ended
    }), me.id)
  }
  d.k.idleAt = 0
  if (p?.state === 'run') {
    if (d.isHeld() && me.hold?.by === 'line' && !isCommand) await d.lift(true)
  } else {
    const at = await $.clock.now()
    if (!d.isHeld()) void d.hold(at).catch(() => undefined)
  }
}

/** You pressed Resume on a session you had paused: it lines up instead of starting beside the others. */
export async function takes($: any, d: Desk): Promise<boolean> {
  const me = d.me()
  const l = await read($, d.k)
  if (!me || !l?.isOn || !isMine(l, me)) return false
  if (!d.isHeld()) await d.hold()
  if (!me.hold) return false
  me.hold.by = 'line'
  await d.save()
  await change($, d.k, (x, now) => {
    const q = placeOf(x, me.id)
    if (q) return q.state === 'away' ? put(q, 'wait', now) : false
    x.list.push({ id: me.id, lid: me.lid, title: me.title, at: now, state: 'wait', since: now })
  })
  return true
}

/** Twice a second: what the record says of this session is carried out, and what this session has come to is written there. */
export async function tick($: any, d: Desk) {
  const me = d.me()
  if (!me || d.isRetired()) return
  const l = await read($, d.k)
  const isLined = d.isHeld() && me.hold?.by === 'line'
  if (!l?.isOn) {
    // Switched off: what the queue held goes on by itself.
    if (isLined && me.hold!.isStopped) await d.lift(false)
    return
  }
  await own($, d, l, me, isLined)
  await lead($, d)
}

async function own($: any, d: Desk, l: Line, me: Beat, isLined: boolean) {
  const now = await $.clock.now()
  const p = placeOf(l, me.id)
  if (!p) {
    // Reopened under a new id, it takes over the place of its old self.
    if (me.lid && l.list.some(q => q.lid === me.lid)) return void (await change($, d.k, x => { const q = x.list.find(y => y.lid === me.lid); if (!q || placeOf(x, me.id)) return false; q.id = me.id; q.title = me.title }))
    if (isLined) return void (await change($, d.k, (x, t) => (placeOf(x, me.id) ? false : void x.list.push({ id: me.id, lid: me.lid, title: me.title, at: t, state: 'wait', since: t }))))
    if (!d.isHeld() && (d.turnId() !== undefined || d.isPending()) && isMine(l, me) && !(d.waits() > 0 && !d.isPending())) await enter($, d)
    return
  }
  if ((me.lid && p.lid !== me.lid) || p.title !== me.title) {
    await change($, d.k, x => { const q = placeOf(x, me.id); if (!q) return false; q.lid = me.lid; q.title = me.title; x.list = x.list.filter(y => y === q || !y.lid || y.lid !== q.lid) })
    return
  }
  if (d.isCommand()) return
  if (d.isHeld() && !isLined) {
    // Paused by you: its spot is kept, its place goes on once it has really stopped.
    if (p.state !== 'away' && (p.state === 'wait' || me.hold?.isStopped)) await change($, d.k, setTo(me.id, 'away'))
    return
  }
  if (p.state === 'stop') {
    if (!d.isHeld()) await d.hold()
    if (me.hold?.isStopped) await change($, d.k, setTo(me.id, 'wait'))
    return
  }
  if (p.state === 'wait') return d.isHeld() ? undefined : d.hold()
  if (p.state === 'away') return d.turnId() !== undefined && d.waits() === 0 && !d.isHeld() ? enter($, d) : undefined
  // It has its turn.
  if (isLined) {
    if (!me.hold!.isStopped) return
    if (me.handoff?.state === 'done') { await d.lift(true); return void (await change($, d.k, drop(me.id))) }
    // Opened just now by a message that is still on its way in: that one starts it.
    if (p.woken !== undefined && d.loadedAt() >= p.woken && now - p.woken < 30_000) return
    let n = 0
    await change($, d.k, (x, t) => { const q = placeOf(x, me.id); if (q?.state !== 'run') return false; n = q.tries = (q.tries ?? 0) + 1; q.woken = t; if (n > TRIES) { put(q, 'away', t); q.no = 'It could not be set going'; delete q.tries } })
    if (n === 0 || n > TRIES) return
    d.k.idleAt = 0
    if (!(await d.lift(false))) await change($, d.k, drop(me.id))
    return
  }
  await finishing($, d, me, p, now)
}

/** Whether the session with the turn is finished, or stands still without using anything. Either way the next one starts. */
async function finishing($: any, d: Desk, me: Beat, p: Place, now: number) {
  const isOpen = d.turnId() !== undefined
  if (d.isPending() || (isOpen && d.waits() === 0)) return void (d.k.idleAt = 0)
  if (!p.isBegun) {
    // Set going, and no reply has begun yet.
    if (now - Math.max(p.since, p.woken ?? 0, d.loadedAt()) < (me.isCut ? 5000 : MIN)) return
    return d.hold()
  }
  if (!isOpen && me.isCut) return d.hold()
  const word = isOpen ? undefined : decide(me, me.go, { isOn: true, isAwaited: d.awaited() > 0, limits: d.limits() }, now)
  if (word && (word.do === 'go' || word.do === 'later')) return void (d.k.idleAt = 0)
  if (d.k.idleAt === 0) return void (d.k.idleAt = now)
  // Long enough for the end of a reply to be written down.
  if (now - d.k.idleAt < 1000) return
  if (isOpen || (me.state === 'ask' && me.handoff?.state !== 'done')) {
    if (now - d.k.idleAt >= ASKED) await change($, d.k, setTo(me.id, 'away', 'It waits for you'))
    return
  }
  // A server left running after the last step is no reason to wait. Work it still needs is.
  if (d.awaited() > 0 && !(me.steps.length > 0 && openOf(me.steps) === 0) && me.go?.end?.why !== 'stopped') {
    if (now - d.k.idleAt >= AWAITED) await change($, d.k, setTo(me.id, 'away', 'It waits for its own background work'))
    return
  }
  d.k.idleAt = 0
  await change($, d.k, drop(me.id))
}

/** Its process ends: another session sees at once that nothing runs in it. */
export async function leaves($: any, d: Desk, isCleared: boolean) {
  const me = d.me()
  if (!me || d.isRetired() || !(await read($, d.k))?.isOn) return
  await change($, d.k, isCleared ? drop(me.id) : (l, now) => { const p = placeOf(l, me.id); if (!p) return false; p.ended = now })
}

// ---- looking after the row ----

/** Every four seconds one session, whichever comes first, looks after those that cannot do it themselves. */
async function lead($: any, d: Desk) {
  const now = await $.clock.now()
  if (now - d.loadedAt() < 4000 || now - d.wokeAt() < 90_000) return
  const c = await $.store.get('lineAt', { isVersioned: true })
  if (now - Number(c?.value ?? 0) < 4000) return
  if ((await $.store.set('lineAt', now, { ifVersion: c?.version ?? 0 }).catch(() => ({ isSet: false })))?.isSet === false) return
  const self = d.me()!.id
  for (const p of d.k.line?.list ?? []) if (p.id !== self && !isApp(p)) await lookAt($, d, p, now)
  await farOnes($, d, now)
}

async function lookAt($: any, d: Desk, p: Place, now: number) {
  const b = (await $.store.get('s:' + p.id)) as Beat | undefined
  if (!b) {
    // Archived or deleted. One that is just coming back under a new id gets a moment.
    if (!d.k.missing.has(p.id)) return void d.k.missing.set(p.id, now)
    if (now - d.k.missing.get(p.id)! >= 4000) { d.k.missing.delete(p.id); await change($, d.k, drop(p.id)) }
    return
  }
  d.k.missing.delete(p.id)
  const isClosed = now - b.at > STALE || (p.ended !== undefined && p.ended >= b.at)
  if (!isClosed) return
  if (p.state === 'away') {
    if (now - b.at > 24 * 60 * MIN) return void (await change($, d.k, drop(p.id)))
    // One that could not be opened is tried again now and then.
    if (p.no && b.state !== 'ask' && (!b.hold || b.hold.by === 'line') && owes(b, now) && now - p.since > 10 * MIN) await change($, d.k, setTo(p.id, 'wait'))
    return
  }
  if (b.hold && b.hold.by !== 'line') return void (await change($, d.k, setTo(p.id, 'away')))
  // Its process is gone, so nothing of it runs any more.
  if (p.state === 'stop') return void (await change($, d.k, setTo(p.id, 'wait')))
  if (p.state === 'wait') return
  if (!owes(b, now)) return void (await change($, d.k, drop(p.id)))
  if (p.woken !== undefined && now - p.woken < MIN) return
  const word = await d.isOpen(b)
  if (word === 'gone') return void (await change($, d.k, drop(p.id)))
  if (word === 'running') return
  if (word === 'unknown') return now - Math.max(p.since, p.woken ?? 0) > 3 * MIN ? void (await change($, d.k, setTo(p.id, 'away', 'The app does not say whether it is still there'))) : undefined
  let n = 0
  await change($, d.k, (l, t) => {
    const q = placeOf(l, p.id)
    if (q?.state !== 'run' || q.woken !== p.woken) return false
    n = q.tries = (q.tries ?? 0) + 1
    q.woken = t
  })
  if (n === 0) return
  const hold: Hold = b.hold ?? { at: now, by: 'line', isStopped: true, isMidway: true, jobs: [], held: 0 }
  const no = await d.wake(b, resumeText({ ...b, hold }, true))
  if (no === undefined && n <= TRIES) return
  await change($, d.k, (l, t) => {
    const q = placeOf(l, p.id)
    if (q?.state !== 'run') return false
    // Tried again in ten seconds, and after that the others go first.
    if (n < TRIES) q.woken = t - MIN + 10_000
    else { put(q, 'away', t); q.no = `The app could not open it: ${no ?? 'nothing began there'}`; delete q.tries }
  })
}

/** Sessions in which this mod is not loaded: the app stops them and sets them going. */
async function farOnes($: any, d: Desk, now: number) {
  const list = await d.far()
  if (!list) return
  for (const b of list) {
    const p = placeOf(d.k.line, b.id)
    const isAtWork = b.state === 'work' || (b.state === 'hold' && !b.hold?.isStopped)
    if (!p) {
      if (b.hold ? b.hold.by !== 'line' : !isAtWork || now - (b.since ?? now) < 5000) continue
      if (d.k.line?.isTrial && !TEST.test(b.title)) continue
      // It runs already, so without a free place it counts until it has stopped.
      await change($, d.k, (l, t) => { if (placeOf(l, b.id)) return false; const q: Place = { id: b.id, lid: b.lid, title: b.title, at: t, state: 'wait', since: t }; l.list.push(q); deal(l, t); if (q.state === 'wait' && isAtWork) put(q, 'stop', t) })
      continue
    }
    const isLined = b.hold?.by === 'line'
    if (b.hold && !isLined) { if (p.state !== 'away') await change($, d.k, setTo(p.id, 'away')); continue }
    if (p.state === 'away') { if (isAtWork || isLined) await change($, d.k, setTo(p.id, 'wait')); continue }
    const isMine = async () => { let is = false; await change($, d.k, (l, t) => { const q = placeOf(l, p.id); if (!q || q.woken !== p.woken) return false; q.woken = t; is = true }); return is }
    const isDue = p.woken === undefined || now - p.woken > 15_000
    if (p.state === 'run') {
      if (isLined) { if (isDue && (await isMine())) await d.runFar(b); continue }
      if (b.state === 'ask' && now - (p.quiet ?? now) >= ASKED) { await change($, d.k, setTo(p.id, 'away', 'It waits for you')); continue }
      if (isAtWork !== (p.quiet === undefined)) await change($, d.k, (l, t) => { const q = placeOf(l, p.id); if (!q) return false; if (isAtWork) delete q.quiet; else q.quiet = t })
      continue
    }
    if (isAtWork && !b.hold) { if (p.state === 'wait') await change($, d.k, setTo(p.id, 'stop')); if (isDue && (await isMine())) await d.holdFar(b) }
    else if (p.state === 'stop') await change($, d.k, setTo(p.id, 'wait'))
  }
  // No longer at work and not held: finished, closed or archived.
  for (const p of (d.k.line?.list ?? []).filter(p => isApp(p) && !list.some(b => b.id === p.id))) {
    if (p.quiet === undefined) await change($, d.k, (l, t) => { const q = placeOf(l, p.id); if (!q) return false; q.quiet = t })
    else if (now - p.quiet >= 8000 && now - (p.woken ?? 0) >= 15_000) await change($, d.k, drop(p.id))
  }
}

// ---- your presses ----

/** `at`: the sessions on the panel, for the order it starts with: those at work come first, the longest at it in front. */
export async function press($: any, k: State, p: LinePress, cards: Beat[], isTrial = false): Promise<Line | undefined> {
  return change($, k, (l, now) => {
    // A trial never touches the queue you have on.
    if (isTrial && l.isOn && !l.isTrial) return false
    if (p.do === 'on') {
      if (l.isOn) return false
      const isIn = (b: Beat) => now - b.at <= STALE && (!isTrial || TEST.test(b.title)) && (b.state === 'work' || b.state === 'ask' || (b.state === 'hold' && b.hold?.by !== 'line'))
      const rank = (b: Beat) => (b.state === 'work' ? 0 : b.state === 'ask' ? 1 : 2)
      l.isOn = true
      if (isTrial) l.isTrial = true
      else delete l.isTrial
      // Whatever runs counts until it has stopped, so nothing new starts beside it.
      l.list = cards.filter(isIn).sort((a, b) => rank(a) - rank(b) || (a.since ?? a.moved) - (b.since ?? b.moved)).map((b): Place => ({ id: b.id, lid: b.lid, title: b.title, at: now, state: b.state === 'work' ? 'run' : 'away', since: now, isBegun: true }))
      setMost(l, l.most, now)
    } else if (p.do === 'off') {
      if (!l.isOn) return false
      l.isOn = false
      delete l.isTrial
      l.list = []
    } else if (p.do === 'more' || p.do === 'less') setMost(l, l.most + (p.do === 'more' ? 1 : -1), now)
    else if (p.id) move(l, p.id, p.do)
  })
}
