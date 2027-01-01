// Sub-agents: how many a session may run side by side, set on its card or for all sessions at once, and Stop agents.
// The number stands in the store. Each session reads it itself, hears of it once beside something it reads anyway,
// and ends its own sub-agents when you press Stop. Its main reply is never stopped for any of this.
import type { Beat } from './beat'
import type { Step } from './estimate'
import { isOver, type Job } from './pause'
import { applyTool, isPlanTool } from './plan'
import { drop, keysIn, put, take } from './store'
import { isPerMessage, isSame } from './models'
import { newStream, streamed, type Stream } from './stream'
import { doing } from './words'

/** What you last chose, for one session (`ag:<session id>`) or for all of them (`ag:all`). n = 0: none. */
export type Crew = { n: number; at: number; /** The session whose panel was pressed. */ by: string; /** When you last pressed Stop agents. */ stopAt?: number }
/** What a session has done about it (`agt:<session id>`), written by that session alone. */
export type Told = {
  /** The number it was last told. */
  n?: number
  /** The Stop it was told of, and the Stop it has carried out. */
  stopped?: number
  handled?: number
  /** Sub-agents a Stop ended that it has not been told of yet, by name. */
  ended?: string[]
}
/** One row under a session. Same shape as in kids.ts, which draws them. */
export type Kid = { id: string; kind: 'agent' | 'session' | 'run' | 'job'; name: string; state: 'work' | 'wait' | 'done' | 'failed' | 'stopped'; model?: string; effort?: string; since?: number; doing?: string; pct?: number; done?: number; of?: number }
/** A press: one more or fewer, or Stop agents. */
export type CrewPress = { by: number } | { isStop: true }

export const ALL = 'all'
export const crewKey = (id: string) => 'ag:' + id
export const toldKey = (id: string) => 'agt:' + id

/** What holds for a session: the newer of its own number and the one for all, and the latest Stop of either. */
export function orderFor(own: Crew | undefined, all: Crew | undefined): Crew | undefined {
  const last = own && all ? (own.at >= all.at ? own : all) : own ?? all
  if (!last) return undefined
  const stopAt = Math.max(own?.stopAt ?? 0, all?.stopAt ?? 0)
  return { ...last, stopAt: stopAt > 0 ? stopAt : undefined }
}
export function pressed(old: Crew | undefined, p: CrewPress, now: number, by: string): Crew {
  const at = Math.max(now, (old?.at ?? 0) + 1)
  if ('isStop' in p) return { n: 0, at, by, stopAt: at }
  return { n: Math.max(0, (old?.n ?? 0) + p.by), at, by, ...(old?.stopAt ? { stopAt: old.stopAt } : {}) }
}
/** What the session still has to hear. A Stop from before it began is not its business. */
export function wordDue(o: Crew | undefined, t: Told, startedAt: number): 'stop' | 'number' | undefined {
  if (!o) return undefined
  if (o.stopAt !== undefined && o.stopAt > Math.max(t.stopped ?? 0, startedAt)) return 'stop'
  return o.n !== (t.n ?? 0) ? 'number' : undefined
}

// ---- its words: prose without lists, because a list in a message would be taken for the session's steps ----

const FROM = 'From the Lanterns panel, set by the user: '
export const numberText = (n: number) => n === 0
  ? `${FROM}use no sub-agents from now on. Let any that still run finish, take in their results, and do the rest yourself.`
  : `${FROM}run up to ${n} sub-agent${n === 1 ? '' : 's'}${n === 1 ? '' : ' side by side'} so that your steps get done faster. This is not a stop: finish the action you are on first. Give each sub-agent exactly ONE open step of your list that does not depend on a step still open and touches no file that you or another sub-agent touches. Where they write code in one repository, give each its own git worktree. Start each in the background, with a complete brief: the goal, the files, the rules that hold, what is already known, and the check that proves it done. Begin its description with the step it works on, in a few plain words, because the user sees that as its name. Choose for each the cheapest model and effort that is good enough for its step: a small model at low effort for lookups, renames and edits in one file; a middle model for a bounded feature or fix; the strongest model at high effort only for design, concurrency, security and migrations. When one is finished, start the next open step that fits, up to ${n} at a time. While they run, work on a step of your own or wait, and look in on them only now and then, to help one that is stuck, without reading all they write. Merge and check each result yourself before you tick its step. Your own step list stays the truth. If no open step fits, run fewer.`
export function stopText(ended: string[], n: number): string {
  if (ended.length === 0 && n === 0) return `${FROM}the user stopped the use of sub-agents, here and now. None is running. This does not stop you: do every step yourself, and start no sub-agents until the user sets a number again.`
  const which = ended.length > 0 ? ` These were ended: ${ended.slice(0, 12).join('; ')}${ended.length > 12 ? `; and ${ended.length - 12} more` : ''}.` : ''
  return `${FROM}the user stopped your sub-agents. None is running now.${which} This does not stop you. Read what each one left, its output and its worktree or branch, keep what is good, and go on with their steps yourself from exactly where they stopped. Redo nothing that is done, and lose nothing.${n > 0 ? `\n\n${numberText(n)}` : ' Start no sub-agents until the user sets a number again.'}`
}

// ---- the rows under a session ----

const KEPT = 180_000
const MOST = 30
export const isLiveKid = (k: Kid) => k.state === 'work' || k.state === 'wait'
/** Somewhere a sub-agent is at work: then the panel reads the others at its quick pace, also with many sessions about. */
export const isCrewAtWork = (beats: Beat[]) => beats.some(b => b.kids?.some(k => k.kind === 'agent' && k.state === 'work'))
/** What it is for, in a few clear words: whole words only, and never an id. */
export function nameOf(description: unknown, type?: unknown): string {
  const t = String(description ?? '').replace(/[`*_#]/g, '').replace(/\s+/g, ' ').trim()
  const isId = t === '' || /^[\w-]*\d[\w-]*$/.test(t) && !/[a-z]{3}/i.test(t.replace(/[a-f0-9-]{6,}/gi, '')) || /^(agent|task)[-_]?[a-z0-9]*$/i.test(t)
  if (isId) { const k = String(type ?? '').split(':').pop()!.replace(/[-_]/g, ' ').trim(); return k && !/^(general purpose|fork|teammate|claude)$/i.test(k) ? `${k[0]!.toUpperCase()}${k.slice(1)} sub-agent` : 'Sub-agent' }
  const words = t.split(' ')
  let out = ''
  for (const w of words) { if (out !== '' && out.length + w.length > 59) break; out = out === '' ? w.slice(0, 60) : `${out} ${w}` }
  out = out.replace(/[\s,;:.(-]+$/, '')
  return out[0]!.toUpperCase() + out.slice(1)
}
const STATES: Record<string, Kid['state']> = { running: 'work', pending: 'wait', waiting: 'wait', idle: 'wait', completed: 'done', failed: 'failed', killed: 'stopped' }
type Agent = { id: string; description?: string; type?: string; status: string; model?: string; startTime?: number; lastRequest?: { model?: string; effort?: string | number } }
/** A level as the request carries it. None sent: nothing is said. */
const levelOf = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : typeof v === 'number' ? String(v) : undefined)
export const isAlive = (a: { status: string }) => STATES[a.status] === 'work' || STATES[a.status] === 'wait'

// ---- inside the session ----

/** What a sub-agent was last heard to do, and what its last request asked for. */
export type Heard = { doing: string; steps: Step[]; model?: string; effort?: string; stream?: Stream }
/** What a loaded copy remembers. What has to outlive it stands in the store. */
export type Crewing = {
  all?: Crew
  own: Map<string, Crew>
  mine?: Told
  /** Sub-agents a Stop is ending: none of them gets another request or tool. */
  cut: Set<string>
  halted: Set<string>
  rows: Map<string, { kid: Kid; end?: number }>
  heard: Map<string, Heard>
  sig: string
  readAt: number
  listAt: number
  /** When the sub-agents' rows last changed, until that stands in the store. */
  owed?: number
  /** How many ran when the list was last read: a change is looked at once. */
  many: number
  wroteAt: number
  isListed: boolean
  isBusy: boolean
  notBefore: number
  tries: number
  writing: Promise<unknown>
  /** The reply in which it was last told, until that reply has ended well. */
  toldIn?: string
}
export const newCrew = (): Crewing => ({ own: new Map(), cut: new Set(), halted: new Set(), rows: new Map(), heard: new Map(), sig: '', readAt: 0, listAt: 0, many: 0, wroteAt: 0, isListed: false, isBusy: false, notBefore: 0, tries: 0, writing: Promise.resolve() })
export type CrewSeat = {
  k: Crewing
  me: () => Beat | undefined
  turnId: () => string | undefined
  isRetired: () => boolean
  /** Paused, in a command, handing off, or waiting for your answer: nothing starts a reply then. */
  isShut: () => boolean
  jobs: Map<string, Job>
  helpers: Set<string>
  root: () => Promise<string>
  touch: () => void
  save: () => Promise<void>
  say: (text: string) => void
}
const mineOrder = (seat: CrewSeat) => orderFor(seat.k.own.get(seat.me()?.id ?? ''), seat.k.all)
const dueNow = (seat: CrewSeat) => { const me = seat.me(); return me && seat.k.mine ? wordDue(mineOrder(seat), seat.k.mine, me.startedAt) : undefined }
/** Your press may be newer here than in the store. */
const fresher = (a: Crew | undefined, b: Crew | undefined) => (a && b ? (a.at >= b.at ? a : b) : a ?? b)

/** One small file whose change says that something was pressed: cheap to look at twice a second, unlike the shared store. */
const bell = async (seat: Pick<CrewSeat, 'root'>) => `${await seat.root()}/lanterns/agents.txt`
async function look($: any, seat: CrewSeat, now: number) {
  const k = seat.k, id = seat.me()!.id
  const st = (await $.fs.stat(await bell(seat)).catch(() => undefined)) as { mtimeMs?: number; size?: number; version?: unknown } | undefined
  const sig = st ? `${st.mtimeMs}|${st.size}|${st.version}` : ''
  if (sig === k.sig && k.mine && now - k.readAt < 5000) return
  const [all, own] = (await Promise.all([take($, crewKey(ALL)), take($, crewKey(id))])) as (Crew | undefined)[]
  k.mine ??= ((await take($, toldKey(id))) as Told | undefined) ?? {}
  k.all = fresher(k.all, all)
  const mine = fresher(k.own.get(id), own)
  if (mine) k.own.set(id, mine)
  k.sig = sig
  k.readAt = now
}
/** What it has heard and done, for the panel. */
function mark(seat: CrewSeat) {
  const me = seat.me(), t = seat.k.mine
  if (!me || !t) return
  const next = { n: t.n, stopped: t.handled }
  if (JSON.stringify(next) === JSON.stringify(me.agents)) return
  me.agents = next
  seat.touch()
}
async function stopTask($: any, id: string): Promise<string | undefined> {
  const r = await $.tool.call({ tool: 'TaskStop', task_id: id }).catch((err: unknown) => ({ deny: String(err) }))
  const no = r?.deny ?? (r?.isError ? r.text ?? 'it said no' : undefined)
  return no === undefined || isOver(String(no)) ? undefined : String(no)
}
async function agentsOf($: any): Promise<Agent[]> {
  return (await $.agent.list().catch(() => [])) as Agent[]
}
/** Ends every sub-agent and workflow of this session, side by side. Commands and watches run on. */
async function end($: any, seat: CrewSeat, isAll: boolean) {
  const k = seat.k, me = seat.me()!, o = mineOrder(seat)
  const live = (await agentsOf($)).filter(isAlive)
  // One that has ended may be woken again later under the same id, so it is let off the list then.
  for (const id of [...k.cut]) if (!live.some(a => a.id === id) && !seat.jobs.has(id)) k.cut.delete(id)
  const list = [
    ...live.map(a => ({ id: a.id, what: nameOf(a.description, a.type) })),
    ...[...seat.jobs].filter(([id, j]) => (j.kind === 'helper' || j.kind === 'workflow') && !live.some(a => a.id === id)).map(([id, j]) => ({ id, what: nameOf(j.what) })),
  ].filter(x => isAll || k.cut.has(x.id))
  const fresh = list.filter(x => !k.cut.has(x.id))
  // From here on none of them gets another request to the model, whatever the app does about the rest.
  for (const x of fresh) { k.cut.add(x.id); k.halted.add(x.id) }
  const isFirst = isAll && (k.mine!.handled ?? 0) < (o?.stopAt ?? 0)
  if (isFirst) { k.tries = 0; k.notBefore = 0 }
  if (isFirst || fresh.length > 0) k.mine = { ...k.mine, handled: o?.stopAt, ended: [...(k.mine!.ended ?? []), ...fresh.map(x => x.what)] }
  await Promise.all(list.map(async x => {
    const no = await stopTask($, x.id)
    if (no !== undefined) return seat.say(`sub-agent not stopped yet: ${no.slice(0, 160)}`)
    seat.jobs.delete(x.id)
    seat.helpers.delete(x.id)
  }))
  me.helpers = seat.helpers.size
  if (!isFirst && fresh.length === 0) return
  k.listAt = 0
  await put($, toldKey(me.id), k.mine)
  mark(seat)
}

/** The rows under this session, from the app's own list of its sub-agents and from its background jobs. */
async function listKids($: any, seat: CrewSeat, now: number) {
  const k = seat.k, me = seat.me()!
  const isQuiet = seat.helpers.size === 0 && seat.jobs.size === 0 && k.rows.size === 0
  const many = seat.helpers.size + seat.jobs.size
  if (many === k.many && now - k.listAt < (isQuiet ? 5000 : 2000)) return
  k.listAt = now
  k.many = many
  const list = await agentsOf($)
  const there = new Set<string>()
  const set = (kid: Kid) => {
    there.add(kid.id)
    const old = k.rows.get(kid.id)
    // Finished before this copy began to look: old news.
    if (!old && !isLiveKid(kid) && !k.isListed) return
    k.rows.set(kid.id, { kid, end: isLiveKid(kid) ? undefined : old?.end ?? now })
  }
  for (const a of list) {
    const h = k.heard.get(a.id)
    const steps = (h?.steps ?? []).filter(s => s.status !== 'skip')
    const state = !isAlive(a) && k.halted.has(a.id) ? 'stopped' : STATES[a.status] ?? 'work'
    // From its own requests. After a reload the app's note of its last one stands in.
    const model = h?.model ?? a.lastRequest?.model ?? a.model
    const effort = h?.model !== undefined ? h.effort : levelOf(a.lastRequest?.effort)
    if (isAlive(a) && !k.cut.has(a.id)) k.halted.delete(a.id)
    set({
      id: a.id, kind: 'agent', name: nameOf(a.description, a.type), state,
      ...(model ? { model: String(model) } : {}), ...(effort ? { effort } : {}), ...(typeof a.startTime === 'number' ? { since: a.startTime } : {}),
      ...(h?.doing && (state === 'work' || state === 'wait') ? { doing: h.doing } : {}),
      ...(steps.length > 0 ? { done: steps.filter(s => s.status === 'done').length, of: steps.length } : {}),
    })
  }
  for (const [id, j] of seat.jobs) if (!there.has(id)) set({ id, kind: 'job', name: nameOf(j.name ?? j.what), state: 'work', ...(j.at ? { since: j.at } : {}) })
  for (const [id, r] of k.rows) {
    if (!there.has(id) && isLiveKid(r.kid)) { const { doing: _, ...kid } = r.kid; k.rows.set(id, { kid: { ...kid, state: k.halted.has(id) ? 'stopped' : 'done' }, end: now }) }
    else if (r.end !== undefined && now - r.end > KEPT) { k.rows.delete(id); k.heard.delete(id); k.halted.delete(id) }
  }
  k.isListed = true
  const all = [...k.rows.values()].sort((a, b) => Number(isLiveKid(b.kid)) - Number(isLiveKid(a.kid)) || (b.end ?? 0) - (a.end ?? 0))
    .slice(0, Math.max(MOST, [...k.rows.values()].filter(r => isLiveKid(r.kid)).length)).map(r => r.kid).sort((a, b) => (a.since ?? 0) - (b.since ?? 0) || (a.id < b.id ? -1 : 1))
  const next = all.length > 0 ? all : undefined
  if (JSON.stringify(next) === JSON.stringify(me.kids)) return
  // What each does changes all the time: on its own that is worth a write only now and then.
  const bare = (l: Kid[] | undefined) => JSON.stringify(l?.map(({ doing: _, ...x }) => x))
  // Left as it was, it is looked at again at the next tick.
  if (bare(next) === bare(me.kids) && now - k.wroteAt < 1000) return void (k.listAt = 0)
  const isCrew = [...(next ?? []), ...(me.kids ?? [])].some(x => x.kind === 'agent')
  me.kids = next
  k.wroteAt = now
  seat.touch()
  // Other panels read it from the store: what a sub-agent does goes there at once.
  if (isCrew) { k.owed = now; await seat.save() }
}
const heardOf = (k: Crewing, id: string): Heard => k.heard.get(id) ?? { doing: '', steps: [] }
/** A request of a sub-agent: the model and the effort it goes out with. */
export function heardStep(k: Crewing, e: any) {
  const old = heardOf(k, e.agentId), model = String(e.model ?? '')
  if (model === '') return
  // On a model that takes effort per message, a level on tool results alone is not sent.
  const isHeld = isPerMessage(model) && e.index !== 0 && old.effort !== undefined && isSame(old.model, model)
  k.heard.set(e.agentId, { ...old, model, effort: isHeld ? old.effort : levelOf(e.effort), stream: newStream() })
  k.listAt = 0
}
/** A piece of its reply as it streams in: the latest words of what it writes or thinks. */
export function heardChunk(k: Crewing, id: string, chunk: unknown) {
  const h = k.heard.get(id)
  if (!h?.stream) return
  const words = streamed(h.stream, chunk)
  if (words === '' || h.stream.kind === 'tool') return
  const flat = words.replace(/[`*#]+/g, '').replace(/\s+/g, ' ').trim()
  const lead = flat.startsWith('Thinking: ') ? 'Thinking: ' : ''
  const tail = flat.slice(lead.length)
  k.heard.set(id, { ...h, doing: lead + (tail.length > 90 ? '…' + tail.slice(-90).replace(/^\S*\s/, '') : tail) })
  k.listAt = 0
}
/** The model that answered, where another one stood in. */
export function heardAnswer(k: Crewing, id: string, model: unknown) {
  const h = k.heard.get(id)
  if (h && typeof model === 'string' && model && !isSame(h.model, model)) { k.heard.set(id, { ...h, model }); k.listAt = 0 }
}
/** A tool a sub-agent uses: its latest action, and its own step list where it keeps one. */
export function heardFrom(k: Crewing, e: any, now: number) {
  const old = heardOf(k, e.agentId)
  k.listAt = 0
  if (isPlanTool(String(e.tool))) k.heard.set(e.agentId, { ...old, steps: applyTool(old.steps, String(e.tool), e, undefined, now) })
  else k.heard.set(e.agentId, { ...old, doing: doing(String(e.tool), e).slice(0, 120) })
}

/** Twice a second in every session: what you pressed, the sub-agents a Stop ends, and the rows. */
export async function tickCrew($: any, seat: CrewSeat) {
  const k = seat.k
  if (k.isBusy || !seat.me() || seat.isRetired()) return
  k.isBusy = true
  try {
    const now = await $.clock.now()
    await look($, seat, now)
    mark(seat)
    const isStop = dueNow(seat) === 'stop'
    // Until it has heard of the Stop, one it starts meanwhile ends too. At rest it starts none, so that is looked at seldom.
    if (k.cut.size > 0 || (isStop && ((k.mine!.handled ?? 0) < mineOrder(seat)!.stopAt! || seat.turnId() !== undefined || now - k.listAt >= 2000))) {
      const was = k.mine!.handled
      await end($, seat, isStop)
      if (k.mine!.handled !== was) { await listKids($, seat, now); await seat.save() }
    }
    await listKids($, seat, now)
    // A write the store's pace turned down is tried again at the next tick, not when the slow one comes round.
    const owed = k.owed
    if (owed !== undefined && (seat.me()!.at ?? 0) < owed) await seat.save()
    if (owed !== undefined && (seat.me()!.at ?? 0) >= owed) k.owed = undefined
    // It stood waiting for them: only a message sets it going again. In the middle of a reply it reads this beside its next result.
    // A number reaches one that works beside its next result. One that stands still, with steps open, has no next result:
    // it is told outright, also while it waits for a job of its own.
    const due = dueNow(seat)
    const isNumber = due === 'number' && (mineOrder(seat)?.n ?? 0) > 0 && seat.me()!.go?.end?.why !== 'stopped' && seat.me()!.steps.some(s => s.status === 'now' || s.status === 'todo')
    if (!(isNumber || (due === 'stop' && k.mine!.ended?.length)) || seat.turnId() !== undefined || seat.isShut() || k.tries >= 5 || now < k.notBefore) return
    if (k.notBefore === 0) return void (k.notBefore = now + 1000)
    const text = await crewWord($, seat)
    if (text === '') return
    void $.prompt.submit({ text, asUser: true, consent: isNumber ? 'Set a number of sub-agents in the Lanterns panel' : 'Stopped the sub-agents in the Lanterns panel' }).then(
      (r: any) => { if (r?.drop !== undefined) return crewUnsaid($, seat, String(r.drop)); k.tries = 0; k.notBefore = 0 },
      (err: unknown) => crewUnsaid($, seat, String(err)),
    ).catch((err: unknown) => seat.say('agents: ' + String(err)))
  } finally {
    k.isBusy = false
  }
}

let before: Told | undefined
/**
 * What the session has to hear now, once: taken on before anything is awaited, so that several results coming in
 * together carry it once, and written down before it goes out, so that a reload does not say it again.
 */
export async function crewWord($: any, seat: CrewSeat, isPrompt = false): Promise<string> {
  const k = seat.k, me = seat.me()
  if (!me || !k.mine || seat.isRetired()) return ''
  const now = await $.clock.now()
  const o = mineOrder(seat)
  let due = dueNow(seat)
  if (!o || !due) return ''
  // Several presses in a row are one choice.
  if (due === 'number' && !isPrompt && now - o.at < 2000) return ''
  if (due === 'stop' && (k.mine.handled ?? 0) < o.stopAt!) { await end($, seat, true); due = dueNow(seat) }
  if (!due) return ''
  const was = k.mine
  const text = due === 'stop' ? stopText(was.ended ?? [], o.n) : numberText(o.n)
  k.mine = { n: o.n, stopped: o.stopAt, handled: was.handled }
  before = was
  try {
    await put($, toldKey(me.id), k.mine)
  } catch (err) {
    k.mine = was
    seat.say('agents: ' + String(err))
    return ''
  }
  mark(seat)
  return text
}
/** It did not reach the session after all, so it is said again later. */
export async function crewUnsaid($: any, seat: CrewSeat, why: string) {
  const k = seat.k
  if (!before) return
  k.mine = { ...before, handled: k.mine?.handled ?? before.handled }
  before = undefined
  k.tries++
  k.notBefore = (await $.clock.now()) + 10_000
  seat.say('agents: not taken: ' + why.slice(0, 120))
  await put($, toldKey(seat.me()!.id), k.mine)
}
/** You stopped the reply in which it was told: what stood beside a result then never reached it, so it is said again. */
export async function crewLost($: any, seat: CrewSeat) {
  crewForgets(seat.k)
  if (seat.k.mine) await put($, toldKey(seat.me()!.id), seat.k.mine)
}
/** A summary of the conversation leaves the number out, so it is said once more. */
export function crewForgets(k: Crewing) { if (k.mine?.n) k.mine = { ...k.mine, n: undefined } }

/** Whether this loop is a sub-agent that a Stop has ended: it sends no further request. */
export const isCutAgent = (k: Crewing, agentId: unknown) => typeof agentId === 'string' && k.cut.has(agentId)
const SPAWNS = new Set(['Agent', 'Task', 'Workflow'])
/** Why a tool may not run: its sub-agent was ended, or the session starts a new one before it has heard of your Stop. */
export async function crewGate($: any, seat: CrewSeat, e: any): Promise<string | undefined> {
  if (e.agentId !== undefined) return isCutAgent(seat.k, e.agentId) ? 'The user stopped this sub-agent.' : undefined
  if (!SPAWNS.has(e.tool) || dueNow(seat) !== 'stop') return undefined
  return (await crewWord($, seat)) || undefined
}

// ---- the panel ----

/** Everybody's numbers, for the cards. Those of sessions long gone are taken away. */
export async function readCrews($: any, k: Crewing, beats: Beat[], now: number) {
  const keys = await keysIn($)
  for (const key of keys.filter(x => x.startsWith('ag:'))) {
    const id = key.slice(3)
    const c = (await take($, key)) as Crew | undefined
    if (!c) continue
    if (id === ALL) k.all = fresher(k.all, c)
    else if (!beats.some(b => b.id === id) && now - c.at > 2 * 86_400_000) { await drop($, key); k.own.delete(id) }
    else k.own.set(id, fresher(k.own.get(id), c)!)
  }
  for (const key of keys.filter(x => x.startsWith('agt:') && !keys.includes(crewKey(x.slice(4))) && !beats.some(b => b.id === x.slice(4)))) {
    const t = (await take($, key)) as Told | undefined
    if (now - Math.max(t?.stopped ?? 0, t?.handled ?? 0) > 2 * 86_400_000) await drop($, key)
  }
}
/** Reopened under a new id, a session keeps its number and what it has heard. */
export async function moveCrew($: any, k: Crewing, from: string, to: string) {
  for (const key of [crewKey, toldKey]) {
    const v = await take($, key(from))
    if (v === undefined) continue
    if ((await take($, key(to))) === undefined) await put($, key(to), v)
    await drop($, key(from))
  }
  k.own.delete(from)
  k.mine = undefined
}

/** The new number, from what stands in memory: presses in quick succession all count. */
export function pressIn(k: { all?: Crew; own: Map<string, Crew> }, b: Beat | undefined, p: CrewPress, now: number, by = ''): Crew {
  const c = pressed(b ? orderFor(k.own.get(b.id), k.all) : k.all, p, now, by)
  if (b) k.own.set(b.id, c)
  else k.all = c
  return c
}
/** `b`: one session. Unset: all of them, by one record that every session reads. The new number is there before anything is waited for. */
export async function pressCrew($: any, seat: CrewSeat, b: Beat | undefined, list: Beat[], p: CrewPress): Promise<{ text: string; isBad: boolean } | undefined> {
  const k = seat.k
  const now = await $.clock.now()
  const isStop = 'isStop' in p
  const title = (x: Beat) => `"${x.title}"`
  if (b && b.ver === undefined) return { text: `${title(b)} runs without Lanterns, so ${isStop ? 'its sub-agents were not stopped. Open it and press Stop' : 'it was skipped: it cannot be told a number'}.`, isBad: true }
  const id = b?.id ?? ALL
  const c = pressIn(k, b, p, now, seat.me()?.id)
  $.ui.invalidate('ui.render')
  // One after the other, and a press that a later one has overtaken is not written.
  const isLast = () => (b ? k.own.get(id) : k.all) === c
  await (k.writing = k.writing.catch(() => undefined).then(async () => {
    if (!isLast()) return
    await put($, crewKey(id), c)
    await $.fs.write(await bell(seat), String(c.at)).catch((err: unknown) => seat.say('agents: ' + String(err)))
  }))
  if (!isLast()) return undefined
  if (!b || b.id === seat.me()?.id) void tickCrew($, seat).catch((err: unknown) => seat.say('agents: ' + String(err)))
  const far = b ? [] : list.filter(x => x.ver === undefined)
  const old = (b ? [b] : list).filter(x => x.ver !== undefined && x.agents === undefined && x.id !== seat.me()?.id)
  const some = (l: Beat[]) => l.slice(0, 3).map(title).join(', ') + (l.length > 3 ? ` and ${l.length - 3} more` : '')
  const words = [
    far.length > 0 ? `Skipped: ${some(far)} ${far.length === 1 ? 'runs' : 'run'} without Lanterns.${isStop ? ' Open and press Stop there.' : ''}` : '',
    old.length > 0 ? `${some(old)} ${old.length === 1 ? 'has' : 'have'} an older Lanterns and ${old.length === 1 ? 'follows' : 'follow'} once the present reply ends.` : '',
  ].filter(Boolean)
  return words.length > 0 ? { text: words.join(' '), isBad: isStop } : undefined
}
