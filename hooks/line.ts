// The queue: how many sessions run at once, and in what order. One record in a file of its own says who runs
// and who waits (linefile.ts says why not in the store). It is changed only by compare-and-set, so no two sessions can take the same place. A session
// without a place is held at its own door, before its first request, and costs nothing until its turn.
import type { Beat } from './beat'
import { decide, leftWork, openOf, type Facts } from './going'
import { look, put as write, signOf, signPath, soon, type Look, type Sign } from './linefile'
import { needsWord, resumeText, type Hold } from './pause'
import { isApp, STALE } from './roster'
import { take } from './store'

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
  /** For a session without this mod: the queue had the app stop it. */
  isHeld?: boolean
  /** For a session without this mod: since when the app has shown it at rest. */
  quiet?: number
}
export type Line = { isOn: boolean; most: number; /** Only sessions named "Lanterns test…" take part. */ isTrial?: boolean; /** Counts the changes, to tell the newer of two copies. */ rev?: number; /** Until then nobody new starts: the record was put back, and those at work say so first. */ calm?: number; /** How you put them, kept while the queue is off. */ order?: string[]; list: Place[] }
/** What a press asks of the queue. */
export type LinePress = { do: 'on' | 'off' | 'more' | 'less' | 'up' | 'down' | 'first'; id?: string; /** Nothing further that way. */ isEnd?: true }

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
  if (!l.isOn || (l.calm ?? 0) > now) return
  delete l.calm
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
/** The order as the panel shows it while the queue is off, and as turning it on takes it: as you put them, the rest by age. */
export function planned(l: Line | undefined, cards: Beat[], now: number): Place[] {
  const isIn = (b: Beat) => !b.isCut && (!l?.isTrial || TEST.test(b.title)) && (b.state === 'work' || b.state === 'ask' || (b.state === 'hold' && b.hold?.by !== 'line') || (b.state === 'rest' && b.handoff?.state !== 'done' && (b.helpers > 0 || b.next !== undefined)))
  const spot = (id: string) => { const i = l?.order?.indexOf(id) ?? -1; return i < 0 ? 1e9 : i }
  const list = cards.filter(isIn).sort((a, b) => spot(a.id) - spot(b.id) || a.startedAt - b.startedAt || (a.id < b.id ? -1 : 1))
  let free = l?.most ?? 1
  return list.map(b => ({ id: b.id, lid: b.lid, title: b.title, at: now, state: b.state === 'ask' || b.state === 'hold' ? 'away' : free-- > 0 ? 'run' : 'wait', since: now }))
}
/** One step up or down, or to the front of those that wait. One that waits and is put above a running one takes its place. */
export function move(l: Line, id: string, how: 'up' | 'down' | 'first', now: number) {
  const i = l.list.findIndex(p => p.id === id)
  if (i < 0) return
  if (how === 'first') {
    const to = l.list.findIndex(p => p.state === 'wait')
    if (to >= 0 && to < i) l.list.splice(to, 0, ...l.list.splice(i, 1))
    return
  }
  const k = how === 'up' ? i - 1 : i + 1
  if (k < 0 || k >= l.list.length) return
  const [up, down] = how === 'up' ? [l.list[i]!, l.list[k]!] : [l.list[k]!, l.list[i]!]
  l.list[Math.min(i, k)] = up
  l.list[Math.max(i, k)] = down
  if (up.state === 'wait' && down.state === 'run') put(down, 'stop', now)
}
/** Which one in the waiting row it is, from 1. */
export const spotOf = (l: Line | undefined, id: string) => (l?.isOn ? l.list.filter(p => p.state === 'wait').findIndex(p => p.id === id) + 1 : 0)
/** Whether a closed session left something for its turn. */
export const owes = (b: Beat, now: number) => b.handoff?.state !== 'done' && (b.isMid === true || b.isCut === true || (b.hold?.by === 'line' && needsWord(b)) || leftWork(b, now))

// ---- one session at its door ----

/** The session, and its hands in the app, as register.ts holds them. */
export type Desk = {
  k: State
  /** The folder with the queue's files. */
  dir: () => Promise<string>
  me: () => Beat | undefined
  isRetired: () => boolean
  /** Another open session started it: it takes no place of its own. */
  isKid?: () => boolean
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
  /** Ends what still runs behind the shut door. */
  stop: () => Promise<void>
  save: () => Promise<void>
  /** Your pause of this session is on its way in. */
  isPaused: () => Promise<boolean>
  /** The message that sets it going on, when nothing else sent it. */
  goOn: () => Promise<void>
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
export type State = {
  line?: Line
  version: number
  /** Whether the record was ever read here. Until then nobody can say that the door may stand open. */
  isKnown: boolean
  tornAt: number
  idleAt: number
  missing: Map<string, number>
  tickAt: number
  leadAt: number
  leadingAt: number
  /** What this session's own file holds, and since when. */
  sign?: string
  signAt: number
}
export const newState = (): State => ({ version: 0, isKnown: false, tornAt: 0, idleAt: 0, missing: new Map(), tickAt: 0, leadAt: 0, leadingAt: 0, signAt: 0 })
export const hasPlace = (k: State, id: string) => k.line?.isOn === true && k.line.list.some(p => p.id === id && p.state !== 'away')
/** This session has its turn in the queue: it goes on until it is finished. */
export const isRunning = (k: State, id: string | undefined) => k.line?.isOn === true && k.line.list.some(p => p.id === id && p.state === 'run')

const fileOf = async (d: Hands) => `${await d.dir()}/queue.json`
type Hands = Pick<Desk, 'k' | 'dir'>
/** The record as it stands. Undefined while it cannot be told: then it is taken to stand as it last did. */
async function see($: any, d: Hands): Promise<Look<Line>> {
  const k = d.k
  const l = await look<Line>($, await fileOf(d), k.isKnown && k.line ? { value: k.line, version: k.version } : undefined)
  if (l.is === 'torn') k.tornAt ||= await $.clock.now()
  if (l.is === 'known' || l.is === 'none') {
    k.isKnown = true
    k.tornAt = 0
    k.line = l.is === 'known' ? l.value : undefined
    k.version = l.is === 'known' ? l.version : 0
  }
  return l
}
export async function read($: any, d: Hands): Promise<Line | undefined> {
  await see($, d).catch(() => undefined)
  return d.k.line
}
/** One change of the record. The next in the row gets a free place in the same write. */
async function change($: any, d: Hands, fn: (l: Line, now: number) => boolean | void): Promise<Line | undefined> {
  const k = d.k
  const path = await fileOf(d)
  /** What the last try here was built on, when that try may have left the file half written. */
  let mine: { old: Line | undefined } | undefined
  for (let i = 0; i < 40; i++) {
    if (i > 0) await $.clock.sleep(10 + Math.floor(Math.random() * 25 * Math.min(i, 6)))
    const got = await see($, d).catch((): Look<Line> => ({ is: 'unknown' }))
    const now = await $.clock.now()
    let old: Line | undefined, version = 0
    if (got.is === 'known') { old = got.value; version = got.version }
    else if (got.is === 'torn' && mine) { old = mine.old; version = got.version }
    else if (got.is === 'torn' && now - k.tornAt > 3000) {
      // Whoever was writing it is gone. The last state known goes back in; what is off in it, the sessions put right.
      version = got.version
      old = k.line
      for (const n of [0, 1]) {
        const last = await look<Line>($, `${path}.${n}`).catch((): Look<Line> => ({ is: 'unknown' }))
        if (last.is === 'known' && (last.value.rev ?? 0) > (old?.rev ?? -1)) old = last.value
      }
      // Nothing to go by here. Another session may know; only when none did for a minute it starts anew, switched off.
      if (!old && now - k.tornAt < MIN) continue
    } else if (got.is !== 'none') continue
    const l: Line = old ? JSON.parse(JSON.stringify(old)) : empty()
    if (fn(l, now) === false && got.is !== 'torn') return old
    if (got.is === 'torn' && !mine) l.calm = now + 3000
    deal(l, now)
    l.rev = (l.rev ?? 0) + 1
    const next = await write($, path, l, version)
    mine = next === 'broken' ? { old } : undefined
    if (typeof next !== 'number') continue
    Object.assign(k, { line: l, version: next, isKnown: true, tornAt: 0 })
    void $.fs.write(`${path}.${l.rev % 2}`, JSON.stringify(l)).catch(() => undefined)
    return l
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
  let l = await read($, d)
  // Not told yet whether the queue is on: a moment later it is, and until then the door stays shut.
  for (let i = 0; i < 8 && !d.k.isKnown; i++) { await $.clock.sleep(100); l = await read($, d) }
  if (!d.k.isKnown) { const at = await $.clock.now(); return void (d.isHeld() || d.isCommand() || void d.hold(at).catch(() => undefined)) }
  if (!l?.isOn || d.isKid?.() || !isMine(l, me, text)) return
  const isCommand = d.isCommand()
  // Your own pause stands above the queue.
  if (d.isHeld() && me.hold?.by !== 'line' && !isCommand) return
  let p = placeOf(l, me.id)
  if (p?.state !== 'run' || !p.isBegun) {
    p = placeOf(await change($, d, (x, now) => {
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
  const l = await read($, d)
  if (!me || !l?.isOn || d.isKid?.() || !isMine(l, me)) return false
  if (!d.isHeld()) await d.hold()
  if (!me.hold) return false
  me.hold.by = 'line'
  void d.save()
  await change($, d, (x, now) => {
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
  const now = await $.clock.now()
  // One at a time. A call that never comes back does not end it for good.
  if (d.k.tickAt > 0 && now - d.k.tickAt < 60_000) return
  d.k.tickAt = now
  try {
    const l = await read($, d)
    if (!d.k.isKnown) return
    if (d.k.tornAt > 0 && now - d.k.tornAt > 3000) return void (await change($, d, () => true))
    if (l?.calm !== undefined && now >= l.calm) await change($, d, () => true)
    const isLined = d.isHeld() && me.hold?.by === 'line'
    if (!l?.isOn) {
      // Switched off: what the queue held goes on by itself.
      if (isLined && !me.hold!.isStopped) await d.stop()
      if (isLined && me.hold!.isStopped && !(await d.isPaused())) await d.lift(false)
      return void (await sign($, d, now, false))
    }
    await own($, d, l, me, isLined)
    await sign($, d, now, d.k.line?.list.some(p => p.id === me.id) === true)
    // Looking after the others asks the store and the app: this session's own turn does not wait for that.
    void lead($, d).catch(() => undefined)
  } finally {
    d.k.tickAt = 0
  }
}
/** This session's own file: written on every change that matters to the others, and every ten seconds as a sign of life. */
async function sign($: any, d: Desk, now: number, isIn: boolean) {
  const me = d.me()!
  const k = d.k
  const path = signPath(await d.dir(), me.id)
  if (!isIn) {
    if (k.sign !== undefined) { k.sign = undefined; await $.fs.remove(path).catch(() => undefined) }
    return
  }
  const is = JSON.stringify([me.state, d.turnId() !== undefined, me.isCut, me.hold, me.go, me.handoff, me.lid, me.steps.map(s => s.status)])
  if (is === k.sign && now - k.signAt < 10_000) return
  const isWritten = await $.fs.write(path, JSON.stringify(signOf(me, d.turnId() !== undefined, now))).then(() => true, () => false)
  if (isWritten) { k.sign = is; k.signAt = now }
}

async function own($: any, d: Desk, l: Line, me: Beat, isLined: boolean) {
  const now = await $.clock.now()
  const p = placeOf(l, me.id)
  if (!p) {
    // Reopened under a new id, it takes over the place of its old self.
    let old = ''
    if (me.lid && l.list.some(q => q.lid === me.lid)) return void (await change($, d, x => { const q = x.list.find(y => y.lid === me.lid); if (!q || placeOf(x, me.id)) return false; old = q.id; q.id = me.id; q.title = me.title }), old && (await $.fs.remove(signPath(await d.dir(), old)).catch(() => undefined)))
    if (isLined) return void (await change($, d, (x, t) => (placeOf(x, me.id) ? false : void x.list.push({ id: me.id, lid: me.lid, title: me.title, at: t, state: 'wait', since: t }))))
    if (!d.isHeld() && (d.turnId() !== undefined || d.isPending()) && isMine(l, me) && !(d.waits() > 0 && !d.isPending())) await enter($, d)
    return
  }
  if ((me.lid && p.lid !== me.lid) || p.title !== me.title) {
    await change($, d, x => { const q = placeOf(x, me.id); if (!q) return false; q.lid = me.lid; q.title = me.title; x.list = x.list.filter(y => y === q || !y.lid || y.lid !== q.lid) })
    return
  }
  if (d.isCommand()) return
  if (isLined && !me.hold!.isStopped) await d.stop()
  if (d.isHeld() && !isLined) {
    // Paused by you: its spot is kept, its place goes on once it has really stopped.
    if (p.state !== 'away' && (p.state === 'wait' || me.hold?.isStopped)) await change($, d, setTo(me.id, 'away'))
    return
  }
  if (p.state === 'stop') {
    if (!d.isHeld()) await d.hold()
    if (me.hold?.isStopped) await change($, d, setTo(me.id, 'wait'))
    return
  }
  if (p.state === 'wait') return d.isHeld() ? undefined : d.hold()
  // Set aside because it could not be opened, and here it is, opened some other way and waiting: back in the line.
  if (p.state === 'away' && isLined && /^The app (could not open it|does not say)/.test(p.no ?? '')) return void (await change($, d, setTo(me.id, 'wait')))
  if (p.state === 'away') return d.turnId() !== undefined && d.waits() === 0 && !d.isHeld() ? enter($, d) : undefined
  // It has its turn.
  if (isLined) {
    if (!me.hold!.isStopped) return
    if (me.handoff?.state === 'done') { await d.lift(true); return void (await change($, d, drop(me.id))) }
    // Opened just now by a message that is still on its way in: that one starts it.
    if (p.woken !== undefined && d.loadedAt() >= p.woken && now - p.woken < 30_000) return
    if (await d.isPaused()) return
    let n = 0
    await change($, d, (x, t) => { const q = placeOf(x, me.id); if (q?.state !== 'run') return false; n = q.tries = (q.tries ?? 0) + 1; q.woken = t; if (n > TRIES) { put(q, 'away', t); q.no = 'It could not be set going'; delete q.tries } })
    if (n === 0 || n > TRIES) return
    d.k.idleAt = 0
    if (!(await d.lift(false))) await change($, d, drop(me.id))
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
  const said = isOpen ? undefined : decide(me, me.go, { isOn: true, isAwaited: d.awaited() > 0, limits: d.limits() }, now)
  // A question gives its place to the next one; here it is left to you.
  const word: typeof said = said && said.do !== 'stop' && said.do !== 'none' && said.kind === 'ask' ? { do: 'none' } : said
  if (word && (word.do === 'go' || word.do === 'later')) {
    d.k.idleAt = 0
    // Its message was due a while ago: whatever sends it is stuck behind the store.
    if (word.do === 'go' && now - word.at > 8000 && (me.go?.sent === undefined || now - me.go.sent > MIN)) await d.goOn()
    return
  }
  if (d.k.idleAt === 0) return void (d.k.idleAt = now)
  // Long enough for the end of a reply to be written down.
  if (now - d.k.idleAt < 1000) return
  if (isOpen || (me.state === 'ask' && me.handoff?.state !== 'done')) {
    if (now - d.k.idleAt >= ASKED) await change($, d, setTo(me.id, 'away', 'It waits for you'))
    return
  }
  // A server left running after the last step is no reason to wait. Work it still needs is.
  if (d.awaited() > 0 && !(me.steps.length > 0 && openOf(me.steps) === 0) && me.go?.end?.why !== 'stopped') {
    if (now - d.k.idleAt >= AWAITED) await change($, d, setTo(me.id, 'away', 'It waits for its own background work'))
    return
  }
  d.k.idleAt = 0
  await change($, d, drop(me.id))
}

/** Its process ends: another session sees at once that nothing runs in it. */
export async function leaves($: any, d: Desk, isCleared: boolean) {
  const me = d.me()
  if (!me || d.isRetired() || d.k.line?.isOn !== true || !d.k.line.list.some(p => p.id === me.id)) return
  const now = await $.clock.now()
  d.k.sign = undefined
  // There is little time here, so its own file comes first: nobody else writes that one.
  await $.fs.write(signPath(await d.dir(), me.id), JSON.stringify(signOf(me, me.isCut === true, now, now))).catch(() => undefined)
  if (isCleared) await change($, d, drop(me.id))
}

// ---- looking after the row ----

/** Every four seconds one session, whichever comes first, looks after those that cannot do it themselves. */
async function lead($: any, d: Desk) {
  const now = await $.clock.now()
  if (now - d.loadedAt() < 4000 || now - d.wokeAt() < 90_000 || now - d.k.leadAt < 1000 || (d.k.leadingAt > 0 && now - d.k.leadingAt < 2 * MIN)) return
  d.k.leadAt = now
  const path = `${await d.dir()}/lead.json`
  const c = await look<number>($, path)
  if (c.is === 'unknown' || (c.is === 'known' && now - Number(c.value) < 4000 && now >= Number(c.value))) return
  if (typeof (await write($, path, now, c.is === 'none' ? 0 : c.version)) !== 'number') return
  d.k.leadingAt = now
  const self = d.me()!.id
  for (const p of d.k.line?.list ?? []) if (p.id !== self && !isApp(p)) await lookAt($, d, p, now).catch(() => undefined)
  await lost($, d, now).catch(() => undefined)
  await farOnes($, d, now).catch(() => undefined)
  d.k.leadingAt = 0
}

/** A session writes its own file every ten seconds. Without a word for this long, its process is gone. */
const SILENT = 45_000
/** Takes out one whose process is gone, with what it left. */
async function forget($: any, d: Desk, id: string) {
  if (await change($, d, drop(id))) await $.fs.remove(signPath(await d.dir(), id)).catch(() => undefined)
}
/** A closed session with work left and no place in the row: a change of the record was lost with its writer. It lines up again. */
async function lost($: any, d: Desk, now: number) {
  const dir = await d.dir()
  for (const x of (await $.fs.list(dir)) as { name: string; kind: string }[]) {
    if (!/^s-.*\.json$/.test(x.name) || d.k.line?.list.some(p => signPath('', p.id) === '/' + x.name)) continue
    const f = await look<Sign>($, `${dir}/${x.name}`)
    if (f.is !== 'known' || f.value?.v !== 1 || (!f.value.ended && now - f.value.at <= SILENT)) continue
    const b = f.value
    if (!owes(b, now) || (b.hold && b.hold.by !== 'line') || d.k.line?.list.some(p => p.lid && p.lid === b.lid)) await $.fs.remove(`${dir}/${x.name}`).catch(() => undefined)
    else await change($, d, (l, t) => (placeOf(l, b.id) ? false : void l.list.push({ id: b.id, lid: b.lid, title: b.title, at: t, state: 'wait', since: t })))
  }
}
async function lookAt($: any, d: Desk, p: Place, now: number) {
  const path = signPath(await d.dir(), p.id)
  const f = await look<Sign>($, path)
  if (f.is === 'unknown') return
  const own = f.is === 'known' && f.value?.v === 1 ? f.value : undefined
  if (own && !own.ended && now - own.at <= SILENT) return void d.k.missing.delete(p.id)
  // Its own file is silent or was never written: the record in the store may know more, if it answers.
  const held = await soon($, take($, 's:' + p.id) as Promise<Beat | undefined>, 2000)
  const s = held?.v
  const b: Sign | undefined = own && s ? (own.at >= s.at ? own : s) : own ?? s
  if (!b) {
    if (!held) return
    // Archived or deleted. One that is just coming back under a new id gets a moment.
    if (!d.k.missing.has(p.id)) return void d.k.missing.set(p.id, now)
    if (now - d.k.missing.get(p.id)! >= 4000) { d.k.missing.delete(p.id); await forget($, d, p.id) }
    return
  }
  d.k.missing.delete(p.id)
  if (!b.ended && now - b.at <= (b === own ? SILENT : STALE)) return
  if (p.state === 'away') {
    if (now - b.at > 24 * 60 * MIN) return void (await forget($, d, p.id))
    // One that could not be opened is tried again now and then.
    if (p.no && b.state !== 'ask' && (!b.hold || b.hold.by === 'line') && owes(b, now) && now - p.since > 10 * MIN) await change($, d, setTo(p.id, 'wait'))
    return
  }
  if (b.hold && b.hold.by !== 'line') return void (await change($, d, setTo(p.id, 'away')))
  // Its process is gone, so nothing of it runs any more.
  if (p.state === 'stop') return void (await change($, d, setTo(p.id, 'wait')))
  if (p.state === 'wait') return
  if (!owes(b, now)) return void (await forget($, d, p.id))
  if (p.woken !== undefined && now - p.woken < MIN) return
  const word = await d.isOpen(b)
  if (word === 'gone') return void (await forget($, d, p.id))
  if (word === 'running') return
  if (word === 'unknown') return now - Math.max(p.since, p.woken ?? 0) > 3 * MIN ? void (await change($, d, setTo(p.id, 'away', 'The app does not say whether it is still there'))) : undefined
  let n = 0
  await change($, d, (l, t) => {
    const q = placeOf(l, p.id)
    if (q?.state !== 'run' || q.woken !== p.woken) return false
    n = q.tries = (q.tries ?? 0) + 1
    q.woken = t
  })
  if (n === 0) return
  const hold: Hold = b.hold ?? { at: now, by: 'line', isStopped: true, isMidway: true, jobs: [], held: 0 }
  const no = await d.wake(b, resumeText({ ...b, hold }, true))
  if (no === undefined && n <= TRIES) return
  await change($, d, (l, t) => {
    const q = placeOf(l, p.id)
    if (q?.state !== 'run') return false
    // Tried again in ten seconds, and after that the others go first.
    if (n < TRIES) q.woken = t - MIN + 10_000
    else { put(q, 'away', t); q.no = `The app could not open it: ${no ?? 'nothing began there'}`; delete q.tries }
  })
}

const heldBeat = (p: Place, now: number): Beat => ({ v: 1, id: p.id, lid: p.lid, title: p.title, folder: '', state: 'hold', hold: { at: now, by: 'line', isStopped: true, isMidway: true, jobs: [], held: 0 }, at: now, moved: now, startedAt: now, ms: 0, turn: 0, steps: [], first: 0, helpers: 0 })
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
      await change($, d, (l, t) => { if (placeOf(l, b.id)) return false; const q: Place = { id: b.id, lid: b.lid, title: b.title, at: t, state: 'wait', since: t }; l.list.push(q); deal(l, t); if (q.state === 'wait' && isAtWork) put(q, 'stop', t) })
      continue
    }
    const isLined = p.isHeld === true || b.hold?.by === 'line'
    if (b.hold && !isLined) { if (p.state !== 'away') await change($, d, setTo(p.id, 'away')); continue }
    if (p.state === 'away') { if (isAtWork || isLined) await change($, d, setTo(p.id, 'wait')); continue }
    const isMine = async () => { let is = false; await change($, d, (l, t) => { const q = placeOf(l, p.id); if (!q || q.woken !== p.woken) return false; q.woken = t; is = true }); return is }
    const note = (isHeld: boolean) => change($, d, l => { const q = placeOf(l, p.id); if (!q) return false; if (isHeld) q.isHeld = true; else delete q.isHeld })
    const isDue = p.woken === undefined || now - p.woken > 15_000
    if (p.state === 'run') {
      if (isLined) { if (isDue && (await isMine())) { await d.runFar({ ...b, hold: b.hold ?? { at: now, by: 'line', isStopped: true, isMidway: true, jobs: [], held: 0 } }); await note(false) } continue }
      if (b.state === 'ask' && now - (p.quiet ?? now) >= ASKED) { await change($, d, setTo(p.id, 'away', 'It waits for you')); continue }
      if (isAtWork !== (p.quiet === undefined)) await change($, d, (l, t) => { const q = placeOf(l, p.id); if (!q) return false; if (isAtWork) delete q.quiet; else q.quiet = t })
      continue
    }
    if (isAtWork && !b.hold) { if (p.state === 'wait') await change($, d, setTo(p.id, 'stop')); if (isDue && (await isMine())) { await note(true); await d.holdFar(b) } }
    else if (p.state === 'stop') await change($, d, setTo(p.id, 'wait'))
  }
  // No longer at work and not held: finished, closed or archived.
  for (const p of (d.k.line?.list ?? []).filter(p => isApp(p) && !list.some(b => b.id === p.id))) {
    if (p.isHeld) {
      // At rest because the queue had it stopped: it is not over, only out of the app's sight as being at work.
      const b = heldBeat(p, now)
      if (p.state === 'stop') await change($, d, setTo(p.id, 'wait'))
      else if (p.state === 'run' && (p.woken === undefined || now - p.woken > 15_000)) {
        await change($, d, (l, t) => { const q = placeOf(l, p.id); if (!q) return false; q.woken = t; delete q.isHeld; delete q.quiet })
        await d.runFar(b)
      }
      continue
    }
    if (p.quiet === undefined) await change($, d, (l, t) => { const q = placeOf(l, p.id); if (!q) return false; q.quiet = t })
    else if (now - p.quiet >= 8000 && now - (p.woken ?? 0) >= 15_000) await change($, d, drop(p.id))
  }
}

// ---- your presses ----

/** `cards`: the sessions on the panel, for the order while the queue is off. */
export async function press($: any, d: Hands, p: LinePress, cards: Beat[], isTrial = false): Promise<Line | undefined> {
  return change($, d, (l, now) => pressed(l, now, p, cards, isTrial))
}
/** What a press makes of the queue. The panel draws this at once, while the queue's file is still being changed. */
export function pressed(l: Line, now: number, p: LinePress, cards: Beat[], isTrial = false): boolean | void {
    // A trial never touches the queue you have on.
    if (isTrial && l.isOn && !l.isTrial) return false
    if (p.do === 'on') {
      if (l.isOn) return false
      if (isTrial) l.isTrial = true
      l.list = planned(l, cards, now)
      l.isOn = true
      // Whatever runs counts until it has stopped, so nothing new starts beside it.
      for (const q of l.list) if (q.state !== 'away') { if (q.state === 'wait') q.state = 'stop'; q.isBegun = true }
      return
    }
    if (p.do === 'off') {
      if (!l.isOn) return false
      // The order stays as it was, for the next time.
      l.order = [...new Set([...l.list.map(q => q.id), ...(l.isTrial ? l.order ?? [] : [])])].slice(0, 100)
      l.isOn = false
      delete l.isTrial
      l.list = []
      return
    }
    if (p.do === 'more' || p.do === 'less') return setMost(l, l.most + (p.do === 'more' ? 1 : -1), now)
    if (!p.id) return false
    if (l.isOn) return move(l, p.id, p.do, now)
    const x: Line = { ...l, list: planned(l, cards, now) }
    if (p.do === 'first') { const i = x.list.findIndex(q => q.id === p.id); if (i > 0) x.list.unshift(...x.list.splice(i, 1)) } else move(x, p.id, p.do, now)
    l.order = x.list.map(q => q.id).slice(0, 100)
}
