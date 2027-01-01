// Lanterns: every session as a small light, with an honest time left.
//
// Each session writes one small record about itself to this mod's own store on this
// computer; the panel in any session reads them all, whatever folder they run in.
// What it adds to a session is one short request for finely cut steps. The one model call it
// makes plans the steps of a demand you add, beside the session. Both have a switch.
import type { Register } from 'claude-code'
import { copied, filedBeats, filesUnder, isPoked, poke } from './beatfile'
import { drop, hasScreen, isInTerminal, jam, keysIn, put, putOwn, take } from './store'
import { isWritten } from './beatfile'
import { fresher, heldOn, overlaid } from './fresh'
import { reading, working, type Act, type Beat } from './beat'
import { leftOf, nextList, shifted, startReply, withDemands, withJob, type Due, floored } from './due'
import { again, byAge, inLine, demandText, fileSteps, FINE_ALL, MORE_STEPS, ruleSteps, typedSteps, firstFigure, longStep, isDue, isKept, isKey, isOpenDemand, isReady, keyOf, markOf, MOST, planIn, planRequest, timePlan, type Demand } from './demand'
import { moreExact } from './dial'
import { heed, heldUp, newHeed, SPEED } from './speed'
import { choicesIn, fullId, isPerMessage, isSame, levelsOf, modelLabel, offer, type Choice, type Want } from './models'
import { emptyLearned, estimate, jobLength, learnJob, statedTime, estimateTurn, kindOf, wordsOf, learnPlan, learnSteps, learnTurn, type Guess, type Learned, type Step } from './estimate'
import { applyTool, fileItems, isPlanTool, wordSteps } from './plan'
import { easel, faceKey, FRESH, hang, isOwn, LOOKED, touchKey, wishKey, type Face, type Touch, type Wish } from './relay'
import { after, fromAnswer, fromApp, isNews, isOvertaken, isTurned, merged, TURN, type Asking, type Limit } from './limits'
import { PAUSE, counted as countReply, fresh as freshGo, isGoText, waitsForYou, WHOLE } from './going'
import { asksLeave, missing, putBack, track, untold, wordsOf as missedAs } from './pace'
import { sendOn, acted, apiFailed, costs, flip, forgetTerms, go as goNow, idleOver, isIdle, keepGoing, newState, readSwitch, reopened, requestBegins, requestEnds, requestMoves, reviveOthers, stepDone, stopPressed, turnBegins, turnEnds, type Revival, type Seat } from './keeper'
import { isBroken, noted, PARTS, plain, wordFor, type Proof } from './proof'
import { clock, doing } from './words'
import { newStream, streamed } from './stream'
import { sigOf } from './sig'
import { even, forgetShown, shownOf, truthOf } from './even'
import { assign, draw, type Acts, type Model } from './view'
import { isQuick } from './race'
import { AWAY, band, ROOMY, topLine } from './band'
import { terminalUi } from './term'
import { picturesIn, takePictures, type Pic } from './pictures'
import { newPane, tabsForAll, toFront, wish2Key, type Wish2 } from './terminal'
import { fromSaved, navActs, newNav, toggleCard, toSave, type Nav } from './nav'
import { runOf, topsOf, type Run } from './groups'
import { bareCmd, kidName } from './kids'
import { beatOf, listedIn, missingIn, withShells, type Listed } from './listed'
import { heardRequest, isFromHere, isShort, nameWith, newNaming, owedName, tickName, type NameSeat, type Whose } from './naming'
import { CLOSED, endedIn, outputOf } from './bg'
import { newest, soon } from './linefile'
import { handAll, handedWords, retire } from './handall'
import { listedOnes, liveOnes, many, setListed, type Listed } from './desk'
import { enter, hasPlace, isRunning, leaves, newState as newLine, press as pressLine, pressed as pressedLine, empty as emptyLine, takes, tick as tickLine, type Desk, type Line, type LinePress } from './line'
import { EVERY, isNewer, place, readManifest, FILES, headIn, REFS, takeBack, tidy, wholeBundle, type Progress } from './update'
import { groupOf, replayer, type Standing } from './history'
import { priced, spend } from './spent'
import { noteTool, trackJobs } from './trail'
import { KEY as DAY, logDay, today, type DayLog } from './daylog'
import { pastReader, voiceOf } from './past'
import { steady as unraised } from './steady'
import { askedOf, learnTalk } from './talks'
import { appId, isApp, isAtWork, isDead, isUnder, parentIn, roster, rowsOf, STALE, staleOf, verdictOf, type AppHold, type Row, type Verdict } from './roster'
import { demoBeats, demoLearned, demoNeeds } from './demo'
import { asMoved, move, movesNow, newMoves, noteChange, noteClean, notePin, readView, type Desk as MovesDesk } from './moverun'
import { aimed, type Move } from './moves'
import { answerable, heldFor, questionsIn, TOOL as QUESTION_TOOL } from './asked'
import { closingOf, decisionOf, needKey, needOf, replyKey, type Need, type Reply } from './needs'
import { still, type Held } from './still'
import { handoffNote, handoffText, intoReplyText, isHandoffFile, realTitle, unsaid } from './handed'
import { crewForgets, crewGate, crewLost, crewUnsaid, crewWord, heardAnswer, heardChunk, heardFrom, heardStep, isCrewAtWork, isCutAgent, moveCrew, newCrew, pressCrew, pressIn, readCrews, tickCrew, type Crew, type CrewPress, type CrewSeat } from './agents'
import { hasHandedOff, hearPrompt, lastWordAt, ledgerNote, noteWords, sumLine, sumOf, wordsOf as typedWords } from './ledger'
import { isNotice, plain as forReader, plainStep, spoken, typedIn } from './plain'
import { findCommand, isNamed, isOver, needsWord, resumeText, type Ask, type Job, type Order } from './pause'

const VERSION = '0.12.44'
/** Sessions from this record version on take their added demands themselves. */
const TAKES = 3
const PANE = 'lanterns'
const APP = 'mcp__ccd_session_mgmt__'
const HUMAN = new Set(['AskUserQuestion', 'ExitPlanMode'])
const HOUR = 3_600_000
const KEEP = 24 * HOUR

let me: Beat | undefined
let learned: Learned = emptyLearned()
let beats: Beat[] = []
let allBeats: Beat[] = []
// What the app says: its open sessions, and its word on the ones its list left out.
let rows: Row[] | undefined
let rowsAt = 0
let isAsking = false
let verdicts = new Map<string, { word: Verdict; at: number }>()
const idle = new Map<string, number>()
/** Since when the app has shown a session at work, for the ones that keep no clock of their own. */
const busy = new Map<string, number>()
let holds = new Map<string, AppHold>()
/** Steps and times of sessions that do not run this mod, read from their own files. */
const standings = new Map<string, { at: number; s?: Standing }>()
let lastAnswer = 'not asked yet'
let look: 'dark' | 'light' = 'dark'
let open = ''
/** What you have folded, opened and searched for in this session's own panel. */
const nav: Nav = newNav()
/** The same for each older session whose panel is drawn here. */
const navs = new Map<string, Nav>()
let isNavSaving = false
/** Helper runs inside living sessions, as they tell of themselves. */
let runs: Run[] = []
let demoSince = 0
/** Not the panel's or another mod's own question to the app (its id begins toolu_plugin_): only these are the session's work. */
const isSessionCall = (e: any) => !!e.tool_use_id && !String(e.tool_use_id).startsWith('toolu_plugin_')
let isShown = false
/** This session lives in a terminal: the app does not know it and answers none of its questions. */
let isTerm = false
/** The strip above the prompt is drawn here, and when it last was. */
let bandAt = 0
let isBand = true
const isOnBand = (now: number) => isTerm && isBand && now - bandAt < 30_000
/** A question to the app. It answers for its own sessions alone, so in a terminal there is nothing to ask it. */
const appCall = ($: any, call: { tool: string } & Record<string, unknown>): Promise<any> => (isTerm ? Promise.resolve({ deny: 'the desktop app does not run this session' }) : $.tool.call(call))
/** Messages nobody typed: dropped while a session is paused. */
const AUTOMATIC = new Set(['task-notification', 'scheduled-trigger', 'auto-continuation'])
const heeded = newHeed()
/** This many calls under one step mean the list is behind the work. */
const STILL = 40
/** The last drawing and how many cards it had, so the panel never gets shorter for a moment. */
let heldDraw: Held | undefined
let isAuto = true
let setting: Promise<void> | undefined
/** The start has finished, which start counts, how often it was tried, and the clocks' last tick. */
let isStarted = false
let startGen = 0
let startTry = 0
let tickAt = 0
let pokedAt = 0
let isGuarding = false
let isGuardSet = false
const SUPERSEDED = 'a later start has taken over'
/** What this session's copy hands to the next one when an update loads in the middle of its work. */
type Live = {
  /** The process it ran in, by a mark in that process's own environment. */
  proc: string; run: string; turnId?: string; commandTurn?: string; isLet: boolean; isShown: boolean; isSummed: boolean; open: string; /** All open cards; `open` is one of them. */ opens?: string[]; carry: string; handingAt: number
  jobs: [string, Job][]; theirs?: string[]; helpers: string[]; waits: string[]; waiters?: [string, { why: string; by: string }][]; uses?: [string, { tool: string; text: string }][]; counted: number[]; takenIn: [string, string | null][]; unsaved: typeof unsaved
  /** What you had opened: More on a card, and a box above them. */
  boxes?: { more: string; box: typeof moves.box }
}
let loadedAt = 0
/** A mark in this process's environment: it outlives an update of this code, and not a restart of the app. */
let proc = ''
/** The mark this copy of the code set itself, to tell it from one that came along from another session. */
let ownMark = ''
/** An update took over here while the session was open. */
let isTakenOver = false
/** Steps the earlier copy may have seen last: the session's own file is read once more. */
let behind = 0
/** A newer version took over from this copy, which only finishes what it had begun. */
let isRetired = false
/** The version on the disk, for when it did not load here. */
let onDisk = ''
let isStale = false
/** Updates by themselves: on unless you turn them off. */
let isUpdating = true
let isInstalled_ = true
let progress: Progress = { next: 0 }
let isPlacing = false
let newsSeen = ''
let turnedAt = 0
/** What was done since a step was last ticked: ticks with nothing in between share one stretch of time. */
let sinceTick = 0
/** When this computer came back from sleep, as far as this session can tell. */
let wokeAt = 0
let slept = 0
let beatAt = 0
let limitsAt = 0
/** Whether the app asked for this session's panel lately: only a panel somebody can see reads everybody's records. */
let renderedAt = 0
let seenAt = 0
let lookAt = 0
/** Many sessions share one store: with five or more alive, or after a refused write, each one reads and writes less often. */
let alive = 0
let isSlow = false
let obeys = 0
let limits: Limit[] = []
let dayLog: DayLog | undefined
let asking: Asking | undefined
/** What each stopped session needs from you, the answers pressed here, and the ones half made. */
let needs = new Map<string, Need[]>()
const sentAt = new Map<string, number>()
const picks = new Map<string, Record<string, string[]>>()
const drawnFirst = new Map<string, number>()
const uses = new Map<string, { tool: string; text: string }>()
let needCount = 0
/** Sessions being archived, by card, and the sweep over all that do not run. */
const archiving = new Map<string, number>()
let sweeping: { done: number; of: number } | undefined
let undo: Undo | undefined
let isUndoing = false
let missedAt = 0
/** When the present reply began, for telling an update that does not load from one that waits for the reply to end. */
let beganAt = 0
let diskAt = 0
let idleSince = 0
const HERE = '?'
let guesses: Guess[] = []
let counted = new Set<number>()
const waits = new Set<string>()
const helpers = new Set<string>()
let dirty = false
let wroteAt = 0
let wroteState = ''
let readAt = 0
/** The sessions' records there were at the last reading: one more is a session just opened, read at once. */
let known = new Set<string>()
/** For a while after a press the panel looks every second, so the answer shows at once. */
let quickUntil = 0
let askedAt = 0
let platform = ''
// Pause: `isHeld` shuts the door at once; the rest is about making sure of it.
let isHeld = false
let turnId: string | undefined
let tries = 0
let isStopping = false
let carry = ''
/** What the present reply was asked, kept here only; its record holds word numbers. */
let asked = ''
let carryTries = 0
let orders = new Map<string, Order>()
const jobs = new Map<string, Job>()
/** Work its sub-agents started: it ends with them, and this session never waits for it. */
const theirs = new Set<string>()
/** The size of an output file that looked closed at the last look. */
const closed = new Map<string, number>()
let tasksDir = '', isCaughtUp = false
// Your own commands: `isLet` opens the door of a paused session for that one turn.
let isLet = false
let isExpected = false
let commandTurn: string | undefined
let asks = new Map<string, Ask>()
let armed: { name: string; at: number } | undefined
let note: { text: string; isBad: boolean; at: number } | undefined
let demoHeld = new Set(['demo-3'])
/** The command an "all" button is running here. `isPlain`: by the ordinary route, after the first one did not load it. */
let errand: { name: string; cmd: string; isSeen: boolean; isPlain: boolean; /** When you pressed it. */ at?: number; /** Sent into a reply and not taken in yet: it arrives by itself. */ isOnWay?: boolean } | undefined
/** What the engine meant to run the last step on, before a change of yours. */
let base: { model?: string; effort?: string } = {}
let appSaid: { model?: string; effort?: string } = {}
/** A message has entered the running reply since its last step, so a new effort level can reach it. */
let hasInput = false
const NUDGE = 'Keep going.'
/**
 * A new effort level under way. A reply keeps the level it began with, and a message from a mod that reaches it in the
 * middle carries none (read in real requests, 2027-01-01). So the reply ends between two actions, with no command cut,
 * and goes on at once in a new one, which begins on the new level.
 */
let swap: { at: number; turnId?: string; isOver?: true } | undefined
let fedAt = 0
/** You asked for more since the list last changed: new steps are then new work. */
let isAdding = false
let isFine = true
let demands = new Map<string, Demand[]>()
/** Names this process, to tell a demand it is sending from one that a closed process left behind. */
/** Demands that an earlier copy of this code in the same process was sending. */
const heirs = new Set<string>()
const RUN = Math.random().toString(36).slice(2, 10)
/** Demands handed to the app whose call has not come back yet. */
const flying = new Set<string>()
/** The turn in which each one arrived. */
const takenIn = new Map<string, string | undefined>()
/** A demand that could not be saved: its words stay on the card. */
let unsaved: { sid: string; text: string; why: string; isFirst?: boolean }[] = []
let plans: { n: number; in: number; out: number } | undefined
let drawnAt = 0
let lastAt = 0
let startedAt = 0
/** The conversation was summed up, so what it no longer shows may still have arrived. */
let isSummed = false
/** Files already searched for a demand: nothing new to find until they grow. */
const searched = new Map<string, number>()
const lookedFor = new Map<string, number>()
let said: Choice[] = []
let used: string[] = []
let refused: string[] = []
/** The last change asked of all sessions, to say how far it got. */
let forAll: { what: 'model' | 'effort'; value: string; at: number; ids: string[]; no: Map<string, string> } | undefined
/** What the app says each session without this mod runs on. */
const about = new Map<string, { at: number; model?: string; effort?: string }>()
type Clock = { at: number; due: Due; steps: Step[]; turn: number; stood?: { ms: number; at?: number } }
/** Countdowns of sessions that keep none themselves, shared by all panels. */
let clocks = new Map<string, Clock>()
/** Changes just picked here, shown at once until the session's own record tells of them. */
const picked = new Map<string, Want>()
let demoWants = new Map<string, { model?: string; effort?: string }>()
let demoDemands = new Map<string, Demand[]>()
/** A handoff command was loaded, and its turn has not begun yet. */
let handingAt = 0
/** The handoff a new turn put aside, and whether that turn did any work. */
let wasHanded: Beat['handoff']
/** The start of what you typed last, until the reply to it begins. */
let yourText = ''
let didWork = false

type Undo = { at: number; list: { lid: string; title: string; recs?: [string, unknown][]; /** Archived in the app's list, by the mark beside its transcript. */ desk?: Pick<Listed, 'sid' | 'dir' | 'remote'> }[] }
const main = (e: unknown) => (e as { agentId?: string }).agentId === undefined
const log = ($: any, text: string) => $.ui.log('Lanterns: ' + text, { to: 'debug' })

// ---------- this session's own record ----------

/** Whether this run belongs to a session that is alive: then that session's card is the only one. */
async function aside($: any, now: number): Promise<boolean> {
  if (!me?.under) return (isAside = false)
  // Its screen may come up a moment after it: from then on it stands by itself.
  if (await hasScreen($)) {
    void drop($, 'u:' + me.id).catch(() => undefined)
    me.under = undefined
    return (isAside = false)
  }
  const parent = (await take($, 's:' + me.under).catch(() => undefined)) as Beat | undefined
  const is = parent?.v === 1 && now - parent.at <= STALE
  if (is && !isAside) await drop($, 's:' + me.id).catch(() => undefined)
  return (isAside = is)
}
async function save($: any, isUrgent = true) {
  if (!me || (await isOld($))) return
  if (me.under !== undefined && (await aside($, await $.clock.now()))) return void (await noteRun($).catch((err: unknown) => log($, 'run: ' + String(err))))
  dirty = true
  const now = await $.clock.now()
  if (now - wroteAt < (isUrgent ? (isSlow && me.state === wroteState ? 1500 : 0) : helpers.size > 0 && !isSlow ? 1000 : 3000)) return
  dirty = false
  wroteAt = now
  wroteState = me.state
  me.at = now
  me.isMid = turnId !== undefined
  me.app = `${VERSION}@${loadedAt}`
  me.jobs = jobs.size > 0 ? [...jobs.values()].slice(0, 3).map(j => (j.name ?? bareCmd(j.what)).replace(/\s+/g, ' ').slice(0, 60)) : undefined
  me.trail = trackJobs(me.trail, jobs, now)
  const timed = withDemands(me.due, demands.get(me.id) ?? [], reading(me, now))
  if (timed) { evenFor(me, timed, now); me.shown = shownOf(me.id) } else me.shown = undefined
  try {
    await putOwn($, 's:' + me.id, me)
    await keep($)
  } catch (err) {
    log($, 'could not save: ' + String(err))
  }
}
/** A run inside another session leaves one small record, written seldom: that session's card shows it as a row. */
let ranAt = 0
async function noteRun($: any, isOver = false) {
  const now = await $.clock.now()
  if (!me || (!isOver && now - ranAt < 20_000)) return
  ranAt = now
  if (isOver) await drop($, 'u:' + me.id)
  else await put($, 'u:' + me.id, runOf(me, kidName(asked, 'run'), now))
}
/** What the next copy of this code needs, should an update load in the middle of the work. */
async function keep($: any) {
  if (isRetired || !me || loadedAt === 0) return
  const live: Live = {
    proc, run: RUN, turnId, commandTurn, isLet, isShown, isSummed, open, opens: [...nav.cards], carry, handingAt,
    jobs: [...jobs], theirs: [...theirs].slice(-100), helpers: [...helpers], waits: [...waits], waiters: [...waiters], uses: [...uses], counted: [...counted], takenIn: [...takenIn].slice(-40).map(([id, t]) => [id, t ?? null]), unsaved, boxes: { more: moves.more, box: moves.box },
  }
  // Written only when it has changed: every write rewrites the whole store, which all sessions share.
  const text = JSON.stringify(live)
  if (text === keptText) return
  await put($, 'v:' + me!.id, live).then(() => { keptText = text }, (err: unknown) => log($, 'live: ' + String(err)))
}
let keptText = ''
/** Whether a newer copy has taken over. From then on this one changes no record but the demands it was sending. */
async function isOld($: any): Promise<boolean> {
  if (isRetired) return true
  // A store that refuses or does not answer must not stop this session's sign of life.
  const held = (await soon($, take($, 'v:' + me!.id).catch(() => undefined), 800))?.v as Live | undefined
  if (held && held.proc === proc && loadedAt > 0 && held.run !== RUN) isRetired = true
  return isRetired
}
/** The working clock runs only during a turn, and never while something waits for you. */
function clockOn(now: number) {
  if (me && me.since === undefined && waits.size === 0) me.since = now
}
function clockOff(now: number) {
  if (me?.since === undefined) return
  me.ms += Math.max(0, now - me.since)
  me.since = undefined
}
/** Calls under way, of this session ('') and of its helpers: which one a permission question is about. */
const calls = new Map<string, { tool: string; text: string; by: string }>()
/** What each wait wants, and who waits. */
const waiters = new Map<string, { why: string; by: string }>()
/** A permission question was heard since the last request to the model: a notice about one says nothing new. */
let heardAsk = false
const lastWhy = () => waiters.get([...waits].pop() ?? '')?.why
/** Takes off the waits of those who can no longer be waiting. Their cards are for the caller to settle. */
function dropAsks(which: (by: string, id: string) => boolean) {
  for (const id of [...waits]) if (which(waiters.get(id)?.by ?? '', id)) { waits.delete(id); waiters.delete(id); uses.delete(id) }
}
async function wait($: any, id: string, why: string, tool = '', input: unknown = undefined, by = '') {
  if (!me || isHeld) return
  waits.add(id)
  waiters.set(id, { why, by })
  if (!uses.has(id)) uses.set(id, { tool, text: sameText(input) })
  clockOff(await $.clock.now())
  me.state = 'ask'
  me.ask = why
  await save($)
}
async function go($: any, id: string) {
  waiters.delete(id)
  if (uses.delete(id)) await settleNeeds($, n => n.use === id)
  if (!me || !waits.delete(id) || isHeld) return
  // Another one still waits: the card says what that one wants.
  if (waits.size > 0) { me.ask = lastWhy() ?? me.ask; return void (await save($)) }
  const now = await $.clock.now()
  me.state = 'work'
  me.ask = undefined
  me.moved = now
  clockOn(now)
  await save($)
}

// ---------- what has worked here ----------

/** Notes that a part has done its job on this computer, or why it did not. */
async function prove($: any, part: string, why?: string) {
  const now = await $.clock.now()
  for (let i = 0; i < 4; i++) {
    const c = await take($, 'proof', { isVersioned: true })
    const next = noted((c?.value as Proof | undefined) ?? {}, part, now, why)
    if ((await put($, 'proof', next, { ifVersion: c?.version ?? 0 }))?.isSet === false) continue
    proof = next
    return
  }
}
/** Watches this session once a second and notes what came of your presses in it. */
async function witness($: any, now: number) {
  if (!me) return
  const mine = demands.get(me.id) ?? []
  const is = {
    held: me.hold?.isStopped === true, stuck: me.hold?.stuck, hand: me.handoff?.state, want: me.want && !me.want.no ? { ...me.want } : undefined, no: me.want?.no,
    in: mine.filter(d => ['taken', 'listed', 'done'].includes(d.state)).map(d => d.id), bad: mine.filter(d => d.state === 'failed' || d.isUnsure).map(d => d.id), planned: mine.filter(d => d.plan === 'done').map(d => d.id), unplanned: mine.filter(d => d.plan === 'none' && !d.isOld).map(d => d.id),
  }
  const was = witnessed
  witnessed = is
  if (!was) return isTakenOver ? prove($, 'live') : undefined
  if (is.held && !was.held) await prove($, 'pause')
  if (is.stuck && is.stuck !== was.stuck && me.hold && now - me.hold.at > 20_000) await prove($, 'pause', String(is.stuck))
  if (was.held && !me.hold) resumedAt = now
  if (resumedAt && turnId !== undefined) { resumedAt = 0; await prove($, 'resume') }
  if (resumedAt && now - resumedAt > 60_000) { resumedAt = 0; await prove($, 'resume', 'no reply began within a minute') }
  if (is.hand !== was.hand && is.hand === 'done') await prove($, 'handoff')
  if (is.hand !== was.hand && (is.hand === 'failed' || is.hand === 'missing')) await prove($, 'handoff', is.hand === 'missing' ? 'there is no such command' : 'the command did not run')
  for (const what of ['model', 'effort'] as const) {
    if (was.want?.[what] && !me.want) await prove($, what)
    if (is.no && !was.no && me.want?.[what]) await prove($, what, is.no)
  }
  const fresh = (a: string[], b: string[]) => a.some(x => !b.includes(x) && mine.some(d => d.id === x && now - d.at < 3_600_000))
  if (fresh(is.in, was.in)) await prove($, 'demand')
  if (fresh(is.bad, was.bad)) await prove($, 'demand', mine.find(d => is.bad.includes(d.id))?.why ?? 'nothing confirmed that it arrived')
  if (fresh(is.planned, was.planned)) await prove($, 'plan')
  if (isFine && fresh(is.unplanned, was.unplanned)) await prove($, 'plan', 'the small model gave no plan')
}
let proof: Proof = {}
let witnessed: { held: boolean; stuck?: unknown; hand?: string; want?: Want; no?: string; in: string[]; bad: string[]; planned: string[]; unplanned: string[] } | undefined
let resumedAt = 0
/** The panel as it was last drawn, to count what really stands on it. */
let drawn: unknown
/** What a paste to Claude needs: states, counts and times. No names, no folders, no text of yours. */
async function report($: any): Promise<string> {
  await readApp($)
  const now = await $.clock.now()
  proof = ((await take($, 'proof')) as Proof | undefined) ?? proof
  const w = world(now)
  const cards = cardsNow(now)
  const ids = new Set(cards.map(b => b.id))
  const engine = String((await $.session.version().catch(() => undefined))?.base ?? '?')
  const live = w.beats.filter(b => now - b.at <= STALE && b.app)
  const versions = new Map<string, number>()
  for (const b of live) { const v = b.app!.split('@')[0]!; versions.set(v, (versions.get(v) ?? 0) + 1) }
  const found = new Set<string>()
  const walk = (x: any): void => { if (x?.props?.key !== undefined) found.add(String(x.props.key)); if (Array.isArray(x?.children)) x.children.forEach(walk); if (Array.isArray(x?.props?.children)) x.props.children.forEach(walk) }
  walk(drawn)
  const keys = [...found]
  const n = (p: string) => keys.filter(k => k.startsWith(p)).length
  const has = (k: string) => keys.includes(k)
  const boxes = n('box-')
  const low = cards.filter(b => { if (!b.due) return false; const l = leftOf(b.due, reading(b, now)); return l.total + 1000 < Object.values(l.steps).reduce((x, y) => x + y, 0) }).length
  const p = progress
  const ago = (t: number | undefined) => (t === undefined ? 'never' : `${Math.round((now - t) / 1000)}s ago`)
  const wk = limits.find(l => l.kind === 'seven_day')
  const own = isInstalled($)
  return [
    `Lanterns ${VERSION} check, ${platform}, Claude Code ${engine}, ${clock(now)}`,
    `21 versions in running sessions: ${[...versions].map(([v, k]) => `${v} x${k}`).join(', ') || 'none'}; sessions without the panel: ${cards.filter(b => b.ver === undefined).length}; on the disk ${onDisk || 'unread'}`,
    `22 updates: ${isUpdating ? 'on' : 'off'}${own ? '' : ', but this copy is not in the skills folder'}, looked ${ago(p.looked)}, failed looks ${p.fails ?? 0}${p.err ? ` (${p.err})` : ''}, state ${p.state ?? 'none'}${p.to ? ` ${p.from} to ${p.to}` : ''}${p.last ? `, last ${p.last.v} ${p.last.isBack ? `not taken: ${p.last.why}` : 'taken'} ${ago(p.last.at)}` : ''}${p.bad?.length ? `, turned down ${p.bad.join(' ')}` : ''}`,
    `1-3 panel: ${boxes} cards drawn, ${topsOf(cards).length} expected less folded groups, ${n('kid-')} rows under them; app list ${lastAnswer.replace(/[^\w ,.:()'-]/g, ' ')}; opens by itself ${isAuto ? 'on' : 'off'}`,
    `buttons on ${boxes} cards: Archive ${n('arch-')}, handoff ${n('hand-')}, Pause or Resume ${n('hold-')}, add field ${n('add-')}; at the top: pause all ${has('all') ? 'yes' : 'no'}, alloff ${has('all-alloff') ? 'yes' : 'no'}, handall ${has('all-handall') ? 'yes' : 'no'}, archive all ${has('sweep') ? 'yes' : 'no'}`,
    `4-6 minutes: ${cards.filter(b => b.due).length} of ${cards.length} cards have a clock, ${low} below their own steps; learned from ${learned.steps.length} steps, ${learned.turns.length} replies`,
    `18 model known on ${cards.filter(b => b.model).length}, effort on ${cards.filter(b => b.effort).length} of ${cards.length}`,
    `24 messages shown on ${n('said-') || cards.filter(b => b.says?.length).length} of ${cards.length} cards`,
    `25-26 weekly limit: ${wk ? `${wk.pct}% used, heard ${ago(wk.at)}, reset time ${wk.resets ? 'known' : 'missing'}` : 'no figure yet'}; the app's own: ${!asking ? 'not asked yet' : asking.no ? `no answer ${ago(asking.at)} (${asking.no}), last one ${ago(asking.ok)}` : `asked ${ago(asking.at)}, took ${((asking.took ?? 0) / 1000).toFixed(1)}s, again every ${Math.round(asking.pace / 1000)}s`}`,
    ...PARTS.map(([no, part, name]) => `${no} ${name}: ${wordFor(proof[part], clock)}`),
    `cards: ${cards.map(b => `${b.state}${b.steps.length ? ` ${b.steps.filter(x => x.status === 'done').length}/${b.steps.length}` : ' no list'}${b.jobs?.length ? ` jobs ${b.jobs.length}` : ''} v${b.app?.split('@')[0] ?? 'none'}`).join('; ') || 'none'}`,
    `app: ${(w.rows ?? []).filter(isAtWork).length} at work of ${(w.rows ?? []).length} open; records ${w.beats.length}, off the panel ${w.beats.filter(b => !ids.has(b.id)).length}; own id ${me?.lid ? 'known' : 'missing'}; demands ${[...demands.values()].flat().map(d => d.state).join(' ') || 'none'}`,
  ].join('\n')
}
async function copyReport($: any) {
  await tell($, 'Making the check.')
  const text = await report($)
  const did = await $.ui.copy({ text }).catch(() => undefined)
  $.ui.toast(did?.isCopied === false || did === undefined ? 'It could not reach the clipboard.' : 'Copied the check. Paste it to Claude.')
}

// ---------- a panel drawn by a newer session ----------

/** What a newer session drew for this one, while this one waits for its reply to end. */
let face: Face | undefined
let touches = 0
let wishAt = 0
/** The panels this session draws for older ones: what is open in each, and what its presses do. */
const eased = new Map<string, { on: Map<string, (...a: any[]) => unknown>; open: string; json: string; at: number }>()
let isPainting = false
let paintAt = 0

/** Asks for a drawing while a newer version stands on the disk, and takes the latest. */
async function faceFile($: any, sid: string): Promise<string> {
  return `${await rootOfConfig($)}/lanterns/faces/${sid}.json`
}
async function askFace($: any, now: number, cols: number, place: string) {
  if (!isStale || !me || !isNewer(onDisk, VERSION)) return void (face = undefined)
  if (now - wishAt > 3000) {
    wishAt = now
    void put($, wishKey(me.id), { at: now, ver: VERSION, cols, place, open, opens: [...nav.cards], lid: me.lid, ...(isTerm ? { isTerm } : {}) } satisfies Wish).catch((err: unknown) => log($, 'wish: ' + String(err)))
  }
  // The drawing comes as a file of its own. In the shared store, rewritten whole at every change, drawings for
  // several sessions were most of its size and of its traffic.
  let got: Face | undefined
  try { got = JSON.parse(String(await $.fs.read(await faceFile($, me.id)))) as Face } catch { got = undefined }
  const was = face?.at
  face = got && now - got.at < FRESH && isNewer(got.ver, VERSION) ? got : undefined
  // Read beside the drawing, not before it: a new one brings the next drawing.
  if (face?.at !== was) $.ui.invalidate('ui.render')
}
async function touch($: any, key: string, f: string, args: unknown[]) {
  if (!me) return
  const now = await $.clock.now()
  if (key.startsWith('card-')) { const id = key.slice(5); open = toggleCard(nav, id) ? id : ''; wishAt = 0 }
  else await put($, touchKey(me.id, ++touches), { at: now, key, f, args } satisfies Touch)
  $.ui.invalidate('ui.render')
}
/** Draws for every older session that asks. One session does it for all: the newest version, and of those the first by id. */
async function paint($: any, now: number) {
  if (isPainting || !me || demoSince > 0 || isRetired) return
  const keys = (await keysIn($)) as string[]
  const wishes = keys.filter(k => k.startsWith('fq:'))
  if (wishes.length === 0) return void eased.clear()
  // The records of who runs are read here too when this session's own panel is not on screen.
  const lead = [...new Set([me.id, ...(await Promise.all(keys.filter(k => k.startsWith('s:')).map(k => take($, k) as Promise<Beat | undefined>))).filter((b): b is Beat => b?.v === 1 && now - b.at < 20_000 && b.app?.split('@')[0] === VERSION).map(b => b.id)])].sort()[0]
  if (lead !== me.id) return
  isPainting = true
  try {
    for (const k of wishes) {
      const sid = k.slice(3)
      const w = (await take($, k)) as Wish | undefined
      if (sid === me.id && isStale) continue
      if (!w || sid === me.id || now - w.at > LOOKED * 5) {
        for (const x of [k, faceKey(sid), ...keys.filter(x => x.startsWith(`ft:${sid}:`))]) await drop($, x)
        eased.delete(sid)
        navs.delete(sid)
        continue
      }
      if (now - w.at > LOOKED || !isNewer(VERSION, w.ver)) continue
      if (!isShown && now - readAt >= (isSlow && !isCrewAtWork(beats) ? 4000 : 900)) await readBeats($)
      if (!isShown && now - askedAt > 4000) void readApp($).catch((err: unknown) => log($, String(err)))
      const had = eased.get(sid)
      let isPressed = false
      for (const t of keys.filter(x => x.startsWith(`ft:${sid}:`)).sort()) {
        const p = (await take($, t)) as Touch | undefined
        await drop($, t)
        const act = p && now - p.at < 30_000 ? had?.on.get(`${p.key}|${p.f}`) : undefined
        if (act) { isPressed = true; await Promise.resolve(act(...p!.args)).catch((err: unknown) => log($, String(err))) }
      }
      const { ui, on } = easel()
      // Its folds and its search are its own. It scrolls by its own hand only: nothing here can move another panel.
      const its = navs.get(sid) ?? newNav(nav)
      its.cards = new Set(w.opens ?? (w.open ? [w.open] : []))
      navs.set(sid, its)
      const tree = draw(w.isTerm ? terminalUi(ui) : ui, { ...modelNow(now), open: w.open, self: sid, own: allBeats.find(b => b.id === sid), nav: its }, w.cols, w.place, actsFor($, its, true))
      const json = JSON.stringify(tree)
      eased.set(sid, { on, open: w.open, json, at: now })
      // Seconds tick in it, so it changes all the time: every other second is enough, and at once after a press.
      if (!had || isPressed || (json !== had.json && now - had.at >= 3900) || now - had.at > 7000) await $.fs.write(await faceFile($, sid), JSON.stringify({ at: now, ver: VERSION, by: me.id, tree } satisfies Face))
      else eased.set(sid, { on, open: w.open, json: had.json, at: had.at })
    }
  } finally {
    isPainting = false
  }
}

// ---------- updates by themselves ----------

const rootOf = ($: any) => slash(String($.plugin.root))
/** Whether this copy lives where the install line put it. One loaded from elsewhere is left alone. */
const isInstalled = ($: any) => /\/skills\/lanterns$/.test(rootOf($))
async function setProgress($: any, fn: (p: Progress) => Progress | undefined): Promise<boolean> {
  const c = await take($, 'upd', { isVersioned: true })
  const next = fn((c?.value as Progress | undefined) ?? { next: 0 })
  if (!next) return false
  if ((await put($, 'upd', next, { ifVersion: c?.version ?? 0 }))?.isSet === false) return false
  progress = next
  return true
}
/** Runs every few seconds in each session. Which one does the work is settled in the store. */
async function keepCurrent($: any) {
  isInstalled_ = isInstalled($)
  if (isRetired || isPlacing || !isInstalled($)) return
  const now = await $.clock.now()
  progress = ((await take($, 'upd')) as Progress | undefined) ?? progress
  // A version put here by hand is an update too: the panel then names it, not the last one that came by itself.
  if (progress.state === undefined && progress.last && isNewer(VERSION, progress.last.v)) await setProgress($, p => (p.state === undefined && p.last && isNewer(VERSION, p.last.v) ? { ...p, last: { v: VERSION, at: now } } : undefined))
  // Installed by hand meanwhile, or by a version that is gone: that try is over.
  if (progress.state === 'trying' && VERSION !== progress.to && VERSION !== progress.from && now - progress.at! > 5000) await setProgress($, p => (p.state === 'trying' ? { ...p, state: undefined, seen: undefined } : undefined))
  if (progress.state === 'trying') {
    if (VERSION === progress.to) return settled($, now)
    // Claude Code loads changed code when a reply ends. So only a whole reply, begun and ended since, with the old code still
    // here, shows that the new one does not load. A long reply that began before says nothing.
    if (VERSION === progress.from && missedAt > progress.at! && now - missedAt > 20_000) return giveUp($, now, 'it did not load')
    // Where nobody has written for long, a still newer one may take its place.
    if (now - progress.at! < 180_000) return
  }
  const isStuck = progress.state === 'placing' && now - progress.at! > 20_000
  if (!isUpdating || (now < progress.next && !isStuck) || (progress.state === 'placing' && !isStuck)) return
  if (!(await setProgress($, p => (p.next === progress.next && p.at === progress.at ? { ...p, next: now + EVERY } : undefined)))) return
  try {
    const refs = await $.http.fetch(REFS)
    const head = refs.ok ? headIn(refs.text) : undefined
    if (!head) throw new Error(`the server answered ${refs.status}`)
    await noteLook($, now)
    // Nothing new, and the server was read: the run of bad looks is over, so the warning goes and the next wait is a minute again.
    if (head === progress.seen && !isStuck) return void (progress.fails && (await setProgress($, p => ({ ...p, fails: 0 }))))
    const got = await $.http.fetch(`${FILES}${head}/release/latest.json`)
    if (!got.ok) throw new Error(`the server answered ${got.status}`)
    const m = await readManifest(got.text, VERSION)
    if (typeof m === 'string') {
      if (!/not newer/.test(m)) log($, 'update passed over: ' + m)
      await setProgress($, p => ({ ...p, seen: head, fails: 0, state: undefined, ...(/not newer/.test(m) ? {} : { last: { v: '?', at: now, isBack: true, why: m } }) }))
      return
    }
    if (progress.state === 'trying' && m.version === progress.to) return
    const disk = /"version"\s*:\s*"([\d.]+)"/.exec(String(await $.fs.read(`${rootOf($)}/.claude-plugin/plugin.json`).catch(() => '')))?.[1] ?? VERSION
    if (!isNewer(m.version, disk) && !isStuck) return void (await setProgress($, p => ({ ...p, seen: head, fails: 0 })))
    if (progress.bad?.includes(m.version)) return void (await setProgress($, p => ({ ...p, seen: head })))
    const engine = String((await $.session.version().catch(() => undefined))?.base ?? '')
    if (engine && isNewer(m.engine, engine)) return void (await setProgress($, p => ({ ...p, seen: head, last: { v: m.version, at: now, isBack: true, why: `it needs Claude Code ${m.engine}` } })))
    const files = await $.http.fetch(`${FILES}${head}/release/lanterns.json`)
    if (!files.ok) throw new Error(`the server answered ${files.status}`)
    const b = await wholeBundle(files.text, m)
    if (typeof b === 'string') throw new Error(b)
    if (!(await setProgress($, p => ({ ...p, fails: 0, state: 'placing', from: VERSION, to: m.version, at: now, news: m.news })))) return
    isPlacing = true
    await place($, rootOf($), b, m, VERSION, async () => {
      if (!(await setProgress($, p => (p.to === m.version ? { ...p, state: 'trying', at: now } : undefined)))) throw new Error('another session went ahead')
    })
  } catch (err) {
    log($, 'update: ' + String(err))
    // The further apart, the more often it went wrong, so a server that is busy is left in peace.
    await setProgress($, p => (p.state === 'trying' ? undefined : { ...p, state: undefined, err: String(err).replace(/^Error: /, '').slice(0, 100), fails: (p.fails ?? 0) + 1, next: now + Math.min(30, 2 ** (p.fails ?? 0)) * 60_000 }))
  } finally {
    isPlacing = false
  }
}
async function noteLook($: any, now: number) {
  await setProgress($, p => ({ ...p, looked: now, err: undefined }))
}
/** Your press: whatever was turned down before is looked at again, now. */
async function lookNow($: any) {
  await tell($, 'Looking for a newer version.')
  await setProgress($, p => (p.state === 'trying' || p.state === 'placing' ? undefined : { ...p, bad: undefined, seen: undefined, fails: 0, next: 0 }))
  await keepCurrent($)
}
/**
 * Asks Claude Code to load the new files here, once for each version. The command waits in line until the
 * session is idle: at once in one at rest, and right after the reply in one at work. It starts no reply and uses no tokens.
 */
function loadNew($: any, v: string) {
  if (reloadFor === v || isHeld) return
  reloadFor = v
  // Claude Code loads changed code by itself when the reply ends. The command is not run any more: in a session
  // reached over Remote Control it only answers that it is not available there, as a reply of its own.
  log($, 'new version on the disk: ' + v)
}
let reloadFor = ''
/** The new version runs: this says so, once, and clears away what it replaced. */
async function settled($: any, now: number) {
  const { from, to } = progress
  if (!(await setProgress($, p => (p.state === 'trying' && p.to === to ? { ...p, state: undefined, last: { v: to!, at: now }, next: 0, seen: undefined } : undefined)))) return
  // This copy looks once at once, so that one still on the old code finds nothing new and does not place it all again.
  $.clock.after(300, () => void keepCurrent($).catch((err: unknown) => log($, 'update: ' + String(err))))
  log($, `updated from ${from} to ${to}`)
  await prove($, 'update')
  // Sessions still on the old code may read their files once more, so those stay for a while.
  $.clock.after(600_000, () => void tidy($, rootOf($), [VERSION]).catch((err: unknown) => log($, 'tidy: ' + String(err))))
}
async function giveUp($: any, now: number, why: string) {
  const { from, to } = progress
  if (!from || !to || !(await setProgress($, p => (p.state === 'trying' && p.to === to ? { ...p, state: undefined, bad: [...(p.bad ?? []), to].slice(-20), last: { v: to, at: now, isBack: true, why } } : undefined)))) return
  await prove($, 'update', `${to} ${why}`)
  await takeBack($, rootOf($), from)
}

// ---------- what it needs from you ----------

const sameText = (v: unknown) => {
  const o = (v ?? {}) as Record<string, unknown>
  return JSON.stringify(Object.keys(o).filter(k => !['tool', 'tool_use_id', 'agentId', 'turnId'].includes(k)).sort().map(k => [k, o[k]]))
}
/** Takes down the asks of this session that are over, however they were answered. */
async function settleNeeds($: any, which: (n: Need) => boolean) {
  if (!me) return
  for (const k of ((await keysIn($)) as string[]).filter(k => k.startsWith(needKey(me!.id)))) {
    const n = (await take($, k)) as Need | undefined
    if (n && n.sid === me.id && !which(n)) continue
    await drop($, k)
    if (n) await drop($, replyKey(n.id))
  }
}
/**
 * A second or so that does not count against the hook's time limit: only time inside a call of the
 * mods API is left out, and the clock's own sleep is not. Undefined where this computer has no such program.
 */
async function lull($: any, isLong: boolean): Promise<boolean> {
  const cmd = platform === 'windows' ? ['C:\\Windows\\System32\\PING.EXE', '-n', isLong ? '4' : '2', '127.0.0.1'] : ['/bin/sleep', isLong ? '3' : '1']
  const r = await $.process.run(cmd, { timeoutMs: 20_000 }).catch((err: unknown) => { log($, 'lull: ' + String(err)); return undefined })
  return r !== undefined
}
/** Shows the ask on every panel and waits for your press, beside the app's own question. Whichever is answered first counts. */
/** How long the card's Allow and Deny work. The app's own question is up beside them from the start. */
const ASK_HERE = 20_000
/** You are on your phone or the web: the panel is not in front of you, so nothing is held for a press on it. */
let isRemote = false
/** This run was started from inside another session and is part of it: no card, no queue, no going on, nothing held. */
let isAside = false
/** Every open session does this, shown or not, so no session is left waiting on a card that nobody sees. */
let freedAt = 0
async function freeOverdue($: any, now: number) {
  if (now - freedAt < 5000) return
  freedAt = now
  for (const k of ((await keysIn($)) as string[]).filter(k => k.startsWith('n:'))) {
    const n = (await take($, k)) as Need | undefined
    if (!n || n.kind === 'reply' || n.kind === 'other' || n.use === 'note' || n.use === 'form' || now - n.at <= ASK_HERE + 15_000) continue
    await drop($, k)
    await drop($, replyKey(n.id))
  }
  // Drawings that an older version still left in the store go, once nobody has renewed them for half a minute.
  for (const k of ((await keysIn($)) as string[]).filter(k => k.startsWith('fa:'))) {
    const f = (await take($, k)) as { at?: number } | undefined
    if (!f || now - Number(f.at ?? 0) > 30_000) await drop($, k)
  }
}
async function askHere($: any, need: Need, e: any): Promise<Record<string, unknown> | undefined> {
  await put($, needKey(need.id), need)
  dirty = true
  let short = 0
  // The desktop app shows its own question at the same moment: its hooks run beside it, and whichever answers first
  // counts. So this wait holds back nothing there. It only keeps the card's Allow and Deny working for this long.
  try { $.ui.log('Lanterns: you can also answer this on its card in the panel, for 20 seconds.') } catch { /* no window */ }
  const until = (await $.clock.now()) + ASK_HERE
  try {
    for (;;) {
      if ((await $.clock.now()) > until) return undefined
      if ((await take($, needKey(need.id))) === undefined) return undefined
      const got = (await take($, replyKey(need.id))) as Reply | undefined
      if (got) {
        const d = decisionOf(need, got, e)
        if (d) {
          // Some asks stay with the app whatever a mod says. Then the card says so.
          if (need.use !== undefined) {
            const use = need.use
            $.clock.after(5000, () => void (async () => { if (waits.has(use) && !isRetired) await put($, needKey(need.id), { ...need, isStuck: true }) })().catch(() => undefined))
          }
          return d
        }
        await drop($, replyKey(need.id))
      }
      // Asked for long: a slower look is enough. One that returns at once is no wait at all.
      const from = await $.clock.now()
      const isWait = await lull($, from - need.at > 600_000)
      if (!isWait || (await $.clock.now()) - from < 300) {
        if (++short > 20) return undefined
        await $.clock.sleep(400)
      }
    }
  } finally {
    await drop($, needKey(need.id)).catch(() => undefined)
    await drop($, replyKey(need.id)).catch(() => undefined)
  }
}
/** Your press on an ask. One that is over already gets nothing. */
async function pressAnswer($: any, id: string, title: string, reply: Omit<Reply, 'at'>) {
  const now = await $.clock.now()
  if (demoSince > 0) return tell($, 'This is sample data, so nothing was answered.')
  // An ask that slid under the pointer this very moment was not what you aimed at.
  if (now - (drawnFirst.get(id) ?? 0) < 600) return
  // Drawn with the press itself; taken back with the reason if it did not go in.
  if (sentAt.has(id) && now - sentAt.get(id)! < 9000) return
  sentAt.set(id, now)
  $.ui.invalidate('ui.render')
  let did: any
  try {
    if ((await take($, needKey(id))) === undefined) { sentAt.delete(id); return tell($, `"${title}" was already answered in the session, so nothing was sent.`) }
    did = await put($, replyKey(id), { ...reply, at: now }, { ifVersion: 0 })
  } catch (err) { sentAt.delete(id); throw err }
  if (did?.isSet === false) return tell($, 'That one already has its answer.')
  picks.delete(id)
  quickUntil = now + 10_000
  // Nobody took it: the session has closed or been updated since it asked. Your press must not lie about that.
  $.clock.after(9000, () => void (async () => {
    const left = (await take($, replyKey(id))) as Reply | undefined
    const n = (await take($, needKey(id))) as Need | undefined
    if (!n || !left || left.isTaken || isRetired) return
    await drop($, replyKey(id))
    await put($, needKey(id), { ...n, isStuck: true })
    sentAt.delete(id)
  })().catch(() => undefined))
}
/** An answer to a question that ended a reply goes in as your next message. */
async function answerReply($: any) {
  if (!me || me.state !== 'ask' || turnId !== undefined || isHeld) return
  const n = (needs.get(me.id) ?? []).find(n => n.kind === 'reply') ?? replyNeed
  if (!n) return
  const c = await take($, replyKey(n.id), { isVersioned: true })
  const got = c?.value as Reply | undefined
  if (!got || got.isTaken || !got.text?.trim()) return
  const mine = await put($, replyKey(n.id), { ...got, isTaken: true }, { ifVersion: c.version })
  if (mine?.isSet === false) return
  void $.prompt.submit({ text: got.text, asUser: true, wait: false }).then(
    async (r: any) => { if (r?.drop !== undefined) await notTaken($, n, got, String(r.drop)) },
    (err: unknown) => notTaken($, n, got, String(err)),
  ).catch((err: unknown) => log($, String(err)))
}
async function notTaken($: any, n: Need, got: Reply, why: string) {
  await drop($, replyKey(n.id))
  if ((await take($, needKey(n.id))) !== undefined) await put($, needKey(n.id), { ...n, why: `Your answer did not go in (${why.slice(0, 100)}). It was: ${got.text}` })
}
let replyNeed: Need | undefined

// ---------- what it says, and your limits ----------

/** The session's own words between its actions, as it wrote them. The last five are kept, for its card. */
async function heard($: any, answer: unknown, usage: unknown) {
  const now = await $.clock.now()
  const text = String(answer ?? '').trim()
  if (me?.says?.some(x => x.isLive)) { me.says = me.says.filter(x => !x.isLive); dirty = true }
  if (me && text) {
    me.says = [...(me.says ?? []), { at: now, text: text.slice(0, 3000) }].slice(-5)
    dirty = true
  }
  if (usage) await readLimits($).catch((err: unknown) => log($, String(err)))
}
let toldAt = 0
/** The figures that came with an answer. Each session adds what it heard to the one record all of them share. */
async function readLimits($: any, given?: any[]) {
  const got = given ?? (await $.session.usage().catch(() => undefined))?.rateLimits
  if (!Array.isArray(got) || got.length === 0) return
  const now = await $.clock.now()
  // Every write rewrites the whole store: once in a few seconds is enough to be noticed.
  // And only when nobody has said so since the app was last asked: the next ask needs no more than one word of it.
  if (now - toldAt >= 3000) {
    toldAt = now
    const a = (await take($, 'limask')) as Asking | undefined
    if (a?.at === undefined || Number((await take($, 'limheard')) ?? 0) <= a.at - (a.took ?? 0)) await put($, 'limheard', now)
  }
  await addLimits($, fromAnswer(got, now))
}
async function addLimits($: any, heard: Limit[]) {
  if (heard.length === 0) return
  const held = (await take($, 'lim')) as Limit[] | undefined
  const next = merged(held ?? [], heard)
  if (held && !isNews(held, next)) return void ((limits = next), $.ui.invalidate('ui.render'))
  // Two sessions may write at once: the second reads again, so neither figure is lost.
  for (let i = 0; i < 5; i++) {
    const c = await take($, 'lim', { isVersioned: true })
    limits = merged((c?.value as Limit[] | undefined) ?? [], heard)
    if ((await put($, 'lim', limits, { ifVersion: c?.version ?? 0 }))?.isSet !== false) break
  }
  await refresh($, await $.clock.now())
}
/** Asks the app for the figure it shows itself. One open panel does it for all, whichever comes first. */
async function askLimits($: any, now: number) {
  // In a terminal the answers carry it; the turn to ask the app is left to a desktop session.
  if (isTerm) return
  const c = await take($, 'limask', { isVersioned: true })
  const a = c?.value as Asking | undefined
  asking = a
  if (a && now < a.next && !isTurned(limits, a, now) && !isOvertaken(a, await take($, 'limheard'), now)) return
  if ((await put($, 'limask', { pace: 0, ...a, at: now, next: now + TURN }, { ifVersion: c?.version ?? 0 }))?.isSet === false) return
  const r = await appCall($, { tool: APP + 'get_usage' }).catch((err: unknown) => ({ deny: String(err) }))
  const t = await $.clock.now()
  const heard = r?.deny || r?.isError ? [] : fromApp(jsonIn(r, '{'), t)
  await addLimits($, heard)
  asking = after(a, t, t - now, beats.some(b => b.state === 'work'), heard.length > 0 ? undefined : plain(String(r?.deny ?? jsonIn(r, '{')?.plan?.status ?? 'no figure in the answer')))
  await put($, 'limask', asking)
}

// ---------- the countdown ----------

const isOpen = (s: Step) => s.status === 'now' || s.status === 'todo'
/** The countdown on the working clock, also while it times background work on the wall clock. */
const ownDue = (now: number) => (me?.due?.kind === 'jobs' ? shifted(me.due, working(me, now) - now) : me?.due)
/** What is left of a countdown once the reply is over: the demands still to come. */
const demandsOnly = (d: Due | undefined, t: number) => (d?.adds?.length ? startReply(estimateTurn(0, learned), t, 'reply', d, true) : undefined)
/** A new reply: a new countdown, unless the list it goes on with still has time on its own. */
function startClock(now: number, isForDemand = false, isItsOwn = false) {
  if (!me) return
  const t = working(me, now)
  const had = ownDue(now)
  if (!me.steps.some(isOpen)) {
    me.due = startReply(estimateTurn(0, learned, me.asked), t, 'reply', had, isForDemand)
    return
  }
  const left = me.due?.kind === 'list' ? leftOf(me.due, t) : undefined
  const old = left?.total ?? 0
  // One that goes on by itself with the same steps has no new request to add time for.
  if ((old >= 60_000 && !left?.isAbout) || (isItsOwn && me.due?.kind === 'list')) return
  const due = nextList(had && { ...had, kind: 'reply', close: had.close || 1, plus: undefined }, [], me.steps, estimate(me.steps, t, learned), t)
  me.due = { ...due, plus: me.due ? { ms: due.end - t - old, n: 0, at: t, why: 'message' } : undefined }
}
/** For a session that was already at work when this version loaded. */
function ensureClock(now: number) {
  if (!me || me.due || (me.state !== 'work' && me.state !== 'ask')) return
  const t = working(me, now)
  me.due = me.steps.some(isOpen) ? nextList(undefined, [], me.steps, estimate(me.steps, t, learned), t) : startReply(estimateTurn(t - me.turn, learned, me.asked), t)
}

// ---------- going on until every step is done ----------

/** This session, as keeper.ts sees it. */
const keeper = newState()
const seatOf = ($: any): Seat => ({
  k: keeper,
  me: () => me, turnId: () => turnId, isHeld: () => isHeld, jobs, helpers, waits, limits: () => limits, wokeAt: () => wokeAt, loadedAt: () => loadedAt,
  isTaken: () => commandTurn !== undefined || errand !== undefined || isExpected || carry !== '' || me?.isCut === true || (demands.get(me?.id ?? '') ?? []).some(d => d.state === 'waiting' || d.state === 'sending'),
  save: () => save($), close: now => closeUnseen($, now), say: text => log($, text), isLined: () => isRunning(queue, me?.id), isQueueOn: () => queue.line?.isOn === true,
  isOrdered: async () => me?.lid !== undefined && (await orderedOff($)).has(me.lid),
})
/** This session, as agents.ts sees it. */
const crew = newCrew()
const demoCrew: { all?: Crew; own: Map<string, Crew> } = { own: new Map() }
const crewSeat = ($: any): CrewSeat => ({
  k: crew, me: () => me, turnId: () => turnId, isRetired: () => isRetired, jobs, helpers, root: () => rootOfConfig($),
  isShut: () => !me || isHeld || me.isCut === true || me.handoff !== undefined || commandTurn !== undefined || errand !== undefined || isExpected || waits.size > 0 || me.state === 'ask',
  touch: () => { dirty = true }, save: () => save($), say: text => log($, text),
})
async function pressAgents($: any, b: Beat | undefined, list: Beat[], p: CrewPress) {
  quickUntil = (await $.clock.now()) + 20_000
  if (demoSince > 0) return void pressIn(demoCrew, b, p, quickUntil - 20_000)
  // Minus at none: it says so, and no session is told anything.
  if ('by' in p && p.by === 0) return tell($, `The number of sub-agents is at none already${b ? ` for "${b.title}"` : ''}.`)
  const said_ = await pressCrew($, crewSeat($), b, list, p)
  if (said_) await tell($, said_.text, said_.isBad)
}
/** This session, as line.ts sees it. */
const queue = newLine()
const deskOf = ($: any): Desk => ({
  k: queue, dir: () => dirOfQueue($),
  isPaused: async () => ((await soon($, take($, 'p:' + me?.id) as Promise<Order | undefined>, 1500))?.v?.want === 'pause'),
  goOn: async () => goNow($, seatOf($), await $.clock.now()),
  me: () => me, isRetired: () => isRetired, turnId: () => turnId, isHeld: () => isHeld, waits: () => waits.size, limits: () => limits, loadedAt: () => loadedAt, wokeAt: () => wokeAt,
  isCommand: () => commandTurn !== undefined || errand !== undefined || isExpected || isLet || (handingAt > 0 && beatAt - handingAt < 60_000) || me?.handoff?.state === 'waiting' || me?.handoff?.state === 'running',
  isPending: () => carry !== '' || helpers.size > 0 || [...jobs.values()].some(j => j.kind === 'helper' || j.kind === 'workflow') || (demands.get(me?.id ?? '') ?? []).some(d => d.state === 'waiting' || d.state === 'sending'),
  awaited: () => jobs.size + (me?.wakes ?? 0),
  hold: at => hold($, 'line', at), stop: () => stopAll($), save: () => save($),
  lift: async isQuiet => {
    if (!isQuiet) { const has = me !== undefined && needsWord(me); await release($); return has }
    isHeld = false
    if (me) { me.hold = undefined; me.state = 'rest' }
    void save($)
    return true
  },
  isOpen: b => stillThere($, b), wake: (b, text) => message($, b, text),
  far: async () => {
    if ((await $.clock.now()) - askedAt > 3000) { await readApp($); await readBeats($) }
    const now = await $.clock.now()
    return rows && now - rowsAt < 10_000 ? topsOf(cardsNow(now)).filter(isApp) : undefined
  },
  // One that another open session started belongs to that one and takes no place of its own.
  isKid: () => me?.parent !== undefined && (rows?.some(r => r.lid === me!.parent) ?? false),
  holdFar: async b => holdFar($, b, await $.clock.now(), 'line'), runFar: b => runFar($, b),
})
async function dirOfQueue($: any): Promise<string> {
  return (await rootOfConfig($)) + '/lanterns/queue' + ((await isInTerminal($)) ? '-cli' : '')
}
/** The queue as your presses make it, drawn until its file says the same. */
let lineGuess: Line | undefined
let guessing = 0
async function pressQueue($: any, p: LinePress, isTrial = false) {
  if (demoSince > 0) return tell($, 'This is sample data, so the queue was not changed.')
  // What is on the panel is fresh enough; a busy store does not keep the press waiting.
  const at = await $.clock.now()
  const guess: Line = JSON.parse(JSON.stringify(lineGuess ?? queue.line ?? emptyLine()))
  // At an end of the row, or at one at a time: it says so.
  if (p.isEnd) return tell($, p.do === 'less' ? 'It runs one session at a time already.' : p.do === 'up' ? 'It stands first already.' : 'It stands last already.')
  if (pressedLine(guess, at, p, topsOf(cardsNow(at)), isTrial) !== false) { lineGuess = guess; $.ui.invalidate('ui.render') }
  guessing++
  let l: Line | undefined
  try {
    if (p.do === 'on') await soon($, readApp($).then(() => readBeats($)), 3000)
    l = await pressLine($, deskOf($), p, topsOf(cardsNow(await $.clock.now())), isTrial)
  } finally {
    if (--guessing === 0) lineGuess = undefined
  }
  const now = await $.clock.now()
  quickUntil = now + 20_000
  if (!l) return tell($, 'The queue could not be changed just now. Press again.', true)
  if (p.do === 'off' && l?.isOn === false) for (const b of cardsNow(now)) if (isApp(b) && b.hold?.by === 'line') await runFar($, b)
}
/** A reply that is over though its end was never told. */
async function closeUnseen($: any, now: number) {
  if (!me) return
  turnId = undefined
  clockOff(now)
  waits.clear()
  waiters.clear()
  helpers.clear()
  me.helpers = 0
  me.doing = undefined
  if (me.state !== 'work') return
  me.state = me.steps.length > 0 && me.steps.every(s => s.status === 'done' || s.status === 'skip') ? 'done' : 'rest'
  const last = ((await $.session.messages().catch(() => undefined)) as { role: string; text: string }[] | undefined)?.at(-1)
  const line = last?.role === 'assistant' ? String(last.text).trim().split('\n').pop() ?? '' : ''
  if (!QUESTION.test(line) || (me.steps.some(isOpen) && asksLeave(String(last!.text)))) return
  me.state = 'ask'
  me.ask = line.replace(/[*_`#]/g, '').slice(0, 140)
}
const QUESTION = /\?["'”*_)\s]*$/
let revivals = new Map<string, Revival>()
/** App ids of the sessions a fresh /alloff order names: those are never sent on or opened again by themselves. */
async function orderedOff($: any): Promise<Set<string>> {
  const raw = await $.fs.read(`${await rootOfConfig($)}/skills/alloff/order.json`).catch(() => '')
  try {
    const o = JSON.parse(String(raw)) as { epoch: number; targets: string[] }
    return (await $.clock.now()) - o.epoch < 30 * 60_000 ? new Set(o.targets) : new Set()
  } catch {
    return new Set()
  }
}
let revivedAt = 0
/** Sessions that closed in the middle are opened again, one at a time, by whichever open one looks first. */
async function bringBack($: any, now: number) {
  if (!me || isRetired || now - revivedAt < 5000 || now - loadedAt < 8000 || now - wokeAt < 90_000) return
  revivedAt = now
  const keys = ((await keysIn($)) as string[]).filter(k => k.startsWith('s:') && k !== 's:' + me!.id)
  const list = ((await Promise.all(keys.map(k => take($, k)))) as (Beat | undefined)[]).filter((b): b is Beat => b?.v === 1)
  const off = await orderedOff($).catch(() => new Set<string>())
  const held = new Set(list.filter(b => b.lid && off.has(b.lid)).map(b => b.id))
  revivals = await reviveOthers($, keeper, list, now, STALE, id => !hasPlace(queue, id) && !held.has(id), b => stillThere($, b), async (b, text) => {
    const row = rows?.find(r => r.lid === b.lid)
    if (row && isAtWork(row)) await stopFar($, row.lid, b.title)
    const no = await message($, b, text)
    await prove($, 'revive', no)
    return no
  }, b => savedOff($, b))
}
/** A hand-off that you ordered and that is saved, whatever way it was carried out: read from what its own check wrote down. */
async function savedOff($: any, b: Beat): Promise<boolean> {
  return hasHandedOff($, await rootOfConfig($).catch(() => ''), b.id, b.go?.lifted ?? 0)
}
/** Marks this session as handed off before anything can take it for one that was cut off. */
async function markSaved($: any) {
  if (!me || me.go?.handed || me.handoff?.state === 'done') return
  if (await savedOff($, me)) me.go = { ...(me.go ?? freshGo()), handed: true, sent: undefined }
}
/** What the app says of a session whose process seems to be gone. */
async function stillThere($: any, b: Beat): Promise<'closed' | 'running' | 'gone' | 'unknown'> {
  if ((await take($, 'p:' + b.id))?.want === 'pause') return 'unknown'
  if (Math.abs((await $.clock.now()) - rowsAt) > 3000) await readApp($)
  const row = rows?.find(r => r.lid === b.lid)
  if (row) return isAtWork(row) ? 'running' : 'closed'
  if (!rows) return 'unknown'
  const word = verdictOf(await askApp($, 'get_session', { session_id: b.lid }))
  return word === 'gone' ? 'gone' : word === 'open' ? 'closed' : 'unknown'
}
/** Sessions you have just told to go on: their cards say so until their own records do. */
const goneOn = new Map<string, number>()
/** Go on, or Restart: your word that a session which stands still should run again. */
async function pressGo($: any, b: Beat) {
  if (demoSince > 0) return tell($, 'This is sample data, so nothing was started.')
  const now = await $.clock.now()
  quickUntil = now + 20_000
  revivals.delete(b.id)
  goneOn.set(b.id, now)
  $.ui.invalidate('ui.render')
  await put($, 'g:' + b.id, { n: 0, at: now, press: now } satisfies Revival)
  if (b.id === me?.id) return keepGoing($, seatOf($))
  revivedAt = 0
}

// ---------- pause and resume, seen from inside the session ----------

/** Stops everything of this session's own, and says so only once it is true. */
async function stopAll($: any) {
  if (!me?.hold || isStopping) return
  isStopping = true
  const hold = me.hold
  try {
    tries++
    const left: string[] = []
    if (turnId !== undefined) await $.turn.abort({ turnId }).catch((err: unknown) => log($, 'abort: ' + String(err)))
    const agents = ((await $.agent.list().catch(() => [])) as any[]).filter(a => a.status === 'running')
    for (const a of agents) if (!jobs.has(a.id)) jobs.set(a.id, { kind: 'helper', what: String(a.description ?? 'a helper') })
    // All at once, so the last one is not kept running while the first is ended.
    if (jobs.size > 0) await Promise.all([...jobs].map(async ([id, job]) => {
      // A command uses nothing while its session waits in the queue, so it may run on.
      if (hold.by === 'line' && (job.kind === 'command' || job.kind === 'watch')) return
      const r = await $.tool.call({ tool: 'TaskStop', task_id: id }).catch((err: unknown) => ({ deny: String(err) }))
      const no = r?.deny ?? (r?.isError ? r.text ?? textOf(r) : undefined)
      if (no === undefined || isOver(String(no))) {
        jobs.delete(id)
        // One that was over by itself has nothing to start again: Resume says so, and it is not run twice.
        if (no === undefined) hold.jobs.push(job)
        else (hold.over ??= []).push(job)
      } else left.push(job.what)
    }))
    const still = ((await $.agent.list().catch(() => [])) as any[]).filter(a => a.status === 'running')
    let isBusy = turnId !== undefined
    if (isBusy) isBusy = (await $.session.info().catch(() => undefined))?.state?.status !== 'idle'
    // Resume may have been pressed meanwhile.
    if (!isHeld || me.hold !== hold) return
    if (!isBusy && still.length === 0 && left.length === 0) {
      turnId = undefined
      hold.isStopped = true
      hold.stuck = undefined
      helpers.clear()
      me.helpers = 0
    } else if (tries >= 5) hold.stuck = left[0] ?? (still[0] ? String(still[0].description) : 'the present reply')
    await save($)
  } finally {
    isStopping = false
  }
}

async function hold($: any, by?: 'line', at?: number) {
  if (!me || isHeld) return
  isHeld = true
  tries = 0
  carry = ''
  const now = at ?? (await $.clock.now())
  const isMidway = turnId !== undefined || me.state === 'work' || me.state === 'ask' || me.isCut === true
  me.hold = { at: now, ...(by ? { by } : {}), isStopped: false, isMidway, jobs: [], asked: me.state === 'ask' ? me.ask : undefined, held: 0 }
  clockOff(now)
  me.state = 'hold'
  me.ask = undefined
  me.doing = undefined
  if (by) void save($)
  else await save($)
  await stopAll($)
}

async function release($: any) {
  if (!me || !isHeld) return
  const isLine = me.hold?.by === 'line'
  const text = needsWord(me) ? resumeText(me, false) : ''
  isHeld = false
  me.hold = undefined
  me.isCut = undefined
  me.state = me.steps.length > 0 && me.steps.every(s => s.status === 'done' || s.status === 'skip') ? 'done' : 'rest'
  me.moved = await $.clock.now()
  if (isLine) void save($)
  else await save($)
  carry = text
  carryTries = 0
  if (carry) await goOn($)
}

/** Sets the session going again. Tried a few times, then handed back to you. */
async function goOn($: any) {
  const text = carry
  if (!text || !me) return
  carry = ''
  const r = await $.prompt.submit({ text, asUser: true }).catch((err: unknown) => ({ drop: String(err) }))
  if (r?.drop === undefined || isHeld) return
  if (++carryTries < 5) {
    carry = text
    return
  }
  me.isCut = true
  await save($)
  $.ui.toast(`Couldn't set "${me.title}" going again. Press Resume once more, or write "continue" there.`)
}

/** Your own command, looked up in the session's list and, where the list lacks it, in your .claude folder. */
async function locate($: any, name: string): Promise<string | undefined> {
  const listed = findCommand((await $.command.list().catch(() => [])) as { name: string }[], name)
  if (listed && !listed.includes(':')) return listed
  return (await commandFile($, name)) ? name : listed
}
/** The file your own command is written in. */
async function commandFile($: any, name: string): Promise<string | undefined> {
  const root = await rootOfConfig($).catch(() => '')
  for (const f of [`${root}/skills/${name}/SKILL.md`, `${root}/commands/${name}.md`]) if (root && (await $.fs.exists(f).catch(() => false))) return f
  return undefined
}
/** What goes beside /handoff here: the title the app shows right now, and demands still on their way. */
async function selfNote($: any): Promise<string> {
  const own = jsonIn(await appCall($, { tool: APP + 'get_session', session_id: 'self' }).catch(() => undefined), '{')
  const ledger = await ledgerNote($, await rootOfConfig($).catch(() => ''), me?.id ?? '', me?.steps).catch(() => '')
  return [handoffNote(realTitle(own?.title ?? (isTerm ? me?.title : undefined)), unsaid(demands.get(me?.id ?? '') ?? [])), ledger].filter(Boolean).join('\n')
}

/** This session has begun a handoff, whoever asked for it: a button, your typing, or /alloff from another session. */
/** A hand-off ends this session's background work at once: nothing of it runs on, and nothing is waited for. */
async function stopJobs($: any) {
  for (const id of [...jobs.keys()]) {
    const r = await $.tool.call({ tool: 'TaskStop', task_id: id }).catch((err: unknown) => ({ deny: String(err) }))
    if (!r?.deny) await jobOver($, id).catch(() => undefined)
  }
}
let toldAllAt = 0
async function handing($: any, isForAll: boolean) {
  const at = await $.clock.now()
  if (isForAll) await put($, 'alloff', at)
  if (isForAll && isTerm && at - toldAllAt > 60_000) { toldAllAt = at; await readBeats($).catch(() => undefined); for (const b of beats) if (b.id !== me?.id && isLive(b, at) && !b.handoff) void pressHandoff($, b).catch((err: unknown) => log($, 'alloff: ' + String(err))) }
  if (!me) return
  void stopJobs($).catch((err: unknown) => log($, 'jobs at hand-off: ' + String(err)))
  if (turnId === undefined) {
    handingAt = at
    return
  }
  commandTurn = turnId
  me.handoff = { at, state: 'running' }
  await save($)
}

/** Runs /handoff here, exactly as if you had typed it, ending the reply under way first. */
async function handOff($: any) {
  if (!me?.handoff || me.handoff.state !== 'waiting') return
  const name = await locate($, 'handoff')
  if (!name) {
    me.handoff.state = 'missing'
    return save($)
  }
  if (turnId !== undefined) {
    await $.turn.abort({ turnId }).catch((err: unknown) => log($, 'abort: ' + String(err)))
    if (turnId !== undefined) return
  }
  if (me.hold && !me.hold.isStopped) return
  me.handoff.state = 'running'
  isLet = isHeld
  isExpected = true
  await save($)
  void $.command.run({ command: name }).catch(async (err: unknown) => {
    log($, '/handoff: ' + String(err))
    isLet = false
    isExpected = false
    if (me?.handoff) me.handoff.state = 'failed'
    await save($)
  })
}

/** /alloff and /handall look after every session themselves, so they run once, here. */
async function runHere($: any, cmd: string) {
  const now = await $.clock.now()
  const say = (text: string, isBad = false) => { note = { text, isBad, at: now }; $.ui.invalidate('ui.render') }
  // One press runs it, at once. A second press within three seconds is the same click again and does nothing.
  if (armed?.name === cmd && now - armed.at < 3000) return
  armed = { name: cmd, at: now }
  if (demoSince > 0) return say(`This is sample data, so /${cmd} did not run.`)
  if (isTerm) return allInTerminals($, cmd)
  say(`/${cmd} is starting.`)
  const name = await locate($, cmd)
  if (!name) return say(`There is no /${cmd} command on this computer, so nothing was sent.`, true)
  const wasBusy = turnId !== undefined && !isHeld
  // With Remote Control on, the app starts sessions only in a reply to a message you typed yourself. A press on an
  // idle session would open a reply it refuses, so the panel starts the sessions itself, which the app does allow.
  if (cmd === 'handall' && !wasBusy && isRemote) return void handHere($)
  errand = { name, cmd, isSeen: false, isPlain: false, at: now }
  // alloff: the order itself is given here and now, by the owner's own script, before any reply starts. Every running
  // session then hands off at its next action, whichever session this button was pressed in and whatever that
  // session is allowed to run. The command still runs afterwards for this session's own hand-off and the idle ones.
  if (cmd === 'alloff') {
    const root = await rootOfConfig($).catch(() => '')
    const script = `${root}/skills/alloff/order.mjs`
    if (root !== '' && (await $.fs.exists(script).catch(() => false)) === true) {
      void put($, 'alloff', now).catch(() => undefined)
      const r = (await $.process.run(['node', script, 'write', ''], { timeoutMs: 20_000 }).catch((err: unknown) => ({ exitCode: 1, stdout: '', stderr: String(err) }))) as { exitCode?: number; stdout?: string; stderr?: string }
      const line = String(r?.stdout ?? '').split('\n').find(l => l.trim() !== '') ?? String(r?.stderr ?? '').trim().slice(0, 160)
      const isGiven = /ORDER STAMPED/.test(line)
      say(isGiven ? 'alloff: the order is given. Every running session hands off at its next action.' : `alloff: the order could not be given here (${line.slice(0, 120) || 'no answer'}). The command runs in this session instead.`, !isGiven)
      void prove($, 'alloff', isGiven ? undefined : 'the order script gave no stamp').catch(() => undefined)
    }
  }
  // /handall starts sessions, which the app allows only in a turn of yours. A command after a reply that was
  // cut short is not one, so a running reply is never ended for it: the command goes into that reply.
  if (cmd === 'handall' && wasBusy) {
    const file = await commandFile($, name)
    commandTurn = turnId
    errand.isOnWay = true
    say(`/${cmd} went into the reply this session is on.`)
    const instead = (why: string) => { commandTurn = undefined; asTyped($, why) }
    void $.prompt.submit({ text: intoReplyText(name, file), asUser: true, wait: false }).then(
      (r: any) => { if (errand) errand.isOnWay = false; if (r?.drop !== undefined) instead(String(r.drop)) },
      (err: unknown) => instead(String(err)),
    )
    return
  }
  // Both commands stop this session's own work first. Ending the reply lets them start at once.
  if (wasBusy) await $.turn.abort({ turnId }).catch((err: unknown) => log($, 'abort: ' + String(err)))
  say(wasBusy ? `/${cmd} is running in this session. The reply it was on has ended.` : `/${cmd} is running in this session.`)
  asTyped($)
}

let isHanding_ = false
/** /handall without a reply: once at a time, and the button shows it until it is done. */
async function handHere($: any) {
  if (isHanding_) return
  isHanding_ = true
  await tell($, 'handall: starting your saved hand-offs. If the app asks you to allow a start, answer it here.')
  $.ui.invalidate('ui.render')
  try {
    const before = { toolN: me?.toolN, fileN: me?.fileN, ms: me?.ms }
    const done = await handAll($, await rootOfConfig($))
    const { text, isBad } = handedWords(done)
    await tell($, text, isBad)
    void prove($, 'handall', done.refused ?? done.failed).catch(() => undefined)
    await retire($, done, before)
  } catch (err) {
    await tell($, `handall: ${String(err).replace(/^Error: /, '').slice(0, 160)}`, true)
  } finally {
    isHanding_ = false
    armed = undefined
    $.ui.invalidate('ui.render')
  }
}

/** Runs the command exactly as if you had typed it. */
function asTyped($: any, why?: string) {
  if (!errand || errand.isPlain || errand.isSeen) return
  if (why !== undefined) log($, `/${errand.cmd}: ${why}`)
  const { name, cmd } = errand
  errand.isPlain = true
  isLet = isHeld
  isExpected = true
  void $.command.run({ command: name }).catch(async (err: unknown) => {
    isLet = false
    isExpected = false
    errand = undefined
    note = { text: `/${cmd} did not run: ${String(err).slice(0, 120)}`, isBad: true, at: await $.clock.now() }
  })
}

async function loaded($: any, skill: unknown) {
  if (errand && !errand.isSeen && isNamed(skill, errand.name)) { errand.isSeen = true; void prove($, errand.cmd).catch(() => undefined) }
  if (isNamed(skill, 'alloff')) await handing($, true)
  else if (isNamed(skill, 'handoff')) await handing($, false)
}

/** Signs in a tool call that a command was loaded. A skill's file read by hand counts as loading it. */
async function seen($: any, e: any) {
  if (e.tool === 'Skill') {
    if (errand && !errand.isSeen && isNamed(e.skill, errand.name)) { errand.isSeen = true; void prove($, errand.cmd).catch(() => undefined) }
    return
  }
  const file = /skills[\\/]+([\w-]+)[\\/]+SKILL\.md/i.exec(String(e.file_path ?? e.command ?? ''))?.[1]
  if (!file) return
  if (errand && !errand.isSeen && isNamed(file, errand.name)) { errand.isSeen = true; void prove($, errand.cmd).catch(() => undefined) }
  // /alloff has every session follow the handoff command by reading it.
  if (!isNamed(file, 'handoff') || me?.handoff?.state === 'running') return
  const at = (await take($, 'alloff')) as number | undefined
  if (at !== undefined && (await $.clock.now()) - at < 1_800_000) await handing($, false)
}

/** After an update took over mid-work: a turn that ended while the copies changed over is noticed here. */
async function steady($: any) {
  const now = await $.clock.now()
  if (now - loadedAt > 90_000) return void (isTakenOver = false)
  if (!me || turnId === undefined || isHeld) return
  if ((await $.session.info().catch(() => undefined))?.state?.status !== 'idle') return void (idleSince = 0)
  if (idleSince === 0) return void (idleSince = now)
  if (now - idleSince < 3000) return
  await lookAgain($)
  await closeUnseen($, now)
  await turnEnds($, seatOf($), { reason: 'answer' }, countReply)
    await markSaved($)
  await save($)
}
/** The list as the session's own file has it, for a change the earlier copy was the last to see. */
async function lookAgain($: any) {
  if (!me || behind === 0) return
  behind--
  const path = String((await $.session.info().catch(() => undefined))?.transcriptPath ?? '')
  if (!path || !(await $.fs.exists(slash(path)).catch(() => false))) return
  const s = await standIn($, slash(path), me.id).catch((err: unknown) => void log($, 'own file: ' + String(err)))
  const key = (l: Step[]) => l.map(x => x.status + x.text).join('|')
  if (!s || !me || s.steps.length === 0 || key(s.steps) === key(me.steps)) return
  // Only what is further on: an older list must not come back.
  const isOver = (l: Step[]) => l.filter(x => x.status === 'done' || x.status === 'skip').length
  if (isOver(s.steps) < isOver(me.steps)) return
  const t = working(me, await $.clock.now())
  const before = me.steps
  me.steps = s.steps
  me.due = nextList(me.due, before, me.steps, estimate(me.steps, t, learned), t, undefined, (demands.get(me.id) ?? []).filter(d => d.state === 'taken').map(d => d.id))
  await save($)
  await listed($, me.due.took, me.id, await $.clock.now())
}
/** A gap in a clock that ticks every second: the computer slept, or this process stood still. */
function feelSleep(now: number) {
  if (beatAt > 0 && now - beatAt > 30_000) { wokeAt = now; slept = now - beatAt }
  beatAt = now
}
let stopFiled: boolean | undefined
/** While you have stopped, paused or handed off this session, a file says so: a guard that lets no reply end with steps open lets this one rest. */
async function fileStop($: any) {
  if (!me || me.under !== undefined) return
  const is = me.hold !== undefined || me.handoff !== undefined && me.handoff.state !== 'failed' && me.handoff.state !== 'missing' || me.go?.handed === true || me.go?.end?.why === 'stopped'
  if (is === stopFiled) return
  const root = await rootOfConfig($).catch(() => '')
  if (root === '') return
  stopFiled = is
  const path = `${root}/lanterns/stop/${me.id}`
  if (is) await $.fs.write(path, new Date(await $.clock.now()).toISOString()).catch(() => { stopFiled = undefined })
  else await $.fs.remove(path).catch(() => undefined)
}
/** Looks twice a second at what you last asked of this session. */
async function obey($: any) {
  if (!me || isRetired) return
  feelSleep(await $.clock.now())
  await fileStop($)
  if (isTakenOver) await steady($)
  const c = await take($, 'c:' + me.id, { isVersioned: true })
  const ask = c?.value as Ask | undefined
  if (ask && !ask.isTaken) {
    const mine = await put($, 'c:' + me.id, { ...ask, isTaken: true }, { ifVersion: c.version })
    // One that waited while the session was closed is old news.
    if (mine?.isSet !== false && (await $.clock.now()) - ask.at < 120_000) {
      me.handoff = { at: ask.at, state: 'waiting' }
      me.next = undefined
      // Written down before the reply is ended: that end is also when a new version of this mod is loaded, and the fresh
      // copy knows only what stands in the record.
      wroteAt = 0
      await save($)
    }
  }
  if (me.handoff?.state === 'waiting') await handOff($)
  const w = (await take($, 'w:' + me.id)) as Want | undefined
  if (w && w.at > (me.want?.at ?? 0)) {
    await drop($, 'w:' + me.id)
    // A model and an effort chosen one after the other both stand.
    me.want = { ...(me.want?.no ? {} : me.want), ...w, no: undefined, isTold: false, was: { ...base } }
    await save($)
  }
  if (me.want && !me.want.isTold && !isHeld) await takeOn($)
  if (isTerm) await grant($)
  await feed($)
  const key = 'p:' + me.id
  const held = await take($, key, { isVersioned: true })
  const order = held?.value as Order | undefined
  if (order?.want === 'stop' && !order.isTaken) {
    // Ends the reply and nothing else. Nothing goes on by itself after it, and one that comes late is not run.
    if ((await drop($, key, { ifVersion: held.version }))?.isDeleted !== false && (await $.clock.now()) - order.at < 20_000) await stopReply($)
  } else if (order?.want === 'pause') {
    // You paused one that only stood in the queue: now it is yours.
    if (me.hold?.by === 'line') { delete me.hold.by; await save($) }
    if (!isHeld) await hold($)
    else if (me.hold && !me.hold.isStopped) await stopAll($)
  } else if (order?.want === 'run' && !order.isTaken && (isHeld || me.isCut)) {
    const mine = await put($, key, { ...order, isTaken: true }, { ifVersion: held.version })
    if (mine?.isSet === false) return
    if (await takes($, deskOf($))) return
    if (!isHeld) {
      isHeld = true
      me.hold = undefined
    }
    await release($)
  } else if (carry) await goOn($)
  await keepGoing($, seatOf($))
  await bringBack($, await $.clock.now())
}

// ---------- a session in a terminal ----------

let namedAt = 0
let titledSize = -1
const naming = newNaming()
/** The whole of its file was looked through for a name you gave long ago. */
let isSearched = false
const lastIn = (text: string, key: string) => { const all = [...text.matchAll(new RegExp(`"${key}":("(?:[^"\\\\]|\\\\.)*")`, 'g'))].pop(); try { return all ? String(JSON.parse(all[1]!)).trim() : '' } catch { return '' } }
/** Who gave this session the name it has, by Claude Code's own file or by the app's. */
async function whoseName($: any): Promise<Whose | undefined> {
  if (!me) return undefined
  if (!isTerm) {
    if (!me.lid) return undefined
    for (const dir of await metaDirs($)) {
      const path = `${dir}/${me.lid}.json`
      if (!(await $.fs.exists(path))) continue
      const j = JSON.parse(String(await $.fs.read(path))) as { title?: string; titleSource?: string }
      return { by: j.titleSource === 'user' ? 'you' : j.titleSource === 'tool' ? 'tool' : j.title ? 'auto' : 'none', title: String(j.title ?? '').trim() }
    }
    return undefined
  }
  const path = slash(String((await $.session.info().catch(() => undefined))?.transcriptPath ?? ''))
  const size = path === '' ? 0 : Number((await $.fs.stat(path).catch(() => undefined))?.size ?? 0)
  if (size === 0) return { by: 'none', title: '' }
  let custom = '', ai = ''
  // From its end backwards. Once it was read to its start, only what is new can hold a name.
  for (let end = size, part = 300_000; end > 0 && custom === ''; end -= part - 400, part = 2_000_000) {
    const from = Math.max(0, end - part), text = String(await $.fs.read(path, { offset: from, length: end - from }))
    custom = lastIn(text, 'customTitle')
    ai ||= lastIn(text, 'aiTitle')
    if (isSearched || from === 0) break
  }
  isSearched = true
  return custom ? { by: 'you', title: custom } : ai ? { by: 'auto', title: ai } : { by: 'none', title: '' }
}
const nameSeat = ($: any): NameSeat => ({
  n: naming, isLater: () => isTerm, whose: () => whoseName($), say: text => log($, text),
  id: () => (me && me.under === undefined && me.away === undefined && !isRetired ? me.id : undefined),
  steps: () => me?.steps.filter(s => s.status !== 'skip').map(s => s.text) ?? [],
  others: () => beats.filter(b => b.id !== me?.id && b.title !== '').map(b => b.title),
  before: () => beats.filter(b => me !== undefined && b.id !== me.id && b.under === undefined && (b.startedAt < me.startedAt || (b.startedAt === me.startedAt && b.id < me.id))).map(b => b.title),
  give: async name => {
    if (!me) return 'no session'
    if (!isTerm) {
      const r = await appCall($, { tool: APP + 'set_session_title', session_id: 'self', title: name }).catch((err: unknown) => ({ deny: String(err) }))
      const no = r?.deny ?? (r?.isError || r?.result?.isError ? textOf(r) || 'the app said no' : undefined)
      if (no !== undefined) return String(no)
    }
    me.title = name
    await save($)
    $.ui.invalidate('ui.render')
    return undefined
  },
})
/** The name the terminal itself shows for this session: the one you gave with /rename, else the one Claude Code found. */
async function readTitle($: any) {
  if (!me || (await $.clock.now()) - namedAt < 60_000) return
  const path = slash(String((await $.session.info().catch(() => undefined))?.transcriptPath ?? ''))
  me.sid = /([^/]+)\.jsonl$/.exec(path)?.[1] ?? me.sid
  const size = path === '' ? 0 : Number((await $.fs.stat(path).catch(() => undefined))?.size ?? 0)
  if (size === 0 || size === titledSize) return
  titledSize = size
  const part = 300_000, text = String(await $.fs.read(path, { offset: Math.max(0, size - part), length: part }))
  // Sent to the background, it goes on there under a new id: this one is only its old shell, and would stand on the panel
  // as a second card of the same name. A message of yours here makes it a session again.
  const gone = text.lastIndexOf('"type":"continued-in"')
  if (gone >= 0 && gone > text.lastIndexOf('"type":"user"') && me.away === undefined && turnId === undefined) { me.away = await $.clock.now(); me.go = undefined; me.next = undefined; me.state = 'rest'; await save($) }
  // A name found here stands on the panel at once, while Claude Code may take it only after the reply.
  const custom = lastIn(text, 'customTitle'), here = naming.kept?.isYours ? undefined : naming.kept?.set
  const title = custom && !isFromHere(naming.kept, custom) ? custom : here ?? (custom || lastIn(text, 'aiTitle'))
  if (title && title !== me.title) { me.title = title.slice(0, 200); await save($) }
}
async function nameTick($: any) {
  await tickName($, nameSeat($))
  // A session that stands still gets no message that could bring it its name: then the command does, while nothing runs.
  if (!isTerm || turnId !== undefined || isHeld || commandTurn !== undefined || me?.state === 'ask' || me?.state === 'work') return
  const name = await owedName($, nameSeat($))
  if (name) await $.command.run({ command: 'rename', args: name }).catch((err: unknown) => log($, 'rename: ' + String(err)))
}
/** handall and alloff in a terminal: for terminal sessions alone. */
async function allInTerminals($: any, cmd: string) {
  if (cmd === 'handall') {
    if (isHanding_) return
    isHanding_ = true
    await tell($, 'handall: opening your saved hand-offs, each in a split pane of this tab.')
    $.ui.invalidate('ui.render')
    try { const r = await tabsForAll($, await rootOfConfig($), me?.cwd ?? '.'); await tell($, r.text, r.isBad) } finally { isHanding_ = false; armed = undefined; $.ui.invalidate('ui.render') }
    return
  }
  const now = await $.clock.now()
  const list = [...beats.filter(b => b.id !== me?.id && isLive(b, now) && !b.handoff), ...(me ? [me] : [])]
  await tell($, `alloff: ${list.length} terminal ${list.length === 1 ? 'session hands' : 'sessions hand'} off now. No desktop session is touched.`)
  await Promise.all(list.map(b => pressHandoff($, b)))
}
/** Carries out what a panel asked of this terminal session: its name, its pin, or to leave the panel. */
async function grant($: any) {
  if (!me) return
  const c = await take($, wish2Key(me.id), { isVersioned: true }), w = c?.value as Wish2 | undefined
  if (!w || (await drop($, wish2Key(me.id), { ifVersion: c.version }))?.isDeleted === false) return
  if (w.pin !== undefined) me.pin = w.pin || undefined
  if (w.title) {
    me.title = w.title
    namedAt = await $.clock.now()
    // Its own name, as /rename gives it. While it replies that waits, and the panel has the name already.
    void $.command.run({ command: 'rename', args: w.title }).catch((err: unknown) => log($, 'rename: ' + String(err)))
  }
  if (w.away === false) { me.away = undefined; me.back = w.at }
  if (w.away && (await $.clock.now()) - w.at < 20_000) {
    // First of all the mark: what ends below sends its notice at once, and that must start nothing.
    me.away = await $.clock.now()
    me.go = undefined
    me.next = undefined
    await stopReply($)
    await stopJobs($)
    for (const a of ((await $.agent.list().catch(() => [])) as any[]).filter(a => a.status === 'running')) await $.tool.call({ tool: 'TaskStop', task_id: a.id }).catch(() => undefined)
    me.state = 'rest'
    me.ask = undefined
  }
  await save($)
}
/** Leaves a wish for a terminal session and waits until it has taken it. Why not, or nothing. */
async function wishOf($: any, b: Beat, w: Omit<Wish2, 'at'>): Promise<string | undefined> {
  const at = await $.clock.now(), key = wish2Key(b.id)
  const old = (await take($, key)) as Wish2 | undefined
  await put($, key, { ...(old && at - old.at < 20_000 ? old : {}), ...w, at } satisfies Wish2)
  if (b.id === me?.id) { await grant($); return undefined }
  for (let i = 0; i < 40; i++) { await $.clock.sleep(250); if (((await take($, key)) as Wish2 | undefined)?.at !== at) return undefined }
  await drop($, key)
  return 'it does not answer'
}
/** Archive on a terminal session: what runs in it is stopped and its card goes. It comes back with your next message there. */
/** The terminal sessions in which nothing runs, as the all button takes them: none that is paused, asks or has been put away. */
const idleTerms = (now: number): Beat[] => [...beats.filter(b => b.id !== me?.id), ...(me ? [me] : [])].filter(b => withShells([b], shells)[0] === b && !b.jobs?.includes('A command in the background') && now - b.at <= staleOf(b) && b.away === undefined && !isAwayHere(b) && !isLive(b, now) && !b.hold && !b.isCut && b.state !== 'ask' && b.under === undefined && !needs.has(b.id) && orders.get(b.id)?.want !== 'pause' && !(demands.get(b.id) ?? []).some(d => isDue(d, now)))
/** Put away from this panel: gone from it with the press, before the session itself has answered. */
const awayHere = new Map<string, number>()
const isAwayHere = (b: Beat) => { const at = awayHere.get(b.id); return at !== undefined && b.moved <= at + 1500 && !(b.state === 'work' && b.startedAt > at) }
/** Tells each of them, all at once. One that does not answer within three seconds is put away in its record all the same. */
async function putAll($: any, list: Beat[]) {
  const at = await $.clock.now()
  for (const b of list) awayHere.set(b.id, at)
  void noteUndo($, list.map(b => ({ lid: b.id, title: b.title })), at).catch((err: unknown) => log($, 'undo: ' + String(err)))
  $.ui.invalidate('ui.render')
  void Promise.all(list.map(async b => {
    const key = wish2Key(b.id)
    await put($, key, { away: true, at } satisfies Wish2)
    if (b.id === me?.id) return grant($)
    for (let i = 0; i < 12; i++) { await $.clock.sleep(250); if (((await take($, key)) as Wish2 | undefined)?.at !== at) return }
    const old = (await take($, 's:' + b.id)) as Beat | undefined
    if (old && awayHere.has(b.id)) await put($, 's:' + b.id, { ...old, away: at, state: 'rest', ask: undefined, next: undefined, helpers: 0, jobs: undefined })
  })).then(() => { readAt = 0 }).catch((err: unknown) => log($, 'away: ' + String(err)))
}
/** Where the desktop app keeps its own sessions on this computer. */
async function appFolder($: any): Promise<string | undefined> {
  const at = platform === 'windows' ? await $.env.get('APPDATA').catch(() => '') : await $.env.get('HOME').catch(() => '')
  return at ? `${String(at).replace(/\\/g, '/')}${platform === 'windows' ? '' : '/Library/Application Support'}/Claude/claude-code-sessions` : undefined
}
/**
 * Whether one in the app's list stays there: it runs, waits for you or is paused, or it was cut off in the middle of its
 * work, for which its card offers Resume for a day. An open terminal counts by its card alone.
 */
async function staysListed($: any, root: string, x: Listed, live: { isBusy: boolean } | undefined, idle: Set<string>, now: number): Promise<boolean> {
  if (x.sid === me?.id) return !idle.has(x.sid)
  if (orders.get(x.sid)?.want === 'pause') return true
  const b = await $.fs.read(`${root}/lanterns/${x.kind === 'cli' ? 'beats-cli' : 'beats'}/s-${x.sid}.json`).then((s: unknown) => JSON.parse(String(s)).value as Beat, () => undefined)
  if (b && !idle.has(x.sid) && (b.hold !== undefined || b.state === 'ask' || isLive(b, now) || ((b.isCut || b.isMid) && !b.handoff && !b.go?.handed && b.away === undefined && now - b.moved < 24 * 3_600_000))) return true
  return live !== undefined && (x.kind === 'cli' ? !idle.has(x.sid) : live.isBusy)
}
/** Archives in the desktop app's list whatever does not run: what ran in a terminal, with its entry in Remote Control, and `isOwnToo` the app's own sessions. */
async function sweepList($: any, isOwnToo: boolean, idle: Set<string>, only?: string[]): Promise<{ gone: Undo['list']; kept: number; why?: string }> {
  const root = await rootOfConfig($), base = isOwnToo ? await appFolder($) : undefined
  const [all, live] = await Promise.all([listedOnes($, root, base), liveOnes($, root, platform)])
  const todo: Listed[] = [], gone: Undo['list'] = [], now = await $.clock.now()
  let kept = 0, why: string | undefined
  await many(only ? all.filter(x => only.includes(x.sid)) : all, 16, async x => { if (!only && (await staysListed($, root, x, live.get(x.sid), idle, now))) kept++; else todo.push(x) })
  if (todo.length === 0) return { gone, kept }
  if (!only) sweeping = { done: 0, of: todo.length }
  $.ui.invalidate('ui.render')
  const sign = todo.some(x => x.remote.length > 0) ? await $.session.authorize().catch(() => undefined) : undefined
  todo.sort((a, b) => b.mtimeMs - a.mtimeMs)
  await many(todo, 16, async x => {
    const no = await setListed($, root, x, true, sign)
    if (no) why = no
    gone.push({ lid: x.sid, title: x.title, desk: { sid: x.sid, dir: x.dir, remote: x.remote } })
    if (sweeping && !only && ++sweeping.done % 8 === 0) $.ui.invalidate('ui.render')
  })
  return { gone, kept, ...(why ? { why } : {}) }
}
/** What was archived in one press, so that Undo brings all of it back. */
async function undoAll($: any, at: number, list: Undo['list']) {
  const cards = undo && undo.at >= at - 3000 ? undo.list.filter(x => !list.some(y => y.lid === x.lid)) : []
  undo = { at: await $.clock.now(), list: [...list, ...cards] }
  await put($, 'undo', undo)
}
async function sweepTerms($: any) {
  const at = await $.clock.now(), list = idleTerms(at), idle = new Set(list.map(b => b.id))
  if (list.length > 0) await putAll($, list)
  try {
    sweeping = { done: 0, of: 0 }
    await tell($, list.length > 0 ? `Archived ${list.length} here. Now the list of the desktop app…` : 'Looking through the list of the desktop app…')
    const { gone, kept, why } = await sweepList($, true, idle)
    const far = gone.filter(x => !idle.has(x.lid)).length
    if (gone.length > 0) { await undoAll($, at, gone); await prove($, 'sweep') }
    const said = [list.length > 0 ? `${list.length} here` : '', far > 0 ? `${far} in the desktop app's list` : ''].filter(Boolean).join(' and ')
    await tell($, `${said ? `Archived ${said}.` : 'Nothing to archive.'}${kept > 0 ? ` Kept ${kept} that ${kept === 1 ? 'runs, waits for you or is' : 'run, wait for you or are'} paused.` : ''}${why ? ` One thing did not work: ${why}.` : ''}${far > 0 ? ' The app shows it when you turn to it, or within half a minute.' : ''}`, why !== undefined)
  } finally {
    sweeping = undefined
    $.ui.invalidate('ui.render')
  }
}
/** Archive on one terminal session: what runs in it is stopped and its card goes. It comes back with your next message there. */
async function putAway($: any, b: Beat) {
  const at = await $.clock.now(), isClosed = at - b.at > staleOf(b)
  await tell($, isClosed ? `"${b.title}" is off the panel.` : `"${b.title}" is stopped and off the panel. Its terminal stays open, and your next message there brings the card back.`)
  await putAll($, [b])
  // In the app's list as well, once what it still wrote has landed: a mark counts only while nothing was written since.
  $.clock.after(isClosed ? 50 : 4000, () => void sweepList($, false, new Set(), [b.id]).then(r => (r.gone.length > 0 ? undoAll($, at, r.gone) : undefined)).catch((err: unknown) => log($, 'archive in the list: ' + String(err))))
}

// ---------- archive ----------

const LIVE = /live work|still (running|working)|is running|busy|remote control|queued|background/i
/** Archives one session through the app. Returns why not, or undefined once it is done. */
async function archiveFar($: any, lid: string): Promise<string | undefined> {
  const r = await appCall($, { tool: APP + 'archive_session', session_id: lid, reason: 'Archived from the Lanterns panel' }).catch((err: unknown) => ({ deny: String(err) }))
  const no = r?.deny ?? (r?.isError || r?.result?.isError ? textOf(r) || 'the app said no' : undefined)
  return no === undefined || /already archived/i.test(String(no)) ? undefined : String(no).replace(/\s+/g, ' ').slice(0, 160)
}
/**
 * A session linked to Remote Control is never archived by a call, also when nothing runs in it: the app then says that it
 * still has live work. Your press means this session, so its link is switched off, which archiving does anyway. True when
 * there was a link and it is off now.
 */
async function unlink($: any, lid: string): Promise<boolean> {
  const at = jsonIn(await appCall($, { tool: APP + 'get_session', session_id: lid }).catch(() => undefined), '{')
  if (!/^(on|connecting)$/.test(String(at?.remoteControlState ?? ''))) return false
  const r = await appCall($, { tool: APP + 'set_remote_control', session_id: lid, enabled: false }).catch((err: unknown) => ({ deny: String(err) }))
  return !(r?.deny ?? (r?.isError || r?.result?.isError))
}
/** What was noted to bring back is taken off again: that session was not archived after all. */
async function dropUndo($: any, lid: string) {
  if (!undo?.list.some(x => x.lid === lid)) return
  const list = undo.list.filter(x => x.lid !== lid)
  undo = list.length > 0 ? { ...undo, list } : undefined
  await (undo ? put($, 'undo', undo) : drop($, 'undo'))
}
async function noteUndo($: any, list: Undo['list'], at: number) {
  const old = undo
  undo = { at, list: old && at - old.at < 3000 ? [...old.list, ...list] : list }
  await put($, 'undo', undo)
}
/** Whether anything of a session still runs, waits to run, or is on its way to it. */
const isLive = (b: Beat, now: number) => now - b.at <= STALE && (b.state === 'work' || b.helpers > 0 || (b.jobs?.length ?? 0) > 0 || (b.wakes ?? 0) > 0 || b.next !== undefined || b.handoff?.state === 'waiting' || b.handoff?.state === 'running')
/** One press on a card. What still runs in it is ended first, as Pause does it, so nothing goes on out of sight. */
async function pressArchive($: any, b: Beat) {
  if (demoSince > 0) return tell($, 'This is sample data, so nothing was archived.')
  if (archiving.has(b.id)) return
  if (b.term) return putAway($, b)
  const at = await $.clock.now()
  if (!b.lid) return tell($, `"${b.title}" has no link to the app yet, so it was not archived. Try again in a few seconds.`, true)
  const lid = b.lid
  archiving.set(b.id, at)
  reviving.delete(lid)
  $.ui.invalidate('ui.render')
  try {
    const row = rows?.find(r => r.lid === lid)
    const isOn = b.id === me?.id ? turnId !== undefined || jobs.size > 0 || helpers.size > 0 || (me.wakes ?? 0) > 0 : isLive(b, at) || b.state === 'ask' || (row !== undefined && isAtWork(row))
    if (isOn && !b.hold?.isStopped) {
      await press($, [b], 'pause')
      // The app stops it as well, at once: the archive does not wait for the session to answer.
      void stopFar($, lid, b.title).catch(() => undefined)
      for (let i = 0; i < 30; i++) {
        await $.clock.sleep(100)
        if (b.ver === undefined) break
        const now = b.id === me?.id ? me : ((await take($, 's:' + b.id)) as Beat | undefined)
        if (now?.hold?.isStopped) break
      }
    }
    const recs: [string, unknown][] = []
    // From memory where the store does not answer soon: the archive does not stand behind it.
    for (const [k, known] of [['s:' + b.id, b], ['p:' + b.id, orders.get(b.id)], ['l:' + lid, holds.get(lid)]] as [string, unknown][]) {
      const got = await soon($, take($, k), 700)
      const v = got ? got.v : known
      if (v !== undefined) recs.push([k, v])
    }
    if (b.id === me?.id) await noteUndo($, [{ lid, title: b.title, recs }], at)
    let no = await archiveFar($, lid)
    // Your press on its own card means this one, pinned or not: the pin is taken off and it goes.
    if (no !== undefined && /pinned/i.test(no)) {
      await appCall($, { tool: 'mcp__ccd_sidebar__set_pinned', session_id: lid, pinned: false }).catch((err: unknown) => log($, 'unpin: ' + String(err)))
      no = await archiveFar($, lid)
    }
    for (let i = 0; i < 40 && no !== undefined && LIVE.test(no); i++) {
      // Its work is stopped by now: what still holds it is its link.
      if (i === 0 || i === 5) await unlink($, lid).catch(() => false)
      await $.clock.sleep(i === 0 ? 50 : 200)
      no = await archiveFar($, lid)
    }
    void prove($, 'archive', no).catch(() => undefined)
    if (no !== undefined) await dropUndo($, lid).catch((err: unknown) => log($, 'undo: ' + String(err)))
    if (no !== undefined) return tell($, `"${b.title}" was not archived: ${no}.${isOn ? ' Its work is stopped, and Resume starts it again.' : ''}`, true)
    rows = rows?.filter(r => r.lid !== lid)
    verdicts.set(lid, { word: 'gone', at: await $.clock.now() })
    if (b.id !== me?.id) await noteUndo($, [{ lid, title: b.title, recs }], await $.clock.now()).catch((err: unknown) => log($, 'undo: ' + String(err)))
    await forget($, lid)
  } finally {
    archiving.delete(b.id)
    $.ui.invalidate('ui.render')
  }
}
type Stand = 'idle' | 'running' | 'paused' | 'asks' | 'unread'
/** What our own records say of a session: anything but idle keeps it. */
function standOf(lid: string, cwd: string, w: { beats: Beat[]; orders: Map<string, Order>; holds: Map<string, AppHold>; demands: Demand[]; needs: Set<string> }, now: number): Stand {
  if (w.holds.has(lid)) return 'paused'
  let out: Stand = 'idle'
  // One that does not know its own id yet is matched by its folder, on the safe side.
  for (const b of w.beats.filter(b => b.lid === lid || (!b.lid && !b.term && b.cwd !== undefined && slash(b.cwd).toLowerCase() === slash(cwd).toLowerCase()))) {
    if (isLive(b, now) || w.demands.some(d => d.sid === b.id && isDue(d, now))) return 'running'
    if (b.hold || w.orders.get(b.id)?.want === 'pause' || b.isCut || (now - b.at > STALE && b.isMid && !b.handoff)) out = 'paused'
    else if (b.state === 'ask' || w.needs.has(b.id)) out = 'asks'
  }
  if (w.demands.some(d => d.sid === 'app:' + lid && isDue(d, now))) return 'running'
  return out
}
/** The app's own word on one session, asked right before it would be archived. */
function readStand(text: string): Stand {
  const i = text.indexOf('{')
  try {
    const s = i < 0 ? undefined : JSON.parse(text.slice(i, text.lastIndexOf('}') + 1))
    if (!s?.sessionId) return 'unread'
    if (s.isRunning === true || s.state === 'working') return 'running'
    if (s.state === 'needs_input') return 'asks'
    // Whatever else it reports as still going on counts as running.
    for (const [k, v] of Object.entries(s)) if (/background|pending|queued|scheduled|wakeup|cron|subagent|activeTask|liveWork/i.test(k) && (v === true || (typeof v === 'number' && v > 0) || (Array.isArray(v) && v.length > 0))) return 'running'
    return 'idle'
  } catch {
    return 'unread'
  }
}
async function records($: any) {
  const keys = (await keysIn($)) as string[]
  const all = async <V>(p: string) => (await Promise.all(keys.filter(k => k.startsWith(p)).map(async k => [k.slice(2), await take($, k)] as [string, V]))).filter(([, v]) => v !== undefined)
  return {
    beats: (await all<Beat>('s:')).map(([, b]) => b).filter(b => b.v === 1), orders: new Map(await all<Order>('p:')), holds: new Map(await all<AppHold>('l:')),
    demands: (await all<Demand>('a:')).map(([, d]) => d), needs: new Set((await all<{ sid: string }>('n:')).map(([, n]) => n.sid)),
  }
}
async function askApp($: any, tool: string, args: Record<string, unknown>): Promise<string> {
  return appCall($, { tool: APP + tool, ...args }).then((r: any) => String(r?.deny ?? textOf(r)), (err: unknown) => String(err))
}
/** Archives every session in which nothing runs. A running one, a paused one and one that waits for you stay, and so does one that cannot be read. */
async function sweep($: any, isTrial = false) {
  if (sweeping) return
  if (demoSince > 0) return tell($, 'This is sample data, so nothing was archived.')
  if (isTerm) return sweepTerms($)
  const at = await $.clock.now()
  sweeping = { done: 0, of: idleCount(at) }
  $.ui.invalidate('ui.render')
  const kept = new Map<string, Stand>()
  const gone: Undo['list'] = []
  const refusals: string[] = []
  let isShort = false
  const hidden: string[] = []
  const took: number[] = []
  try {
    // The app gives its list in portions of its own size. What is archived leaves it, so the next look shows what was behind.
    for (let look = 0; look < 200; look++) {
      // The list the panel read a few seconds ago serves the first look: asking again would cost the press a second.
      let got = look === 0 && rows && at - rowsAt < 6000 ? rows : rowsOf(await askApp($, 'list_sessions', { include_archived: false, limit: 500 }))
      // No list from the app this once: the one the panel read a moment ago serves, so the press never ends on nothing.
      // The app itself is asked about each session before it goes, and refuses one that still works.
      if (!got && look === 0 && rows && at - rowsAt < 20_000) got = rows
      if (!got) {
        await $.clock.sleep(300)
        got = rowsOf(await askApp($, 'list_sessions', { include_archived: false, limit: 500 }))
      }
      if (!got) { isShort = true; break }
      const todo = got.filter(r => !kept.has(r.lid) && !gone.some(g => g.lid === r.lid) && r.lid !== me?.lid && (!isTrial || TRIAL.test(r.title)))
      if (todo.length === 0) break
      sweeping.of = Math.max(sweeping.of, gone.length + todo.filter(r => !isAtWork(r)).length)
      // Their cards leave the panel at this moment, before the app has answered; one that stays after all comes back.
      {
        const w = { beats, orders, holds, demands: [...demands.values()].flat(), needs: new Set(needs.keys()) }
        for (const r of todo) if (!isAtWork(r) && standOf(r.lid, r.cwd, w, at) === 'idle') for (const id of [appId(r.lid), ...allBeats.filter(b => b.lid === r.lid).map(b => b.id)]) if (!archiving.has(id)) { archiving.set(id, at); hidden.push(id) }
        $.ui.invalidate('ui.render')
      }
      const recs = await records($)
      const one = async (r: Row) => {
        if (isAtWork(r)) return void kept.set(r.lid, r.state === 'needs_input' && !r.isRunning ? 'asks' : 'running')
        // Asked of the app for all of them at the same time, right before it would go: what started since the list
        // was read, and one the app cannot read, stays.
        // Where the list is of this very moment the app is not asked again: it refuses by itself to archive one with live work.
        const word = (await $.clock.now()) - rowsAt < 6000 && got === rows ? 'idle' : readStand(await askApp($, 'get_session', { session_id: r.lid }))
        if (word !== 'idle') return void kept.set(r.lid, word)
        const mine = standOf(r.lid, r.cwd, recs, at)
        if (mine !== 'idle') return void kept.set(r.lid, mine)
        const t0 = await $.clock.now()
        let no = await archiveFar($, r.lid)
        took.push((await $.clock.now()) - t0)
        // Not running means it goes, pinned or not: the pin is taken off and it is tried once more.
        if (no !== undefined && /pinned/i.test(no)) {
          await appCall($, { tool: 'mcp__ccd_sidebar__set_pinned', session_id: r.lid, pinned: false }).catch((err: unknown) => log($, 'unpin: ' + String(err)))
          no = await archiveFar($, r.lid)
        }
        // The app itself said a moment ago that nothing runs in it: only its link can hold it.
        if (no !== undefined && LIVE.test(no) && (await unlink($, r.lid).catch(() => false))) no = await archiveFar($, r.lid)
        if (no === undefined) {
          reviving.delete(r.lid)
          gone.push({ lid: r.lid, title: r.title })
          sweeping!.done++
        } else if (LIVE.test(no)) kept.set(r.lid, 'running')
        else {
          kept.set(r.lid, 'unread')
          refusals.push(no)
        }
      }
      const queue = [...todo]
      // All of them at the same time: the whole press takes about as long as one session does.
      await Promise.all(Array.from({ length: 64 }, async () => { for (let r = queue.shift(); r; r = queue.shift()) await one(r) }))
      $.ui.invalidate('ui.render')
    }
    const n = (s: Stand) => [...kept.values()].filter(x => x === s).length
    const isOwnIdle = !isTrial && me !== undefined && me.lid !== undefined && turnId === undefined && !isHeld && me.state !== 'ask' && !me.isCut && !isLive({ ...me, at: await $.clock.now() }, await $.clock.now()) && jobs.size === 0 && !(demands.get(me.id) ?? []).some(d => isOpenDemand(d))
    const total = gone.length + (isOwnIdle && !isShort ? 1 : 0)
    const parts = [n('running') + (me && !isOwnIdle && (turnId !== undefined || jobs.size > 0 || helpers.size > 0) ? 1 : 0), n('paused') + (isHeld ? 1 : 0), n('asks') + (me?.state === 'ask' ? 1 : 0), n('unread')]
    const said = [parts[0] ? `${parts[0]} running` : '', parts[1] ? `${parts[1]} paused` : '', parts[2] ? `${parts[2]} waiting for you` : '', parts[3] ? `${parts[3]} it could not ${refusals.length ? `archive (${refusals[0]})` : 'read'}` : ''].filter(Boolean)
    if (gone.length > 0) await prove($, 'sweep')
    else if (isShort || refusals.length > 0) await prove($, 'sweep', refusals[0] ?? 'the app gave no list')
    if (gone.length > 0 || isOwnIdle) await noteUndo($, isOwnIdle && !isShort ? [...gone, { lid: me!.lid!, title: me!.title }] : gone, await $.clock.now())
    const over = await $.clock.now()
    for (const g of gone) verdicts.set(g.lid, { word: 'gone', at: over })
    // Each record taken off is a write of its own: the panel says how it went before the last of them.
    const cleaning = Promise.all(gone.map(g => forget($, g.lid))).catch((err: unknown) => log($, 'after archiving: ' + String(err)))
    rows = rows?.filter(r => !gone.some(g => g.lid === r.lid))
    await tell($, `${total === 0 ? 'Nothing to archive' : `Archived ${total}`}${said.length ? `, kept ${said.join(', ')}` : ''}.${isShort ? ' Then the app stopped giving its list, so press it again for the rest.' : ''}`, isShort || parts[3]! > 0)
    // This one goes last, since the panel in it goes with it.
    if (isOwnIdle && !isShort) {
      await cleaning
      const lid = me!.lid!
      let no = await archiveFar($, lid)
      if (no !== undefined && LIVE.test(no) && (await unlink($, lid).catch(() => false))) no = await archiveFar($, lid)
      if (no !== undefined) { await dropUndo($, lid).catch(() => undefined); await tell($, `Archived ${gone.length}. This session stayed: ${no}.`, true) }
    }
  } finally {
    for (const id of hidden) archiving.delete(id)
    sweptIn = { ms: (await $.clock.now().catch(() => at)) - at, n: gone.length, each: took.length ? Math.round(took.reduce((a, b) => a + b, 0) / took.length) : 0 }
    sweeping = undefined
    $.ui.invalidate('ui.render')
  }
}
/** How long the last press on the all button took, how many went, and the app's time for one. */
let sweptIn: { ms: number; n: number; each: number } | undefined
/** How many sessions the button would archive, as far as is known now. */
function idleCount(now: number): number {
  if (isTerm) return idleTerms(now).length
  const w = { beats, orders, holds, demands: [...demands.values()].flat(), needs: new Set(needs.keys()) }
  const isOwn = me?.lid !== undefined && turnId === undefined && !isHeld && me.state !== 'ask' && jobs.size === 0 && helpers.size === 0 && !(me.wakes ?? 0) && !me.isCut
  return (rows ?? []).filter(r => r.lid !== me?.lid && !isAtWork(r) && standOf(r.lid, r.cwd, w, now) === 'idle').length + (isOwn ? 1 : 0)
}
/** Brings back what the last press archived. One that was stopped for it comes back paused. */
async function pressUndo($: any) {
  if (isUndoing) return
  if (isTerm) {
    const u = (await take($, 'undo')) as Undo | undefined
    if (!u) return
    await drop($, 'undo')
    undo = undefined
    for (const x of u.list) awayHere.delete(x.lid)
    $.ui.invalidate('ui.render')
    const desk = u.list.filter(x => x.desk)
    if (desk.length > 0) {
      const root = await rootOfConfig($), sign = desk.some(x => x.desk!.remote.length > 0) ? await $.session.authorize().catch(() => undefined) : undefined
      void many(desk, 16, x => setListed($, root, x.desk!, false, sign)).catch((err: unknown) => log($, 'undo: ' + String(err)))
    }
    // An archived one is no longer among the cards: its record is read and put back at once, then its session is told.
    await Promise.all(u.list.map(async x => {
      if (x.lid === me?.id) return void (await wishOf($, me!, { away: false }))
      const b = (await take($, 's:' + x.lid)) as Beat | undefined
      if (!b) return
      await put($, 's:' + x.lid, { ...b, away: undefined, back: await $.clock.now() })
      void wishOf($, b, { away: false }).catch((err: unknown) => log($, 'undo: ' + String(err)))
    }))
    readAt = 0
    await readBeats($)
    $.ui.invalidate('ui.render')
    const n = u.list.length, isList = desk.length > 0
    return tell($, n === 1 ? `"${u.list[0]!.title}" is ${isList ? 'back' : 'on the panel again'}.` : `${n} sessions are ${isList ? 'back, here and in the list of the desktop app' : 'on the panel again'}.`)
  }
  isUndoing = true
  if (undo) await tell($, `Bringing back ${undo.list.length === 1 ? `"${undo.list[0]!.title}"` : `${undo.list.length} sessions`}.`)
  const u = undo ?? ((await take($, 'undo').catch(() => undefined)) as Undo | undefined)
  if (!u) return void (isUndoing = false)
  let back = 0
  const bad: Undo['list'] = []
  let why = ''
  try {
    const queue = [...u.list]
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let x = queue.shift(); x; x = queue.shift()) {
        const r = await appCall($, { tool: APP + 'unarchive_session', session_id: x.lid }).catch((err: unknown) => ({ deny: String(err) }))
        const no = r?.deny ?? (r?.isError || r?.result?.isError ? textOf(r) || 'the app said no' : undefined)
        if (no !== undefined) { why = String(no).slice(0, 120); bad.push(x); continue }
        verdicts.delete(x.lid)
        back++
        for (const [k, v] of x.recs ?? []) if ((await take($, k)) === undefined) await put($, k, v)
      }
    }))
    undo = bad.length ? { at: u.at, list: bad } : undefined
    void (bad.length ? put($, 'undo', undo) : drop($, 'undo')).catch((err: unknown) => log($, 'undo: ' + String(err)))
    await tell($, `Brought back ${back} ${back === 1 ? 'session' : 'sessions'}.${bad.length ? ` ${bad.length} did not come back: ${why}` : ''}`, bad.length > 0)
    void readApp($)
  } finally {
    isUndoing = false
  }
}

// ---------- model and effort ----------

/** Asks the app to set one session's own model or effort. Returns why not, or undefined once it has. */
async function setByApp($: any, lid: string, what: 'model' | 'effort', value: string): Promise<string | undefined> {
  let no: string | undefined
  // The app names the level one way or another; only a complaint about the name itself is tried again.
  for (const key of what === 'model' ? ['model'] : ['effort', 'effort_level', 'level']) {
    const r = await appCall($, { tool: `${APP}set_session_${what}`, session_id: lid, [key]: value }).catch((err: unknown) => ({ deny: String(err) }))
    no = r?.deny ?? (r?.isError || r?.result?.isError ? textOf(r) || 'the app said no' : undefined)
    if (no === undefined) return undefined
    if (!/required|expected|unrecognized|unknown (key|param|field)|invalid (input|arg|param)/i.test(String(no))) break
  }
  return String(no).slice(0, 140)
}
/** Takes on a change you asked of this session. The next request to the model already uses it. */
async function takeOn($: any) {
  const w = me?.want
  if (!me || !w) return
  w.isTold = true
  // A terminal has no app to ask: the name goes in with the request itself, so it has to be the full one.
  if (isTerm && w.model) w.model = fullId(w.model)
  if (w.model) {
    const no = isTerm ? undefined : await setByApp($, 'self', 'model', w.model)
    w.isOk = no === undefined || used.some(m => isSame(m, w.model))
    // One the app refuses and nothing here has run on could break the reply, so it is not tried.
    if (!w.isOk) {
      w.no = `${modelLabel(w.model)} was not set: ${no}`
      refused = [...refused, w.model]
      delete w.model
    }
  }
  if (w.effort) {
    if (levelsOf(w.model ?? me.model, said).includes(w.effort)) { if (!isTerm) await setByApp($, 'self', 'effort', w.effort) }
    else {
      w.no = `${modelLabel(w.model ?? me.model) || 'This model'} has no such effort level`
      delete w.effort
    }
  }
  // Newer models take the level with the message that begins a reply, so the one under way is followed by a new one.
  if (w.effort && turnId !== undefined && isPerMessage(w.model ?? me.model) && w.effort !== me.effort && commandTurn === undefined) swap = { at: await $.clock.now() }
  await save($)
  // With no reply under way nothing runs on the old one, so the new one is what it is on from now.
  if (turnId === undefined && (w.model || w.effort)) {
    me.model = w.model ?? me.model
    me.effort = w.effort ?? me.effort
    await save($)
  }
}
/** Goes on in a new reply, on the new level. What you wrote meanwhile begins one by itself. */
async function swapOn($: any) {
  if (!swap?.isOver) return
  if (turnId !== undefined || isHeld || !me) { swap = undefined; return }
  const r = await $.prompt.submit({ text: NUDGE, asUser: true, wait: false }).catch((err: unknown) => ({ drop: String(err) }))
  if (r?.drop === undefined || !swap) return
  // Turned away: it goes on the ordinary way, as after any reply that ends with steps open.
  swap = undefined
  me.state = 'rest'
  await turnEnds($, seatOf($), { reason: 'answer' }, countReply)
  await save($)
}
/** The step as it should go out, with your change in it. */
function wanted(e: any): any {
  const w = me?.want
  const was = base
  base = { model: e.model, effort: typeof e.effort === 'string' ? e.effort : undefined }
  if (!w) return e
  // Changed since in the app itself, or by the app: that is the newer word.
  if (w.model && w.was?.model && !isSame(base.model, w.was.model) && !isSame(base.model, w.model)) delete w.model
  if (w.effort && w.was?.effort && base.effort !== w.was.effort && base.effort !== w.effort && isSame(base.model, was.model ?? base.model)) delete w.effort
  const x = { ...e }
  if (w.model && w.isOk && !isSame(base.model, w.model)) x.model = w.model
  if (w.effort && base.effort !== w.effort && levelsOf(x.model, said).includes(w.effort)) x.effort = w.effort
  return x.model === e.model && x.effort === e.effort ? e : x
}
/** What the step really ran on. */
function ranOn($: any, x: any, answered: string | undefined) {
  if (!me) return
  const model = answered && !isSame(answered, x.model) ? answered : x.model
  const isNew = !isSame(me.model, model)
  if (!isPerMessage(model) || x.index === 0 || hasInput || isNew || me.effort === undefined) me.effort = typeof x.effort === 'string' ? x.effort : undefined
  hasInput = false
  me.model = parseable(model) ? model : me.model ?? model
  if (parseable(model) && !used.includes(model)) {
    used = [...used, model].slice(-12)
    void put($, 'used', used)
  }
  const w = me.want
  if (w && !w.no && (!w.model || isSame(base.model, w.model)) && (!w.effort || (base.effort === w.effort && me.effort === w.effort)) && w.isTold) me.want = undefined
}
const parseable = (id: unknown): id is string => typeof id === 'string' && /^claude-/.test(id)

// ---------- extra demands ----------

const sameDemand = (l: Demand[], d: Demand) => [...l.filter(x => x.id !== d.id), d].sort(byAge)
/** Shown at once, before the store is read again. */
function remember(d: Demand) {
  for (const [sid, l] of demands) if (sid !== d.sid && l.some(x => x.id === d.id)) demands.set(sid, l.filter(x => x.id !== d.id))
  demands.set(d.sid, sameDemand(demands.get(d.sid) ?? [], d))
}
async function loadDemands($: any): Promise<Demand[]> {
  const keys = ((await keysIn($)) as string[]).filter(isKey)
  const found = ((await Promise.all(keys.map(k => take($, k)))) as (Demand | undefined)[]).filter((d): d is Demand => d?.v === 2).sort(byAge)
  // Versions before 0.12.32 took notices of the app for demands: those go, wherever they stand.
  for (const d of found) if (isNotice(d.text)) void drop($, keyOf(d.id)).catch(() => undefined)
  const all = found.filter(d => !isNotice(d.text))
  const next = new Map<string, Demand[]>()
  for (const d of all) next.set(d.sid, [...(next.get(d.sid) ?? []), d])
  demands = overlaid(next, pressedDemands)
  return all
}
/** Demands as your last press left them, while the store does not have that yet. Undefined: taken off. */
const pressedDemands = new Map<string, Demand | undefined>()
/** Changes one demand's record. Whoever comes second reads it anew, so no change is lost and none is made twice. */
async function editDemand($: any, id: string, fn: (d: Demand) => Demand | undefined): Promise<Demand | undefined> {
  for (let i = 0; i < 60; i++) {
    const held = await take($, keyOf(id), { isVersioned: true })
    const old = held?.value as Demand | undefined
    const next = old && fn(old)
    if (!next) return undefined
    if ((await put($, keyOf(id), next, { ifVersion: held.version }))?.isSet === false) continue
    remember(next)
    return next
  }
  return undefined
}
/** Only while it still stands as it was read: another panel may have moved it on. */
const asRead = (d: Demand, more: (x: Demand) => Demand) => (x: Demand) => (x.state === d.state && x.since === d.since && x.sid === d.sid ? more(x) : undefined)
const arrived = (now: number, state: 'taken' | 'done' = 'taken') => (x: Demand): Demand | undefined => (x.state === 'listed' || x.state === 'done' || x.state === state ? undefined : { ...x, state, since: now, why: undefined, isUnsure: undefined, by: undefined, next: undefined })

/** Looks for a demand in a session's own file, where a summary leaves everything in place. */
async function inFile($: any, path: string, d: Demand): Promise<'in' | 'out' | 'unknown'> {
  try {
    if (!(await $.fs.exists(path))) return 'unknown'
    const size = (await $.fs.stat(path)).size ?? 0
    const key = d.id + path
    const from = searched.get(key) ?? 0
    if (from >= size) return 'out'
    if (size - from > 200_000_000) return 'unknown'
    const mark = JSON.stringify(markOf(d)).slice(1, -1)
    let isIn = false
    const end = await readLines($, path, from, line => {
      // A line about the queue only says that it was on its way.
      if (!isIn && line.includes(mark) && !/"type":\s*"queue-operation"/.test(line)) isIn = true
    })
    if (isIn) return 'in'
    searched.set(key, end)
    return 'out'
  } catch (err) {
    log($, 'could not look for a demand: ' + String(err))
    return 'unknown'
  }
}
/** Whether a demand has reached this session, read back from the conversation itself. */
async function evidence($: any, d: Demand, isDeep: boolean): Promise<'in' | 'out' | 'unknown'> {
  const all = (await $.session.messages().catch(() => undefined)) as { role: string; text: string }[] | undefined
  const mark = markOf(d)
  if (all?.some(m => m.role === 'user' && String(m.text).includes(mark))) return 'in'
  if (!isDeep) return 'unknown'
  const path = String((await $.session.info().catch(() => undefined))?.transcriptPath ?? '')
  const word = path ? await inFile($, slash(path), d) : 'unknown'
  if (word !== 'unknown') return word
  // Without the file, a conversation that was never summed up tells as much.
  return all && !isSummed && !/continued from a previous conversation/i.test(String(all[0]?.text ?? '')) ? 'out' : 'unknown'
}

/** The countdown takes in every change of your demands at once. */
async function reclock($: any, now: number) {
  if (!me) return
  const mine = demands.get(me.id) ?? []
  if (mine.some(isOpenDemand)) ensureClock(now)
  const next = withDemands(me.due, mine, reading(me, now))
  if (next === me.due) return
  me.due = next
  await save($)
}
/** Hands what waits to this session at the first point that costs its work nothing. */
async function feed($: any) {
  if (!me) return
  await loadDemands($)
  const now = await $.clock.now()
  await reclock($, now)
  const mine = (demands.get(me.id) ?? []).filter(d => isOpenDemand(d) && !pressedDemands.has(d.id))
  if (mine.length === 0) return
  const out = mine.filter(d => d.state === 'sending' || (d.state === 'sent' && !d.isUnsure))
  if (out.length > 0 && now - fedAt >= 1500) {
    fedAt = now
    await settle($, out)
  }
  const waiting = inLine(mine.filter(d => d.state === 'waiting'))
  if (waiting.length === 0) return
  if (me.handoff?.state === 'done' && !isHeld) {
    for (const d of waiting) await editDemand($, d.id, asRead(d, x => ({ ...x, state: 'failed', since: now, why: 'the session had handed off' })))
    return
  }
  // Never while paused, in the middle of a command, or as the answer to a question.
  const isShut = () => !me || isHeld || me.isCut || me.handoff || commandTurn !== undefined || errand || isExpected || waits.size > 0 || (turnId === undefined && me.state === 'ask')
  for (const d of waiting) {
    if (isShut()) return
    if (!isReady(d, now)) {
      if ((d.next ?? 0) > now) continue
      return
    }
    // The first one starts the reply, and the rest go into it.
    if (turnId === undefined && (flying.size > 0 || now - startedAt < 4000)) return
    if (turnId === undefined) startedAt = now
    await deliver($, d, now)
  }
}
async function deliver($: any, d: Demand, now: number) {
  const mine = await editDemand($, d.id, x => (x.state === 'waiting' && x.sid === me?.id ? { ...x, state: 'sending', since: now, by: RUN } : undefined))
  if (!mine) return
  flying.add(d.id)
  void $.prompt.submit({ text: demandText(mine), asUser: true, ...(turnId !== undefined ? { wait: false } : { consent: 'Added a demand in the Lanterns panel' }) }).then(
    (r: any) => landed($, mine, r?.drop === undefined ? undefined : String(r.drop)),
    (err: unknown) => landed($, mine, String(err)),
  ).catch((err: unknown) => log($, 'demand: ' + String(err)))
}
/** The app has taken a demand or turned it away. Neither is believed before the conversation has been read. */
async function landed($: any, d: Demand, no: string | undefined) {
  flying.delete(d.id)
  const now = await $.clock.now()
  if (no === undefined) {
    await editDemand($, d.id, asRead(d, x => ({ ...x, state: 'sent', since: now })))
    fedAt = 0
    return
  }
  if ((await evidence($, d, true)) === 'in') return void (await arrive($, d, now))
  // After your Stop the app takes nothing from a mod until you write there again. That is no failure: it waits, and goes in then.
  const isStop = /stopped and nobody has sent input|removed from the queue before it ran/.test(no)
  await editDemand($, d.id, asRead(d, x => (isStop ? { ...x, state: 'waiting', since: now, by: undefined, next: now + 10_000, why: 'you stopped that session, so it goes in with your next message there' } : again(x, now, no))))
}
async function arrive($: any, d: Demand, now: number) {
  if (!takenIn.has(d.id)) takenIn.set(d.id, turnId)
  // Seen only once its reply was over already.
  await editDemand($, d.id, arrived(now, turnId === undefined && !isHeld && !me?.isCut && me?.state !== 'work' ? 'done' : 'taken'))
}
/** Sent before the update took over, in this same process. */
const isInherited = (d: Demand) => heirs.has(d.id)
/** What became of the demands on their way. One that shows nowhere is sent again, but only where that is certain. */
async function settle($: any, out: Demand[]) {
  for (const d of out) {
    const now = await $.clock.now()
    // One that an earlier copy was sending is still in the app's queue: the process never closed.
    const isOurs = d.by === RUN || isInherited(d)
    const isIdle = turnId === undefined && now - Math.max(d.since, loadedAt) > 10_000
    const isDeep = !flying.has(d.id) && (!isOurs || isIdle || (now - d.since > 8000 && now - (lookedFor.get(d.id) ?? 0) > 10_000))
    if (isDeep) lookedFor.set(d.id, now)
    const word = await evidence($, d, isDeep)
    if (word === 'in') await arrive($, d, now)
    else if (flying.has(d.id)) continue
    else if (!isOurs || isIdle) {
      // A process that has closed has nothing on its way any more, and neither has one at rest.
      if (word === 'out') await editDemand($, d.id, asRead(d, x => again(x, now, 'it did not arrive', 6)))
      else await editDemand($, d.id, asRead(d, x => ({ ...x, state: 'sent', since: now, isUnsure: true })))
    } else if (d.state === 'sending') await editDemand($, d.id, asRead(d, x => ({ ...x, state: 'sent', since: now })))
  }
}
/** Once its steps stand in the session's list, or its reply is over, a demand is done with here. */
async function listed($: any, ids: string[] | undefined, sid: string, now: number) {
  for (const d of demands.get(sid) ?? []) if (d.state === 'taken' && ids?.includes(d.id)) await editDemand($, d.id, x => (x.state === 'taken' ? { ...x, state: 'listed', since: now } : undefined))
}

/** Plans a demand's steps beside the session, which never notices. Without a plan the session cuts it itself. */
let plannerOffUntil = 0
async function planDemand($: any, d: Demand, b: Beat) {
  let names: string[] | undefined
  let cost: Demand['cost']
  try {
    // A small model that is over its limit is left alone for half an hour: asking again would only be refused again.
    const r = (await $.clock.now()) < plannerOffUntil ? { isAnswered: false, reason: 'left alone after a refusal' } : await $.model.complete(planRequest(d.text, b.steps))
    if (!r?.isAnswered && r?.reason === 'api-error') plannerOffUntil = (await $.clock.now()) + 30 * 60_000
    cost = r?.usage && { in: Number(r.usage.input_tokens ?? 0) + Number(r.usage.cache_read_input_tokens ?? 0) + Number(r.usage.cache_creation_input_tokens ?? 0), out: Number(r.usage.output_tokens ?? 0) }
    names = r?.isAnswered ? planIn(String(r.text)) : undefined
    if (!names) log($, 'no plan: ' + String(r?.reason ?? 'not a list'))
  } catch (err) {
    log($, 'no plan: ' + String(err))
  }
  const now = await $.clock.now()
  const steps = names && timePlan(names, b.steps, working(b, now), learned, d.text)
  // The small model's finer plan replaces the rule's only while the demand has not gone out: what the session was sent stands.
  await editDemand($, d.id, x => (x.plan === 'planning' ? { ...x, plan: steps || x.steps?.length ? 'done' : 'none', cost, ...(steps && x.state === 'waiting' ? { steps, plannedAt: now } : {}) } : undefined))
  if (steps) await change($, l => ({ ...l, asks: [...(l.asks ?? []), Math.log(steps.reduce((s, x) => s + x.ms, 0))].slice(-12) }))
  if (!cost || cost.in + cost.out === 0) return
  for (let i = 0; i < 6; i++) {
    const held = await take($, 'plans', { isVersioned: true })
    const old = (held?.value as typeof plans) ?? { n: 0, in: 0, out: 0 }
    const next = { n: old.n + 1, in: old.in + cost.in, out: old.out + cost.out }
    if ((await put($, 'plans', next, { ifVersion: held?.version ?? 0 }))?.isSet === false) continue
    plans = next
    return
  }
}

/** Demands of version 0.4.0 stood in one list per session. Each gets its own record, and only then the list goes. */
async function bringOver($: any, sid: string, to: string, lid: string | undefined, title: string) {
  const old = (await take($, 'd:' + sid)) as { id: string; text: string; at: number; state: string; why?: string }[] | undefined
  if (!Array.isArray(old)) return
  for (const x of old) {
    if (x.state === 'taken') continue
    const d: Demand = { v: 2, id: 'old' + x.id, sid: to, lid, title, text: x.text, at: x.at, state: x.state === 'failed' ? 'failed' : x.state === 'sending' ? 'sending' : 'waiting', since: x.at, isOld: true, ms: firstFigure(x.text, learned), plan: 'none', why: x.why }
    await put($, keyOf(d.id), d, { ifVersion: 0 })
  }
  await drop($, 'd:' + sid)
}

// ---------- pause and resume, seen from the panel ----------

/** Sessions being resumed, by app id: until then no read of the app may drop their records or their cards. */
const reviving = new Map<string, number>()
/** Why a Resume did not happen, by card: the card says it for a minute. */
let unresumed = new Map<string, { why: string; at: number }>()
/**
 * Brings back one session that was archived in the app, asking the app about that one alone, never for its list.
 * Says whether it was archived, and why not where it cannot be brought back.
 */
async function unarchive($: any, b: Beat): Promise<{ was: boolean; no?: string }> {
  if (!b.lid) return { was: false }
  const text = await askApp($, 'get_session', { session_id: b.lid })
  const s = jsonIn(text, '{')
  if (!s?.sessionId) return /session not found|no such session|unknown session/i.test(text) ? { was: true, no: 'the app no longer has this session' } : { was: false }
  if (s.isArchived !== true) return { was: false }
  // The app may ask you first, and the call stands until you answer: the card says what it waits for.
  const slow = $.clock.after(1500, () => {
    void $.clock.now().then((now: number) => { unresumed.set(b.id, { why: 'Waiting for the app to unarchive it. If it shows a question, answer it.', at: now }); $.ui.invalidate('ui.render') })
  })
  const r = await appCall($, { tool: APP + 'unarchive_session', session_id: b.lid, ...(s.label ? { session: s.label } : {}) }).catch((err: unknown) => ({ deny: String(err) }))
  slow.cancel()
  unresumed.delete(b.id)
  const no = r?.deny ?? (r?.isError || r?.result?.isError ? textOf(r) || 'the app said no' : undefined)
  return no === undefined ? { was: true } : { was: true, no: `it is archived and the app did not unarchive it: ${String(no).replace(/\s+/g, ' ').slice(0, 140)}` }
}
async function notResumed($: any, b: Beat, why: string) {
  unresumed.set(b.id, { why: `Not resumed: ${why}.`, at: await $.clock.now() })
  await tell($, `"${b.title}" was not resumed: ${why}.`, true)
  $.ui.invalidate('ui.render')
}
/**
 * A Resume on a session with this mod: an archived one has no process left to hear it, so it is not waited for.
 * The order is taken on by `wake` alone, here or from its timer, so it is acted on once.
 */
async function resumeArchived($: any, b: Beat, at: number) {
  if (!b.lid) return
  const text = await askApp($, 'get_session', { session_id: b.lid })
  if (jsonIn(text, '{')?.isArchived === true || /session not found|no such session|unknown session/i.test(text)) await wake($, b, at)
}

async function press($: any, list: Beat[], want: 'pause' | 'run') {
  if (demoSince > 0) {
    for (const b of list) want === 'pause' ? demoHeld.add(b.id) : demoHeld.delete(b.id)
    return
  }
  const at = await $.clock.now()
  quickUntil = at + 20_000
  for (const b of list) {
    orders.set(b.id, { want, at })
    unresumed.delete(b.id)
    if (!b.lid || b.id === me?.id) continue
    if (want === 'pause') { reviving.delete(b.lid); continue }
    reviving.set(b.lid, at + 60_000)
    verdicts.set(b.lid, { word: 'open', at })
  }
  $.ui.invalidate('ui.render')
  // Sessions without this mod cannot hear a button. The app stops them and sets them going.
  const far = list.filter(b => b.ver === undefined)
  const near = list.filter(b => b.ver !== undefined)
  // Each on its own: one that is refused does not hold the others up, and its card says so.
  await Promise.all(near.map(async b => {
    try {
      await put($, 'p:' + b.id, { want, at })
    } catch (err) {
      if (orders.get(b.id)?.at === at) orders.delete(b.id)
      return tell($, `"${b.title}" was not ${want === 'pause' ? 'paused' : 'resumed'}: ${String(err).slice(0, 100)}. Press it again.`, true)
    }
    if (b.id === me?.id) await obey($)
    else await poke($, b.id)
  }))
  for (const b of near) {
    if (b.id === me?.id) continue
    if (want === 'run') {
      $.clock.after(at - b.at > staleOf(b) ? 100 : 5000,() => void wake($, b, at).catch((err: unknown) => log($, String(err))))
      void resumeArchived($, b, at).catch((err: unknown) => log($, 'resume archived: ' + String(err)))
    } else $.clock.after(6000, () => void insist($, b, at).catch((err: unknown) => log($, String(err))))
  }
  await Promise.all(far.map(b => (want === 'pause' ? holdFar($, b, at) : runFar($, b))))
  void readApp($)
  $.ui.invalidate('ui.render')
}

// ---------- the other moves (moves.ts) ----------

const moves = newMoves()
/** Ends the present reply of this session as your Stop does, but leaves it open for what the panel sends. */
async function stopReply($: any) {
  if (turnId === undefined || isHeld) return
  await stopPressed($, seatOf($))
  await $.turn.abort({ turnId }).catch((err: unknown) => log($, 'stop: ' + String(err)))
}
const movesDesk = ($: any, isLent = false): MovesDesk => ({
  self: () => me?.id, isDemo: () => demoSince > 0, isLent: () => isLent, cards: () => beats,
  isTerm: () => isTerm,
  wish: (b, w) => wishOf($, b, w),
  start: async task => newPane($, await rootOfConfig($), me?.cwd ?? '.', task, (await $.clock.now()).toString(36), platform),
  keep: () => void keep($), redraw: () => $.ui.invalidate('ui.render'),
  app: async (tool, args) => {
    const r = await appCall($, { tool, ...args }).catch((err: unknown) => ({ deny: String(err) }))
    const no = r?.deny ?? (r?.isError || r?.result?.isError ? textOf(r) || 'the app said no' : undefined)
    return no === undefined ? { r: jsonIn(r, '{') } : { no: String(no) }
  },
  demand: (b, text, order) => pressDemand($, b, text, order),
  // Only while it has not gone out: one the session has read is not made unread by taking its row away.
  unsay: async (sid, id) => {
    for (let i = 0; i < 20; i++) {
      const c = await take($, keyOf(id), { isVersioned: true })
      if ((c?.value as Demand | undefined)?.state !== 'waiting') return false
      if ((await drop($, keyOf(id), { ifVersion: c.version }))?.isDeleted === false) continue
      demands.set(sid, (demands.get(sid) ?? []).filter(x => x.id !== id))
      return true
    }
    return false
  },
  stop: async b => {
    if (b.id === me?.id) { if (turnId === undefined) return 'no reply is under way'; await stopReply($); return undefined }
    if (b.ver !== undefined && (await $.clock.now()) - b.at <= STALE) {
      const at = await $.clock.now(), key = 'p:' + b.id
      const c = await take($, key, { isVersioned: true })
      if (c?.value?.want === 'pause') return 'it is paused already'
      if ((await put($, key, { want: 'stop', at }, { ifVersion: c?.version ?? 0 }))?.isSet === false) return 'another press came first'
      quickUntil = at + 20_000
      // It takes the word off once it has it. A copy too old to know it, or one that does not answer, is stopped by the app.
      for (let i = 0; i < 20; i++) { await $.clock.sleep(300); if ((await take($, key))?.want !== 'stop') return undefined }
      await drop($, key)
    }
    return b.lid ? stopFar($, b.lid, b.title) : (b.term ? 'it does not answer, so its terminal may be closed' : 'the app has no link to it yet')
  },
  change: (list, what, value) => pressChange($, list, what, value, false),
  file: async b => {
    if (b.id === me?.id || !isApp(b)) { const p = `${await rootOfConfig($)}/projects/${String(b.cwd ?? me?.cwd ?? '').replace(/[^A-Za-z0-9]/g, '-')}/${b.id}.jsonl`; if (await $.fs.exists(p)) return p }
    return b.lid ? (await fileOf($, b.lid, b.cwd ?? ''))?.path : undefined
  },
})

// ---------- trying it out ----------

// A file in lanterns/try names one press on a session whose title starts with "Lanterns test". Only such a
// session can be reached this way, so a trial never touches one of yours. One open session takes each file,
// does what the button does, and writes beside it what happened.
const TRIAL = /^Lanterns test/
let triedAt = 0
async function tryOut($: any, now: number) {
  if (now - triedAt < 2000 || !me?.lid || isRetired) return
  triedAt = now
  const dir = (await rootOfConfig($)) + '/lanterns/try'
  if (!(await $.fs.exists(dir).catch(() => false))) return
  for (const f of ((await $.fs.list(dir).catch(() => [])) as { name: string; kind: string }[])) {
    if (f.kind !== 'file' || !/^[\w-]+\.json$/.test(f.name)) continue
    if ((await put($, 'try:' + f.name, now, { ifVersion: 0 }))?.isSet === false) continue
    const j = JSON.parse(String(await $.fs.read(`${dir}/${f.name}`))) as { do?: string; title?: string; value?: string; text?: string }
    await $.fs.remove(`${dir}/${f.name}`).catch(() => undefined)
    await readApp($).catch(() => undefined)
    await readBeats($)
    // A finished one has left the panel, and is found in the records, or in the app's own list.
    const cards = cardsNow(now)
    const known = [...cards, ...allBeats.filter(b => !cards.some(c => c.id === b.id))].map(b => (b.lid || b.term ? b : { ...b, lid: rows?.find(r => r.title === b.title)?.lid }))
    const fromApp = (rows ?? []).filter(r => !known.some(b => b.lid === r.lid)).map((r): Beat => ({ v: 1, id: appId(r.lid), lid: r.lid, title: r.title, folder: '', state: 'rest', at: now, moved: now, startedAt: now, ms: 0, turn: 0, steps: [], first: 0, helpers: 0 }))
    const list = [...known, ...fromApp].filter(b => TRIAL.test(b.title) && (!j.title || b.title === j.title))
    let said = list.length > 0 || j.do === 'probe' ? 'pressed' : 'no such trial session on the panel'
    try {
      if (list.length === 0 && j.do !== 'probe') said = said + ''
      else if (j.do === 'pause') await press($, list, 'pause')
      else if (j.do === 'resume') await press($, list, 'run')
      else if (j.do === 'archive') for (const b of list) await pressArchive($, b)
      else if (j.do === 'handoff') for (const b of list) await pressHandoff($, b)
      else if (j.do === 'model' || j.do === 'effort') await pressChange($, list, j.do, String(j.value ?? ''), false)
      // on, off, more, less: a queue that takes in nothing but test sessions. first, up, down: the named one.
      else if (j.do === 'queue') {
        const how = String(j.value ?? '') as LinePress['do']
        if (!['on', 'off', 'more', 'less', 'up', 'down', 'first'].includes(how)) said = 'not a press on the queue'
        else if (queue.line?.isOn && !queue.line.isTrial) said = 'the queue is on for your own sessions, so it was left alone'
        else await pressQueue($, { do: how, id: list[0]!.id }, true)
      }
      else if (j.do === 'agents') for (const b of list) await pressAgents($, b, list, { by: Number(j.value) || 0 })
      else if (j.do === 'stopagents') for (const b of list) await pressAgents($, b, list, { isStop: true })
      else if (j.do === 'demand') for (const b of list) await pressDemand($, b, String(j.text ?? ''))
      // The step under way, the words in `text`, or true and false in `value` for a pin.
      else if (/^(skip|redo|stop|copy|rename|section|pin)$/.test(String(j.do))) for (const b of list) {
        const step = aimed(b, undefined)
        if ((j.do === 'skip' || j.do === 'redo') && !step) said = 'no step to act on'
        else await move($, moves, movesDesk($), { do: j.do, b, step, text: String(j.text ?? ''), isOn: String(j.value) !== 'false' } as Move)
        said = moves.said.get(b.id)?.text ?? said
      }
      // The all button, on test sessions only: your own sessions are never looked at.
      else if (j.do === 'sweep') { await sweep($, true); said = `pressed: ${JSON.stringify(sweptIn)}` }
      else if (j.do === 'undo') await pressUndo($)
      // What the app answers this mod, as it arrives: for finding out why a list could not be read.
      else if (j.do === 'probe') { const t0 = await $.clock.now(); const text = await askApp($, 'list_sessions', { include_archived: false, limit: Number(j.value ?? 500) }); said = `probe: ${(await $.clock.now()) - t0} ms, ${text.length} chars, rows ${rowsOf(text)?.length ?? 'none'}; start: ${text.slice(0, 300)} ... end: ${text.slice(-500)}` }
      else said = 'not a press that can be tried'
    } catch (err) {
      said = 'failed: ' + String(err).slice(0, 200)
    }
    await $.fs.write(`${dir}/${f.name.replace(/\.json$/, '.out')}`, JSON.stringify({ at: now, ms: (await $.clock.now()) - now, by: me.title, do: j.do, on: list.map(b => ({ title: b.title, state: b.state, ver: b.app })), said, note: note?.text })).catch(() => undefined)
  }
  for (const k of ((await keysIn($)) as string[]).filter(k => k.startsWith('try:'))) if (now - Number((await take($, k)) ?? 0) > HOUR) await drop($, k)
}

const tell = async ($: any, text: string, isBad = false) => { note = { text, isBad, at: await $.clock.now() }; $.ui.invalidate('ui.render') }

/** Stops a session through the app. Returns why not, or undefined once the app has done it. */
async function stopFar($: any, lid: string, title: string): Promise<string | undefined> {
  const label = rows?.find(r => r.lid === lid)?.label ?? title
  const r = await appCall($, { tool: APP + 'stop_session', session_id: lid, session: label }).catch((err: unknown) => ({ deny: String(err) }))
  const no = r?.deny ?? (r?.isError || r?.result?.isError ? textOf(r) || 'the app said no' : undefined)
  return no === undefined || isOver(String(no)) ? undefined : String(no).slice(0, 140)
}
async function holdFar($: any, b: Beat, at: number, by?: 'line') {
  const no = b.lid ? await stopFar($, b.lid, b.title) : (b.term ? 'it does not answer, so its terminal may be closed' : 'the app has no link to it yet')
  orders.delete(b.id)
  if (no !== undefined) return tell($, `"${b.title}" was not paused: ${no}. Open it and press Stop.`, true)
  const held: AppHold = { at, ...(by ? { by } : {}), title: b.title, tries: 0 }
  holds.set(b.lid!, held)
  await put($, 'l:' + b.lid, held)
}

/** A change of model or effort for one session or many. Each session takes it on itself; the app does it for those without this mod. */
async function pressChange($: any, list: Beat[], what: 'model' | 'effort', value: string, isAll: boolean): Promise<Map<string, string>> {
  if (value === '') return new Map()
  const at = await $.clock.now()
  const no = new Map<string, string>()
  if (demoSince > 0) for (const b of list) demoWants.set(b.id, { ...demoWants.get(b.id), [what]: value })
  else for (const b of list) picked.set(b.id, { ...picked.get(b.id), [what]: value, at })
  forAll = isAll ? { what, value, at, ids: list.map(b => b.id), no } : undefined
  quickUntil = at + 20_000
  $.ui.invalidate('ui.render')
  if (demoSince === 0) await Promise.all(list.map(async b => {
    const model = b.want?.model ?? b.model
    if (what === 'effort' && !levelsOf(model, said).includes(value)) return void no.set(b.id, levelsOf(model, said).length === 0 ? `${modelLabel(model) || 'its model'} has no effort setting` : `${modelLabel(model)} has no such level`)
    if (b.ver !== undefined && at - b.at <= STALE) {
      const old = (await take($, 'w:' + b.id)) as Want | undefined
      await put($, 'w:' + b.id, { ...(old ? { model: old.model, effort: old.effort } : {}), [what]: value, at } satisfies Want)
      await poke($, b.id)
      // One at rest may not get through to the app itself, so it is set from here as well, at once.
      if (b.state !== 'work' && b.lid && b.id !== me?.id) await setByApp($, b.lid, what, value)
      return
    }
    if (!b.lid) return void no.set(b.id, (b.term ? 'it does not answer, so its terminal may be closed' : 'the app has no link to it yet'))
    const held = holds.get(b.lid)
    if (held) {
      const next = { ...held, want: { ...held.want, [what]: value, at } }
      holds.set(b.lid, next)
      return put($, 'l:' + b.lid, next)
    }
    const why = await setByApp($, b.lid, what, value)
    if (why !== undefined) return void no.set(b.id, why)
    about.delete(b.lid)
  }))
  for (const id of no.keys()) picked.delete(id)
  if (!isAll && no.size > 0) await tell($, `"${list[0]!.title}" was not changed: ${[...no.values()][0]}.`, true)
  if (isAll && no.size > 0) quickUntil = at + 20_000
  void readApp($)
  return no
}

/** Your words are on the disk before anything else happens. */
/** Pictures beside the field of each session, until they go out with what you send. */
const pics = new Map<string, { has: Pic[]; said?: string; at: number; isFirst?: boolean }>()
let fieldOf = '', isFirstField = false
const saidOf = ($: any, id: string, said: string | undefined, has = pics.get(id)?.has ?? [], isFirst = pics.get(id)?.isFirst) => {
  const at = ++picTurn
  pics.set(id, { has, said, at, ...(isFirst && (has.length > 0 || said) ? { isFirst } : {}) })
  $.ui.invalidate('ui.render')
  if (said && !/…$/.test(said)) $.clock.after(6000, () => { const x = pics.get(id); if (x?.at === at) saidOf($, id, undefined) })
}
let picTurn = 0
async function pressPicture($: any, b: Beat, off?: number, isFirst = false) {
  const has = pics.get(b.id)?.has ?? []
  if (off !== undefined) return saidOf($, b.id, undefined, has.filter((_, i) => i !== off))
  if (platform !== 'windows') return saidOf($, b.id, 'Name the picture file in the text')
  saidOf($, b.id, 'Taking the picture…', has, has.length > 0 ? pics.get(b.id)?.isFirst : isFirst)
  const r = await takePictures($, await rootOfConfig($), (await $.clock.now()).toString(36) + Math.random().toString(36).slice(2, 5)).catch((err: unknown) => ({ pics: [] as Pic[], why: String(err).slice(0, 120) }))
  const now = pics.get(b.id)?.has ?? [], fresh = r.pics.filter(p => p.sum === undefined || !now.some(x => x.sum === p.sum))
  saidOf($, b.id, fresh.length ? undefined : r.pics.length ? 'That picture is here already' : r.why ? `No picture taken: ${r.why}` : 'No picture in your clipboard history: copy one first', [...now, ...fresh])
}
/** What you typed, with the pictures beside the field and those whose files you dropped on it. */
async function pressWithPictures($: any, b: Beat, typed: string, isFirst = false) {
  const text = typedIn(typed)
  if (text === '' && typed.trim() !== '') return tell($, 'That was the line of the box itself, so nothing was sent. Type what you want and press Enter.')
  const has = pics.get(b.id)?.has ?? [], named = platform === 'windows' ? picturesIn(text, has.length) : { text, paths: [] }
  if (has.length === 0 && named.paths.length === 0) return pressDemand($, b, text, undefined, false, [], isFirst)
  saidOf($, b.id, undefined, [])
  let more: Pic[] = [], words = text
  if (named.paths.length > 0) {
    const r = await takePictures($, await rootOfConfig($), (await $.clock.now()).toString(36) + Math.random().toString(36).slice(2, 5), named.paths).catch(() => ({ pics: [] as Pic[], why: '' }))
    // One that could not be read leaves the words as you wrote them, with its path in them.
    if (r.pics.length === named.paths.length) { more = r.pics; words = named.text }
  }
  return pressDemand($, b, words.trim() === '' ? (has.length + more.length > 1 ? 'Look at the attached pictures' : 'Look at the attached picture') : words, undefined, false, [...has, ...more], isFirst)
}
async function pressDemand($: any, b: Beat, text: string, order?: { ms: number; skip?: string; unskip?: string }, isResave = false, withPics: Pic[] = [], isFirst = false): Promise<string | undefined> {
  const words = text.replace(/\r\n?/g, '\n')
  if (words.trim() === '') return undefined
  const at = Math.max(drawnAt, lastAt + 1)
  lastAt = at
  const id = at.toString(36) + Math.random().toString(36).slice(2, 8)
  // Its steps stand on the card with the press itself, cut by rule: no model is waited for, and it goes out at once.
  const ruled = isFine && !order ? ruleSteps(words) : []
  const steps0 = ruled.length > 0 ? timePlan(ruled, b.steps, working(b, at), learned, words) : undefined
  const d: Demand = { v: 2, id, sid: b.id, lid: b.lid, title: b.title, text: words, ...(withPics.length ? { pics: withPics } : {}), ...(isFirst ? { isFirst } : {}), at, state: 'waiting', since: at, ms: order?.ms ?? firstFigure(words, learned, b.steps, working(b, at)), plan: steps0 ? 'done' : isFine && !order ? 'planning' : 'none', ...(order ? { isOrder: true, ...(order.skip ? { skip: order.skip } : {}), ...(order.unskip ? { unskip: order.unskip } : {}) } : {}), ...(steps0 ? { steps: steps0, plannedAt: at } : {}) }
  if (demoSince > 0) { demoDemands.set(b.id, sameDemand(demoDemands.get(b.id) ?? [], { ...d, plan: 'none' })); return id }
  unsaved = unsaved.filter(x => x.sid !== b.id || x.text !== words)
  // First of all into the session's ledger, the file every hand-off is checked against: whatever happens to the demand
  // after this line, a hand-off of that session names it.
  // (Started here and not waited for: the card shows the demand at the press.)
  // (Timed by the clock, not by the drawing the press was made on: a hand-off's check must see that it is newer.)
  if (!isResave) void Promise.all([rootOfConfig($), $.clock.now()]).then(([root, now]) => noteWords($, root, b.id, { at: now, kind: 'panel', text: words })).catch((err: unknown) => log($, 'ledger: ' + String(err)))
  // On its card with the press. It goes out only once it is on the disk.
  pressedDemands.set(id, d)
  remember(d)
  $.ui.invalidate('ui.render')
  try {
    if (words.length > MOST) throw new Error(`it is longer than ${MOST.toLocaleString('en-US')} characters`)
    await put($, keyOf(id), d, { ifVersion: 0 })
    pressedDemands.delete(id)
  } catch (err) {
    pressedDemands.delete(id)
    demands.set(b.id, (demands.get(b.id) ?? []).filter(x => x.id !== id))
    unsaved = [...unsaved, { sid: b.id, text: words, why: String((err as Error)?.message ?? err).slice(0, 140), ...(isFirst ? { isFirst } : {}) }]
    await keep($)
    return undefined
  }
  remember(d)
  $.ui.invalidate('ui.render')
  if (d.plan === 'planning') void planDemand($, d, b).then(() => $.ui.invalidate('ui.render'), (err: unknown) => log($, String(err)))
  if (b.id === me?.id) await feed($)
  return id
}
let isResaving = false
/** What the store was too busy to take is put in again by itself, oldest first, until it is in. */
async function resave($: any) {
  if (isResaving || unsaved.length === 0) return
  isResaving = true
  try {
    for (const x of [...unsaved]) {
      const b = allBeats.find(y => y.id === x.sid) ?? beats.find(y => y.id === x.sid)
      if (!b || x.text.length > MOST) continue
      if ((await pressDemand($, b, x.text, undefined, true, [], x.isFirst)) === undefined) break
    }
  } finally {
    isResaving = false
  }
}
/** A demand you typed in the session itself, on top of a list that is under way: its steps and their time are on the card from this moment until the session has them in its list. */
async function noteTyped($: any, text: string, names: string[]) {
  if (!me) return
  if (!me.steps.some(s => isOpen(s) && !s.isGuess)) {
    // The session has not written its list yet: your words stand in for it, these beside the ones before.
    if (turnId === undefined || !me.steps.some(isOpen)) return
    const last = Math.max(0, ...me.steps.map(s => s.id))
    me.steps = [...me.steps, ...names.map((text, i): Step => ({ id: last + i + 1, text, status: 'todo', isGuess: true }))]
    return save($)
  }
  const at = Math.max(await $.clock.now(), lastAt + 1)
  lastAt = at
  const id = at.toString(36) + Math.random().toString(36).slice(2, 8)
  const steps = timePlan(names, me.steps, working(me, at), learned, text)
  const d: Demand = { v: 2, id, sid: me.id, lid: me.lid, title: me.title, text: text.slice(0, MOST), at, state: 'taken', since: at, ms: steps.reduce((n, s) => n + s.ms, 0), plan: 'done', steps, plannedAt: at }
  await put($, keyOf(id), d, { ifVersion: 0 })
  remember(d)
  $.ui.invalidate('ui.render')
}
/** Sends one again on your word, or takes it off while it has not gone out. */
async function retryDemand($: any, id: string) {
  const now = await $.clock.now()
  const anew = (x: Demand): Demand | undefined => (x.state === 'failed' || (x.state === 'sent' && x.isUnsure) ? { ...x, state: 'waiting', since: now, by: undefined, tries: undefined, next: undefined, why: undefined, isUnsure: undefined } : undefined)
  const old = [...demands.values()].flat().find(x => x.id === id)
  const d = old && anew(old)
  if (d) { pressedDemands.set(id, d); remember(d); $.ui.invalidate('ui.render') }
  try {
    await editDemand($, id, anew)
  } catch (err) {
    if (old) remember(old)
    throw err
  } finally {
    pressedDemands.delete(id)
  }
}
async function dropDemand($: any, sid: string, id: string) {
  if (demoSince > 0) return void demoDemands.set(sid, (demoDemands.get(sid) ?? []).filter(x => x.id !== id))
  const isLate = (d: Demand) => d.state === 'sending' || (d.state === 'sent' && !d.isUnsure)
  const old = (demands.get(sid) ?? []).find(x => x.id === id)
  if (old && isLate(old)) return tell($, 'That one is already on its way.')
  pressedDemands.set(id, undefined)
  demands.set(sid, (demands.get(sid) ?? []).filter(x => x.id !== id))
  $.ui.invalidate('ui.render')
  try {
    for (let i = 0; i < 20; i++) {
      const held = await take($, keyOf(id), { isVersioned: true })
      const d = held?.value as Demand | undefined
      if (!d) break
      if (isLate(d)) { remember(d); return tell($, 'That one is already on its way.') }
      if ((await drop($, keyOf(id), { ifVersion: held.version }))?.isDeleted !== false) {
        void Promise.all([rootOfConfig($), $.clock.now()]).then(([root, at]) => noteWords($, root, sid, { at, kind: 'withdrawn', text: `The user took back this demand, added in the panel before: ${d.text}` })).catch((err: unknown) => log($, 'ledger: ' + String(err)))
        break
      }
    }
  } catch (err) {
    if (old) remember(old)
    throw err
  } finally {
    pressedDemands.delete(id)
  }
}
/** Sessions that do not take demands themselves get them from the app, never while paused and never as an answer. */
async function feedFar($: any, show: Beat[]) {
  for (const b of show) {
    if ((b.ver ?? 1) >= TAKES || !b.lid || b.id === me?.id) continue
    const mine = (demands.get(b.id) ?? []).filter(isOpenDemand)
    if (mine.length === 0) continue
    const now = await $.clock.now()
    const r = rows?.find(x => x.lid === b.lid)
    const isIdle = r !== undefined && !r.isRunning && r.state !== 'working'
    for (const d of mine) {
      if (d.state === 'waiting') {
        if ((b.state === 'work' || b.state === 'rest' || b.state === 'done') && isReady(d, now)) await sendFar($, b, d, now)
        // One after the other, in the order you added them.
        if ((d.next ?? 0) <= now) break
        continue
      }
      if (d.state === 'taken') {
        if (isIdle && now - d.since > 15_000) await editDemand($, d.id, asRead(d, x => ({ ...x, state: 'done', since: now })))
        continue
      }
      if (d.isUnsure || flying.has(d.id) || now - Math.max(d.since, lookedFor.get(d.id) ?? 0) < 5000) continue
      lookedFor.set(d.id, now)
      const path = await fileOf($, b.lid, r?.cwd ?? '').catch(() => undefined)
      const word = path ? await inFile($, path.path, d) : 'unknown'
      if (word === 'in') await editDemand($, d.id, arrived(now))
      // Only a session at rest has nothing on its way.
      else if (isIdle && now - d.since > 30_000) await editDemand($, d.id, asRead(d, x => (word === 'out' ? again(x, now, 'it did not arrive', 3) : { ...x, state: 'sent', since: now, isUnsure: true })))
    }
  }
}
async function sendFar($: any, b: Beat, d: Demand, now: number) {
  // The panel that changes the record is the one that sends.
  const mine = await editDemand($, d.id, x => (x.state === 'waiting' && x.sid === b.id ? { ...x, state: 'sending', since: now, by: RUN } : undefined))
  if (!mine) return
  flying.add(d.id)
  try {
    const r = await appCall($, { tool: APP + 'send_message', session_id: b.lid, message: demandText(mine) })
    const no = r?.deny ?? (r?.isError || r?.result?.isError ? textOf(r) || 'the app said no' : undefined)
    const at = await $.clock.now()
    await editDemand($, d.id, asRead(mine, x => (no === undefined ? { ...x, state: 'sent', since: at } : again(x, at, String(no)))))
  } catch (err) {
    // It broke off: whether it went out shows only in the session's file.
    const at = await $.clock.now()
    await editDemand($, d.id, asRead(mine, x => ({ ...x, state: 'sent', since: at, why: String(err).slice(0, 120) })))
  } finally {
    flying.delete(d.id)
  }
}
/** Keeps one shared countdown for each shown session that writes none itself. */
async function keepClocks($: any, now: number, show: Beat[]) {
  const live = new Map<string, Clock>()
  for (const b of show) {
    if (b.due || b.id === me?.id || (b.state !== 'work' && b.state !== 'ask' && b.state !== 'hold' && !b.jobs?.length)) continue
    const old = (await take($, 'q:' + b.id)) as Clock | undefined
    const isFar = b.ver === undefined
    const isStill = b.state !== 'work'
    const spent = working(b, now)
    let stood = isFar ? old?.stood ?? { ms: 0 } : undefined
    if (stood && isStill && stood.at === undefined) stood = { ...stood, at: now }
    else if (stood && !isStill && stood.at !== undefined) stood = { ms: stood.ms + now - stood.at }
    const t = reading({ ...b, stood }, now)
    const hasList = b.steps.some(isOpen)
    const key = (l: Step[]) => l.map(s => s.id + s.status + s.text).join('|')
    let due = old?.due
    const mine = demands.get(b.id) ?? []
    const got = mine.filter(d => d.state === 'taken').map(d => d.id)
    const reply = () => startReply(estimateTurn(Math.max(0, spent - b.turn), learned, b.asked), t, 'reply', due)
    if (!due || (old!.turn !== b.turn && !hasList)) due = hasList ? nextList(due && { ...due, kind: 'reply', close: due.close || 1, plus: undefined }, [], b.steps, estimate(b.steps, spent, learned), t, undefined, got) : reply()
    else if (key(old!.steps) !== key(b.steps) && b.steps.length > 0) due = nextList(due, old!.steps, b.steps, estimate(b.steps, spent, learned), t, old!.turn !== b.turn ? 'more' : undefined, got)
    due = withDemands(due, mine, t)!
    const next: Clock = { at: now, due, steps: b.steps, turn: b.turn, stood }
    const isSame = old && old.due === due && old.stood?.at === stood?.at && old.stood?.ms === stood?.ms && now - old.at < 300_000
    if (!isSame) await put($, 'q:' + b.id, next).catch(() => undefined)
    live.set(b.id, isSame ? old! : next)
    await listed($, live.get(b.id)!.due.took, b.id, now)
  }
  clocks = live
}
async function runFar($: any, b: Beat) {
  const back = await unarchive($, b)
  if (back.no !== undefined) {
    orders.delete(b.id)
    return notResumed($, b, back.no)
  }
  const old = b.lid ? holds.get(b.lid) : undefined
  // Taken off first: the message may start the session with this mod in it, which would pause itself again.
  if (b.lid) await drop($, 'l:' + b.lid)
  for (const what of ['model', 'effort'] as const) if (b.lid && old?.want?.[what]) await setByApp($, b.lid, what, old.want[what]!)
  const no = await message($, b, resumeText({ ...b, hold: b.hold && { ...b.hold, jobs: [] } }, false))
  if (no === undefined) {
    if (b.lid) holds.delete(b.lid)
    orders.delete(b.id)
    return
  }
  if (b.lid && old) await put($, 'l:' + b.lid, old)
  orders.delete(b.id)
  unresumed.set(b.id, { why: `Not resumed: ${no}.`, at: await $.clock.now() })
  await tell($, `"${b.title}" was not resumed: ${no}. Open it and write "continue".`, true)
}
/** A session that has not answered the pause by itself: the app stops it. */
async function insist($: any, old: Beat, at: number) {
  const order = (await take($, 'p:' + old.id)) as Order | undefined
  const b = (await take($, 's:' + old.id)) as Beat | undefined
  if (order?.want !== 'pause' || order.at !== at || b?.hold || !old.lid) return
  const no = await stopFar($, old.lid, old.title)
  if (no !== undefined) await tell($, `"${old.title}" does not answer, and the app did not stop it: ${no}. Open it and press Stop.`, true)
  else void readApp($)
}

async function pressHandoff($: any, b: Beat) {
  if (demoSince > 0) return $.ui.toast('This is sample data, so /handoff did not run.')
  const ask: Ask = { cmd: 'handoff', at: await $.clock.now() }
  asks.set(b.id, ask)
  quickUntil = ask.at + 20_000
  $.ui.invalidate('ui.render')
  if (b.ver === undefined) return handFar($, b)
  try {
    await put($, 'c:' + b.id, ask)
  } catch (err) {
    asks.delete(b.id)
    throw err
  }
  if (b.id === me?.id) return obey($)
  await poke($, b.id)
  // Closed, or not answering: the app hands it the same request.
  $.clock.after(ask.at - b.at > STALE ? 100 : 8000, () => void (async () => {
    const c = await take($, 'c:' + b.id, { isVersioned: true })
    const mine = c?.value as Ask | undefined
    if (!mine || mine.isTaken || mine.at !== ask.at) return
    // A closed session loads this mod as it opens and takes the request itself.
    if (ask.at - b.at > STALE) return handFar($, b, true)
    if ((await put($, 'c:' + b.id, { ...mine, isTaken: true }, { ifVersion: c.version }))?.isSet !== false) await handFar($, b)
  })().catch((err: unknown) => log($, String(err))))
}
async function handFar($: any, b: Beat, isClosed = false) {
  const name = await locate($, 'handoff')
  if (!name) {
    asks.delete(b.id)
    return tell($, 'There is no /handoff command on this computer, so nothing was sent.', true)
  }
  const isBusyNow = rows?.some(r => r.lid === b.lid && (r.isRunning || r.state === 'working'))
  if (b.lid && isBusyNow && !isClosed) await stopFar($, b.lid, b.title)
  const title = realTitle(rows?.find(r => r.lid === b.lid)?.title)
  const ledger = await ledgerNote($, await rootOfConfig($).catch(() => ''), b.id, b.steps).catch(() => '')
  const no = await message($, b, handoffText(name, await commandFile($, name), [handoffNote(title, unsaid(demands.get(b.id) ?? [])), ledger].filter(Boolean).join('\n')))
  if (no === undefined) {
    if (b.lid) {
      holds.delete(b.lid)
      await drop($, 'l:' + b.lid)
    }
    if (!isClosed) asks.delete(b.id)
    return tell($, `/${name} was sent to "${b.title}".`)
  }
  asks.delete(b.id)
  await tell($, `"${b.title}" did not take /${name}: ${no}. Open it and type /${name}.`, true)
}

/** Resume on a terminal session that closed: one pane beside this one, however many panels were pressed. */
async function reopenTerm($: any, b: Beat, at: number) {
  const key = 'o:' + b.id
  const c = await take($, key, { isVersioned: true })
  if (at - Number(c?.value ?? 0) < 60_000) return
  if ((await put($, key, at, { ifVersion: c?.version ?? 0 }))?.isSet === false) return
  const config = String((await $.env.get('CLAUDE_CONFIG_DIR').catch(() => '')) ?? '')
  const r = await newPane($, await rootOfConfig($), b.cwd ?? '.', '', 'r' + at.toString(36), platform, { resume: b.id, ...(config ? { config } : {}) })
  if (r.no === undefined) return
  await drop($, key)
  orders.delete(b.id)
  await notResumed($, b, `${r.no}. Run claude --resume ${b.id} in its folder`)
}

/** A session that did not answer is closed: the app opens it again with a message. */
async function wake($: any, old: Beat, at: number) {
  const key = 'p:' + old.id
  const held = await take($, key, { isVersioned: true })
  const order = held?.value as Order | undefined
  if (order?.want !== 'run' || order.at !== at || order.isTaken) return
  // A closed terminal session hears no message: it is opened again, and takes the order itself as it loads.
  const seen = ((await take($, 's:' + old.id)) as Beat | undefined) ?? old
  if (seen.term && (await $.clock.now()) - seen.at > staleOf(seen)) return reopenTerm($, seen, at)
  const mine = await put($, key, { ...order, isTaken: true }, { ifVersion: held.version })
  if (mine?.isSet === false) return
  const b = ((await take($, 's:' + old.id)) as Beat | undefined) ?? old
  const back = await unarchive($, b)
  // One brought back out of the archive is told to go on, whatever it had under way.
  if (back.was || needsWord(b)) {
    const no = back.no ?? (await message($, b, resumeText(b, true)))
    if (no !== undefined) {
      // Still paused, and shown so.
      await put($, key, b.hold ? { want: 'pause', at } : { ...order, isTaken: true })
      orders.set(b.id, { want: 'pause', at })
      unresumed.set(b.id, { why: `Not resumed: ${no}.`, at: await $.clock.now() })
      if (back.was) await notResumed($, b, no)
      else $.ui.toast(`"${b.title}" is closed and could not be opened from here. Open it, then press Resume.`)
      return
    }
  }
  const { hold: _h, isCut: _c, ...rest } = b
  await put($, 's:' + b.id, { ...rest, state: 'rest' })
  readAt = 0
}

const wordsFor = (text: string) => ({ k: kindOf(text), w: wordsOf(text) })

async function change($: any, fn: (l: Learned) => Learned) {
  for (let i = 0; i < 4; i++) {
    const held = await take($, 'learned5', { isVersioned: true })
    const next = fn((held?.value as Learned | undefined) ?? emptyLearned())
    const r = await put($, 'learned5', next, { ifVersion: held?.version ?? 0 })
    if (r?.isSet !== false) {
      learned = next
      return
    }
  }
}

/** Remembers what a tool left running, so a pause can end it and a resume can name it. */
function noteJob(e: any, result: any, said?: unknown) {
  const id = result?.backgroundTaskId ?? result?.taskId
  const at = beatAt || loadedAt
  if (e.tool === 'TaskStop') jobs.delete(String(e.task_id ?? e.shell_id))
  else if (e.tool === 'TaskOutput' && /complete|fail|stop|kill/i.test(String(result?.task?.status))) return void jobs.delete(String(result.task.task_id ?? e.task_id))
  else if (typeof id !== 'string') return
  else if (e.agentId !== undefined) theirs.add(id)
  else if (e.tool === 'Bash' || e.tool === 'PowerShell') jobs.set(id, { kind: 'command', what: String(e.command ?? e.description).slice(0, 160), ...(e.description ? { name: String(e.description).slice(0, 80) } : {}), ...fileFor(outputOf(result, said)), at })
  else if (e.tool === 'Monitor') jobs.set(id, { kind: 'watch', what: String(e.description ?? e.command ?? 'a watch').slice(0, 160), at })
  else if (e.tool === 'Workflow') jobs.set(id, { kind: 'workflow', what: String(result.workflowName ?? result.summary ?? 'a workflow').slice(0, 160), at })
}

const fileFor = (file: string | undefined): { file?: string } => {
  if (file) tasksDir = file.replace(/[^\\/]+$/, '')
  return file ? { file } : {}
}
/** Takes off the jobs that have ended, and shows it. */
async function ended($: any, ids: string[]) {
  const over = ids.filter(id => jobs.has(id))
  if (over.length === 0) return
  for (const id of over) await jobOver($, id)
  await save($)
}
/** Looks at each job's output file. Two looks must find it closed, so a command that only prints such a line stays. */
async function lookJobs($: any) {
  if (!me || jobs.size === 0) { isCaughtUp = true; return }
  const over: string[] = []
  // Once after a load: notices that came while no copy of this code was listening.
  if (!isCaughtUp) {
    isCaughtUp = true
    const path = String((await $.session.info().catch(() => undefined))?.transcriptPath ?? '')
    const size = Number((await $.fs.stat(path).catch(() => undefined))?.size ?? 0)
    if (size > 0) over.push(...endedIn(String(await $.fs.read(path, { offset: Math.max(0, size - 2_000_000), length: 2_000_000 }).catch(() => ''))))
  }
  for (const [id, j] of jobs) {
    const file = j.file ?? (j.kind === 'command' && tasksDir ? tasksDir + id + '.output' : undefined)
    if (!file) continue
    const size = Number((await $.fs.stat(file).catch(() => undefined))?.size ?? 0)
    if (size === 0) continue
    const end = String(await $.fs.read(file, { offset: Math.max(0, size - 80), length: 80 }).catch(() => ''))
    if (!CLOSED.test(end)) closed.delete(id)
    else if (closed.get(id) === size) { closed.delete(id); over.push(id) }
    else closed.set(id, size)
  }
  await ended($, over)
}

/** What the background work of this session still needs, by what the session says of it, by the same work before, or by a common length. */
function jobsLeft(now: number, said: string): number {
  const stated = statedTime(said)
  // A watch lasts as long as what it watches.
  const work = [...jobs.values()].filter(j => j.kind !== 'watch')
  const all = (work.length ? work : [...jobs.values()]).map(j => {
    const from = jobLength(j.what, learned, stated ?? statedTime(j.what))
    j.ms = from.ms
    // A time given at the end of a reply is meant from there, or is the whole length: the longer reading is the safe one.
    return stated ? stated : Math.max(60_000, (j.at ?? now) + from.ms - now)
  })
  return Math.max(0, ...all)
}
/** A finished job says how long the next one like it will take. */
async function jobOver($: any, id: string) {
  const j = jobs.get(id)
  jobs.delete(id)
  if (j?.at && j.kind !== 'watch') await change($, l => learnJob(l, j.what, beatAt - j.at!)).catch(() => undefined)
}

async function planTool($: any, tool: string, args: Record<string, unknown>, result: unknown, isFromFile = false) {
  if (!me) return
  // Its full list stands in its own file (a list tool may take 12 steps at most): while that file has open steps, it
  // is the list, and the tool's shorter one changes nothing here.
  // Only then: a session that keeps the same list in both (its file as long as its tool's) is followed by its tool,
  // or its ticks there would be missed and it would be sent on after it had finished.
  const given = Array.isArray(args.items) ? args.items.length : Array.isArray(args.todos) ? args.todos.length : undefined
  if (!isFromFile && given !== undefined) me.toolN = given
  if (isFromFile && given !== undefined) me.fileN = given
  if (!isFromFile && me.filed !== undefined && (me.fileN ?? me.steps.length) > (me.toolN ?? 0) && me.steps.some(isOpen)) return
  const t = working(me, await $.clock.now())
  // The list taken from your own words gives way, whole, to the one the session writes.
  if (me.steps.length > 0 && me.steps.every(s => s.isGuess) && (Array.isArray(args.items) || Array.isArray(args.todos) || tool === 'TaskCreate')) {
    me.steps = []
    // Its figures go with it: they were for your words, not for these steps, and nothing was added to them.
    if (me.due) me.due = { ...me.due, kind: 'reply', now: undefined, todo: {}, close: me.due.close || 1, plus: undefined }
    me.shown = undefined
    forgetShown(me.id)
  }
  const before = me.steps
  me.steps = applyTool(before, tool, args, result, t, sinceTick)
  if (me.steps === before) return
  // A list being cut finer on request says old things in new words.
  if (!(me.isCutting && me.steps.length > before.length)) me.dropped = track(me.dropped, before, me.steps)
  const isTick = me.steps.some(s => s.status === 'done' && before.find(x => x.id === s.id)?.status !== 'done')
  const isLate = isTick && sinceTick === 0 && before.some(s => s.status === 'done')
  if (isTick) { sinceTick = 0; stepDone(keeper) }
  const isGrown = me.steps.some(s => isOpen(s) && !before.some(x => x.id === s.id))
  const isNew = me.steps.length > 0 && !me.steps.some(s => s.status === 'done') && !before.some(s => s.status === 'todo' || s.status === 'now')
  if (isNew) {
    counted = new Set()
    guesses = []
  }
  if (me.steps.every(s => s.status !== 'done')) me.first = me.steps.length
  const isListOver = me.steps.every(s => s.status === 'done' || s.status === 'skip')
  // The latest ticks may still turn out to share their time with the next ones, so they are learned from one tick later.
  const end = Math.max(0, ...me.steps.filter(s => s.status === 'done').map(s => s.b ?? 0))
  const fresh = me.steps.filter(s => s.status === 'done' && !counted.has(s.id) && (isListOver || (!isLate && s.b !== end)))
  fresh.forEach(s => counted.add(s.id))
  const e = estimate(me.steps, t, learned)
  me.due = nextList(me.due, before, me.steps, e, t, isAdding ? 'more' : me.isCutting ? 'cut' : undefined, (demands.get(me.id) ?? []).filter(d => d.state === 'taken').map(d => d.id))
  // Woken by a part of what it waits for, it ticks a step and waits on: the rest of that wait is still to come.
  if (me.until && !me.until.ids.some(id => jobs.has(id))) me.until = undefined
  if (me.until) me.due = withJob(me.due, me.steps, Math.max(0, me.until.at - await $.clock.now()), t, true)
  if (isGrown) {
    isAdding = false
    me.isCutting = undefined
    guesses = []
  }
  if (e.total && e.raw) guesses.push({ at: t, raw: e.raw, shown: { ...e.total, mid: Math.max(5000, leftOf(me.due, t).total) } })
  const isOver = me.steps.length > 0 && isListOver
  await save($)
  await listed($, me.due.took, me.id, await $.clock.now())
  if (fresh.length === 0) return
  const { first, steps, id } = me
  const mine = guesses
  await change($, l => {
    const a = learnSteps(l, fresh, groupOf(id), steps)
    return isOver ? learnPlan(a, mine, t, first, steps.length) : a
  })
  if (isOver) guesses = []
}

// ---------- a list kept in a file ----------

// A session without a task-list tool keeps its steps in a small file of its own. The session reads its own
// after each tool call; every panel reads all of them, so the list also shows for a session whose code is older.
type Filed = { m: number; steps: Step[]; first: number }
let filed = new Map<string, Filed>()
let filedAt = 0
let stepsDir = ''
/**
 * Claude Code's own folder. The session's info names it only in some versions, so it is read from
 * where this session's transcript lies, then from the environment, then from the home folder.
 */
let configRoot_ = ''
async function rootOfConfig($: any): Promise<string> {
  if (configRoot_ !== '') return configRoot_
  const info = (await $.session.info().catch(() => undefined)) as { configRoot?: string; transcriptPath?: string } | undefined
  const given = slash(String(info?.configRoot ?? ''))
  const m = /^(.*)\/projects\/[^/]+\/[^/]+\.jsonl$/.exec(slash(String(info?.transcriptPath ?? '')))
  const set = slash(String((await $.env.get('CLAUDE_CONFIG_DIR').catch(() => '')) ?? ''))
  const home = slash(String((await $.env.get('USERPROFILE').catch(() => '')) ?? '')) || slash(String((await $.env.get('HOME').catch(() => '')) ?? ''))
  const root = given || (m ? m[1]! : '') || set || (home ? home + '/.claude' : '')
  if (root !== '') configRoot_ = root.replace(/\/$/, '')
  return configRoot_
}
/** Going on by itself is tried in one session before it is on for all: a file named for the session turns it on there alone. */
const trials = new Map<string, { at: number; is: boolean }>()
async function trialOf($: any, id: string): Promise<boolean> {
  const now = await $.clock.now()
  const old = trials.get(id)
  if (old && now - old.at < 15_000) return old.is
  const root = await rootOfConfig($).catch(() => '')
  const is = root !== '' && (await $.fs.exists(`${root}/lanterns/goon/${id}`).catch(() => false)) === true
  trials.set(id, { at: now, is })
  return is
}
async function dirOfSteps($: any): Promise<string> {
  if (stepsDir !== '') return stepsDir
  const root = await rootOfConfig($)
  if (root === '') throw new Error('the folder of Claude Code was not found')
  return (stepsDir = root + '/lanterns/steps')
}
/** What a session is asked for, once: fine steps for every demand, and the file where it has no list tool. */
async function askText($: any): Promise<string> {
  if (!me) return ''
  const path = `${await dirOfSteps($).catch(() => '')}/${me.id}.md`
  return [me.told === undefined ? FINE_ALL + (keeper.isOn ? WHOLE : '') + ' ' + SPEED : '', path.length > 40 ? fileSteps(path) : ''].filter(Boolean).join(' ')
}
function noteAsked(t: number) {
  if (!me) return
  if (me.told === undefined) me.told = t
  me.toldFile = t
  if (me.steps.some(isOpen)) me.isCutting = true
}
let hasFiled = false
/** This session's own file, read when it has changed. */
async function ownFile($: any) {
  if (!me) return
  const path = `${await dirOfSteps($)}/${me.id}.md`
  const st = (await $.fs.stat(path).catch(() => undefined)) as { kind?: string; mtimeMs?: number } | undefined
  // A copy just loaded reads it once more: the one before may have understood less of it.
  if (!st || st.kind !== 'file' || !st.mtimeMs || (st.mtimeMs === me.filed && hasFiled)) return
  const items = fileItems(String(await $.fs.read(path).catch(() => '')))
  if (!items) return
  me.filed = st.mtimeMs
  hasFiled = true
  await planTool($, 'TodoWrite', { todos: items }, undefined, true)
}
/** Every session's file, for the cards of the others. */
async function readFiled($: any, all: Beat[], now: number) {
  if (now - filedAt < (isTerm ? 800 : 2000)) return
  filedAt = now
  const dir = await dirOfSteps($)
  if (!(await $.fs.exists(dir).catch(() => false))) return
  for (const f of ((await $.fs.list(dir).catch(() => [])) as { name: string; kind: string; mtimeMs: number }[])) {
    if (f.kind !== 'file' || !f.name.endsWith('.md')) continue
    const sid = f.name.slice(0, -3)
    const b = all.find(x => x.id === sid)
    if (!b || sid === me?.id) continue
    const old = filed.get(sid) ?? ((await take($, 'sf:' + sid)) as Filed | undefined)
    if (old && old.m === f.mtimeMs && (old.steps.length !== 200 || filed.has(sid))) { filed.set(sid, old); continue }
    const items = fileItems(String(await $.fs.read(`${dir}/${f.name}`).catch(() => '')))
    if (!items) continue
    const steps = applyTool(old?.steps ?? [], 'TodoWrite', { todos: items }, undefined, working(b, now), 1)
    const next: Filed = { m: f.mtimeMs, steps, first: steps.every(s => s.status !== 'done') ? steps.length : old?.first ?? steps.length }
    filed.set(sid, next)
    await put($, 'sf:' + sid, next)
  }
  for (const k of ((await keysIn($)) as string[]).filter(k => k.startsWith('sf:') && !all.some(b => 'sf:' + b.id === k))) { await drop($, k); filed.delete(k.slice(3)) }
  // Versions 0.10.0 to 0.10.2 kept these under a letter that now means something else.
  for (const k of ((await keysIn($)) as string[]).filter(k => k.startsWith('g:'))) if (Array.isArray(((await take($, k)) as { steps?: unknown } | undefined)?.steps)) await drop($, k)
}

// ---------- the other sessions ----------

const textOf = (r: any): string =>
  r == null ? '' : typeof r === 'string' ? r : Array.isArray(r) ? r.map(textOf).join('\n') : typeof r.text === 'string' ? r.text : r.result !== undefined ? textOf(r.result) : textOf(r.content)
function jsonIn(r: unknown, openMark: '[' | '{'): any {
  const t = textOf(r)
  const i = t.indexOf(openMark)
  if (i < 0) return undefined
  try {
    return JSON.parse(t.slice(i, t.lastIndexOf(openMark === '[' ? ']' : '}') + 1))
  } catch {
    return undefined
  }
}

/** One look at a time: who asks while one is under way gets that one, unless it hangs. */
let looking: { at: number; done: Promise<void> } | undefined
async function readBeats($: any): Promise<void> {
  const now = await $.clock.now()
  if (looking && now - looking.at < 15_000) return looking.done
  const mine = { at: now, done: readAll($).finally(() => { if (looking === mine) looking = undefined }) }
  looking = mine
  return mine.done
}
let listedAt = 0
let unlisted: Listed[] = []
/** Those with a command of their own still running in the background, by Claude Code's word. */
let shells: Listed[] = []
/** Whether a process still runs: a file of one that crashed can lie there for long. */
const pids = new Map<number, { at: number; is: boolean }>()
async function isAliveHere($: any, pid: number, now: number): Promise<boolean> {
  const old = pids.get(pid)
  if (old && now - old.at < 30_000) return old.is
  const r = await $.process.run(platform === 'windows' ? ['C:\\Windows\\System32\\tasklist.exe', '/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'] : ['/bin/kill', '-0', String(pid)], { timeoutMs: 8000 }).catch(() => undefined)
  const is = platform === 'windows' ? /"(?:claude|node|bun)[^"]*"/i.test(String(r?.stdout ?? '')) : r?.exitCode === 0
  pids.set(pid, { at: now, is })
  return is
}
/** The sessions that work in a terminal and left no record here, from Claude Code's own list. None is ever missing on the panel. */
async function readListed($: any, now: number) {
  if (!isTerm || now - listedAt < 4000) return
  listedAt = now
  const dir = (await rootOfConfig($)) + '/sessions'
  const files = ((await $.fs.list(dir).catch(() => [])) as { name: string; kind: string }[]).filter(f => f.kind === 'file' && /^\d+\.json$/.test(f.name))
  const list = (await Promise.all(files.map(async f => listedIn(String(await $.fs.read(`${dir}/${f.name}`).catch(() => '')))))).filter((x): x is Listed => x !== undefined)
  const on: Listed[] = []
  for (const l of list) if (l.status === 'shell' && (await isAliveHere($, l.pid, now))) on.push(l)
  shells = on
  const out: Listed[] = []
  for (const l of missingIn(list, [...(me ? [{ ...me, at: now }] : []), ...beats], now, STALE)) if (await isAliveHere($, l.pid, now)) out.push(l)
  unlisted = out
}
const withListed = (l: Beat[], now: number): Beat[] => {
  const own = withShells(l.filter(b => !b.isListed), shells), missing = missingIn(unlisted, [...(me ? [{ ...me, at: now }] : []), ...own], now, STALE)
  return missing.length === 0 ? own : [...own.filter(b => !missing.some(x => x.sessionId === b.id)), ...missing.map(x => beatOf(x, now, runs.find(r => r.id === x.sessionId)))]
}
/** What the sessions wrote in their own files, on the panel without a word from the store. */
async function readOwn($: any) {
  const at = await $.clock.now()
  await readListed($, at).catch((err: unknown) => log($, 'listed: ' + String(err)))
  beats = withListed(fresher(beats.filter(b => !b.isListed), await filedBeats($), at), at)
  allBeats = beats
}
/** Its own colour, once and for good: one that nobody has whose record is still there, so the same one on every panel. */
function pickHue() {
  if (!me || me.hue !== undefined || me.under !== undefined) return
  me.hue = assign([...allBeats.filter(b => b.id !== me!.id).map(b => ({ ...b, startedAt: 0 })), me]).get(me.id)
  dirty = true
}
async function readAll($: any): Promise<void> {
  const now = await $.clock.now()
  readAt = now
  dayLog = (await take($, DAY).catch(() => dayLog)) as DayLog | undefined
  await readOwn($)
  const keys = ((await keysIn($)) as string[]).filter(k => k.startsWith('s:'))
  known = new Set(keys)
  const all = await Promise.all(keys.map(k => take($, k) as Promise<Beat | undefined>))
  const out: Beat[] = []
  for (let i = 0; i < keys.length; i++) {
    const b = all[i]
    if (!b || b.v !== 1 || !Array.isArray(b.steps)) continue
    // A paused session is kept until you resume it, however long that takes.
    // Just back from sleep, a session that was alive before has not had the time to say so yet.
    if (now - wokeAt < 90_000 && b.at > wokeAt - slept - STALE && b.at < wokeAt) b.at = now
    // No sign of life and no session in the app behind it: nothing can run or resume it. Its record goes, paused or
    // not, with its order, so no card, no count and no place in the queue is left of it.
    if (isDead(b, now, me?.id ?? '') && !(await isWritten($, keys[i]!, 2 * STALE))) { await drop($, keys[i]); await drop($, 'p:' + b.id); await drop($, 'c:' + b.id); continue }
    // A run inside a living session is that session's, and is not listed.
    if (b.id !== me?.id && isUnder(b, all.filter((x): x is Beat => x?.v === 1), now)) continue
    // One that is over leaves its record for two hours, any other for a day: a smaller store is written faster by all.
    if (now - b.at > (b.state === 'done' || (b.state === 'rest' && !b.isCut && !b.isMid) ? 2 * HOUR : KEEP) && !b.hold) await drop($, keys[i])
    else out.push(b)
  }
  // Never this session's own: that one is in hand.
  beats = withListed(heldOn(beats.filter(b => b.id !== me?.id && !b.isListed), out, now), now)
  allBeats = beats
  pickHue()
  out.splice(0, out.length, ...beats)
  runs = []
  for (const k of ((await keysIn($)) as string[]).filter(k => k.startsWith('u:'))) {
    const r = (await take($, k)) as Run | undefined
    if (r && now - r.at <= STALE) runs.push(r)
    else if (!r || now - r.at > 2 * STALE) await drop($, k)
  }
  alive = out.filter(b => now - b.at < 60_000).length
  isSlow = alive >= 5 || now - jam.at < 600_000
  asks = new Map([...asks].filter(([id, a]) => isApp({ id }) && now - a.at < 20_000))
  for (const k of ((await keysIn($)) as string[]).filter(k => k.startsWith('c:'))) {
    const ask = (await take($, k)) as Ask | undefined
    if (ask && now - ask.at < 600_000) asks.set(k.slice(2), ask)
    else if (k !== 'c:' + me?.id) await drop($, k)
  }
  const said = ((await keysIn($)) as string[]).filter(k => k.startsWith('p:'))
  const all2 = await Promise.all(said.map(k => take($, k) as Promise<Order | undefined>))
  orders = new Map([...orders].filter(([id, o]) => (isApp({ id }) || !said.includes('p:' + id)) && now - o.at < 30_000))
  for (let i = 0; i < said.length; i++) {
    const id = said[i]!.slice(2)
    if (all2[i] && out.some(b => b.id === id)) orders.set(id, all2[i]!)
    else if (id !== me?.id) await drop($, said[i])
  }
  const far = ((await keysIn($)) as string[]).filter(k => k.startsWith('l:'))
  const all3 = await Promise.all(far.map(k => take($, k) as Promise<AppHold | undefined>))
  holds = new Map(far.flatMap((k, i) => (all3[i] ? [[k.slice(2), all3[i]!] as [string, AppHold]] : [])))
  learned = ((await take($, 'learned5')) as Learned | undefined) ?? learned
  look = (await take($, 'look')) === 'light' ? 'light' : 'dark'
  isFine = (await take($, 'fine')) !== false
  limits = ((await take($, 'lim')) as Limit[] | undefined) ?? limits
  undo = (await take($, 'undo')) as Undo | undefined
  proof = ((await take($, 'proof')) as Proof | undefined) ?? proof
  isUpdating = (await take($, 'updates')) !== false
  await readSwitch($, keeper, me ? await trialOf($, me.id) : false)
  newsSeen = String((await take($, 'newsSeen')) ?? '')
  used = ((await take($, 'used')) as string[] | undefined) ?? used
  plans = ((await take($, 'plans')) as typeof plans) ?? plans
  for (const d of await loadDemands($)) if (!isKept(d, now)) {
    await drop($, keyOf(d.id))
    demands.set(d.sid, (demands.get(d.sid) ?? []).filter(x => x.id !== d.id))
  }
  // Lists of version 0.4.0 for sessions that no longer run it.
  for (const k of ((await keysIn($)) as string[]).filter(k => k.startsWith('d:'))) {
    const b = out.find(b => b.id === k.slice(2))
    if (!b || b.ver === undefined || now - b.at > STALE) await bringOver($, k.slice(2), k.slice(2), b?.lid ?? (isApp({ id: k.slice(2) }) ? k.slice(6) : undefined), b?.title ?? '')
  }
  await readFiled($, out, now).catch((err: unknown) => log($, 'step files: ' + String(err)))
  await readCleaned($, out).catch((err: unknown) => log($, 'cleaned: ' + String(err)))
  await readCrews($, crew, out, now).catch((err: unknown) => log($, 'agents: ' + String(err)))
  const asked2 = new Map<string, Need[]>()
  for (const k of ((await keysIn($)) as string[]).filter(k => k.startsWith('n:'))) {
    const n = (await take($, k)) as Need | undefined
    if (!n) continue
    // A permission that has waited here past its two minutes is given back to the app's own question, also for a
    // session whose older copy would wait without end: with the record gone, its wait ends.
    if (n.kind !== 'reply' && n.kind !== 'other' && n.use !== 'note' && n.use !== 'form' && now - n.at > ASK_HERE + 15_000) {
      await drop($, k)
      await drop($, replyKey(n.id))
      continue
    }
    const b = n.sid === me?.id ? me : out.find(b => b.id === n.sid)
    // A closed session asks nothing any more. The question that ended a reply can still be answered once it is open.
    if (!b || (b.id !== me?.id && now - b.at > STALE && now - n.at > STALE)) {
      await drop($, k)
      await drop($, replyKey(n.id))
    } else asked2.set(n.sid, [...(asked2.get(n.sid) ?? []), n].sort((a, b) => a.at - b.at))
  }
  for (const n of await questionsIn($, me ? [me, ...out] : out, now)) asked2.set(n.sid, [...(asked2.get(n.sid) ?? []), n].sort((a, b) => a.at - b.at))
  needs = asked2
  await readView($, moves, now)
  const show = cardsNow(now)
  await keepClocks($, now, show)
  await feedFar($, show)
  for (const k of ((await keysIn($)) as string[]).filter(k => k.startsWith('v:') && k !== 'v:' + me?.id && !out.some(b => 'v:' + b.id === k))) await drop($, k)
  for (const k of ((await keysIn($)) as string[]).filter(k => k.startsWith('q:') && !clocks.has(k.slice(2)))) {
    const c = (await take($, k)) as Clock | undefined
    if (!c || now - c.at > 900_000) await drop($, k)
  }
}

/** Asks the app which sessions are open. An archived or deleted one is not in that list, and its record here goes. */
async function readApp($: any) {
  if (isAsking) return
  // Nothing here is the app's: what runs is known from the sessions' own records.
  if (isTerm) { askedAt = await $.clock.now(); return refresh($, askedAt) }
  isAsking = true
  askedAt = await $.clock.now()
  try {
    if (me) await readSelf($).catch((err: unknown) => log($, 'own session: ' + String(err)))
    const text = await appCall($, { tool: APP + 'list_sessions', include_archived: false, limit: 500 }).then((r: any) => String(r?.deny ?? textOf(r)), (err: unknown) => String(err))
    const got = rowsOf(text)
    const now = await $.clock.now()
    lastAnswer = got ? `${got.length} open` : text.slice(0, 80)
    if (!got) return
    // A session at work that has no record here is on the panel only through this list: one that is left out of it
    // is asked about by itself before its card goes.
    for (const r of rows ?? []) {
      if (!isAtWork(r) || got.some(x => x.lid === r.lid) || beats.some(b => b.lid === r.lid) || now - rowsAt > 60_000) continue
      const said = await askApp($, 'get_session', { session_id: r.lid })
      const one = verdictOf(said) === 'open' ? rowsOf('[' + said.slice(said.indexOf('{'), said.lastIndexOf('}') + 1) + ']')?.[0] : undefined
      if (one) got.push(one)
    }
    rows = got
    rowsAt = now
    for (const r of got) notePin(moves, r.lid, r.isPinned, now)
    for (const r of got) {
      // In the list: open. Asked again the moment it is left out.
      verdicts.set(r.lid, { word: 'open', at: 0 })
      if (r.isRunning || r.state === 'working' || r.state === 'needs_input') {
        idle.delete(r.lid)
        if (!busy.has(r.lid)) busy.set(r.lid, now)
      } else {
        busy.delete(r.lid)
        if (!idle.has(r.lid)) idle.set(r.lid, now)
      }
    }
    for (const lid of roster(world(now)).ask) {
      if ((reviving.get(lid) ?? 0) > now) continue
      const old = verdicts.get(lid)
      if (old && old.word !== 'unknown' && now - old.at < (old.word === 'open' ? 8000 : 60_000)) continue
      const word = verdictOf(await appCall($, { tool: APP + 'get_session', session_id: lid }).then((r: any) => String(r?.deny ?? textOf(r)), (err: unknown) => String(err)))
      verdicts.set(lid, { word, at: now })
      if (word === 'gone') await forget($, lid)
    }
    await readStandings($, now)
    await readAbout($, now)
  } finally {
    isAsking = false
    await refresh($, await $.clock.now())
  }
}
/** An archived or deleted session leaves nothing here that could bring its card back. */
async function forget($: any, lid: string) {
  if ((reviving.get(lid) ?? 0) > (await $.clock.now())) return
  await logDay($, [...beats, me].filter(b => b?.lid === lid), 'archived')
  const gone = beats.filter(b => b.lid === lid && b.id !== me?.id)
  beats = beats.filter(b => !gone.includes(b))
  holds.delete(lid)
  for (const b of gone) for (const k of ['s:', 'p:', 'c:', 'nm:']) await drop($, k + b.id)
  await drop($, 'l:' + lid)
}
async function readSelf($: any) {
  if (!me) return
  const own = jsonIn(await appCall($, { tool: APP + 'get_session', session_id: 'self' }), '{')
  const lid = String(own?.sessionId ?? own?.id ?? '')
  if (own?.sessionId) isRemote = own.remoteControlActive === true || own.remoteControlState === 'on'
  const isFresh = (/^local_/.test(lid) && lid !== me.lid) || (own?.title && own.title !== me.title)
  if (/^local_/.test(lid)) me.lid = lid
  notePin(moves, lid, own?.pinned, askedAt)
  if (own?.title) me.title = String(own.title)
  if (own?.sessionId) me.parent = parentIn(own)
  const list = choicesIn(own)
  if (list.length > 0) said = list
  // Changed in the app since the last look: that shows at once, not only from its next request.
  const is = { model: parseable(own?.model) ? String(own.model) : undefined, effort: typeof own?.effort === 'string' && own.effort ? String(own.effort) : undefined }
  if (appSaid.model && is.model && is.model !== appSaid.model) me.model = is.model
  if (appSaid.effort && is.effort && is.effort !== appSaid.effort) me.effort = is.effort
  appSaid = { model: is.model ?? appSaid.model, effort: is.effort ?? appSaid.effort }
  // Before its first step here, the app's word on what it runs on is the best there is.
  if (me.model === undefined && parseable(own?.model)) me.model = own.model
  if (me.effort === undefined && turnId === undefined && typeof own?.effort === 'string' && own.effort) me.effort = own.effort
  if (isFresh) await save($)
  if (!me.lid) await findOwnFile($)
  if (!me.lid) return
  await adopt($)
  // Paused through the app before this mod ran here: from now on it keeps the pause itself.
  const held = (await take($, 'l:' + me.lid)) as AppHold | undefined
  if (held) {
    await drop($, 'l:' + me.lid)
    await put($, 'p:' + me.id, { want: 'pause', at: held.at })
  }
}
const world = (now: number) => ({
  now, self: me?.id ?? '', beats: me ? [...withShells([me], shells), ...beats.filter(b => b.id !== me!.id)] : beats, rows: rows && now - rowsAt < 60_000 ? rows : undefined,
  idle, busy, verdicts: new Map([...verdicts].map(([k, v]) => [k, v.word] as [string, Verdict])), orders, holds,
  stuck: new Set([...revivals].filter(([, r]) => r.no).map(([id]) => id)),
  wants: new Set([...demands].filter(([, l]) => l.some(d => isDue(d, now))).map(([id]) => id)),
})

/** The session's own file names its transcript; the transcript tells its steps and how long they took. */
async function fileOf($: any, lid: string, cwd: string): Promise<{ path: string; cli: string } | undefined> {
  const root = (await rootOfConfig($)) + '/projects'
  for (const dir of await metaDirs($)) {
    if (!(await $.fs.exists(`${dir}/${lid}.json`))) continue
    const j = JSON.parse(String(await $.fs.read(`${dir}/${lid}.json`)))
    const cli = String(j.cliSessionId ?? j.lastAssistantCliSessionId ?? '')
    const path = `${root}/${String(j.cwd ?? cwd).replace(/[^A-Za-z0-9]/g, '-')}/${cli}.jsonl`
    if (!/^[\w-]+$/.test(cli) || !(await $.fs.exists(path))) return undefined
    return { path, cli }
  }
}
async function standingOf($: any, lid: string, cwd: string): Promise<Standing | undefined> {
  const f = await fileOf($, lid, cwd)
  return f && standIn($, f.path, f.cli)
}
async function standIn($: any, path: string, id: string): Promise<Standing | undefined> {
  if (((await $.fs.stat(path)).size ?? 0) > 60_000_000) return undefined
  const r = replayer(emptyLearned(), id, false)
  await readLines($, path, 0, r.feed)
  return r.standing()
}
const PART = 1_000_000
/** How many bytes a text takes in a file. */
function bytesOf(text: string): number {
  let n = 0
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c >= 0xd800 && c < 0xdc00 ? (i++, 4) : 3
  }
  return n
}
/** Reads a file of any size line by line, in parts: one read holds 4 MiB at most. Returns where the last whole line ends. */
async function readLines($: any, path: string, from: number, feed: (line: string) => void): Promise<number> {
  const size = (await $.fs.stat(path)).size ?? 0
  let at = from
  // The start of a line longer than one part.
  let head = ''
  let ahead = from
  while (ahead < size) {
    const text = String(await $.fs.read(path, { offset: ahead, length: PART }))
    if (text === '') break
    const cut = text.lastIndexOf('\n') + 1
    if (cut === 0) {
      head += text
      ahead += PART
      continue
    }
    const whole = text.slice(0, cut)
    await inPortions($, head + whole, feed)
    head = ''
    ahead += bytesOf(whole)
    at = ahead
    if (ahead + bytesOf(text.slice(cut)) >= size) {
      if (cut < text.length) feed(text.slice(cut))
      return at
    }
  }
  if (head !== '') feed(head)
  return at
}
/** Reads a long text a little at a time, so the session it runs in stays quick. */
async function inPortions($: any, text: string, feed: (line: string) => void) {
  let i = 0
  let n = 0
  while (i < text.length) {
    const j = text.indexOf('\n', i)
    const end = j < 0 ? text.length : j
    feed(text.slice(i, end))
    n += end - i
    i = end + 1
    if (n > 400_000) {
      n = 0
      await new Promise<void>(done => $.clock.after(5, done))
    }
  }
}
/** What sessions without this mod run on, asked of the app one by one. */
async function readAbout($: any, now: number) {
  if (!isShown) return
  for (const b of roster(world(now)).show.filter(b => b.ver === undefined && b.lid && now - (about.get(b.lid)?.at ?? -1e12) >= 10_000).slice(0, 12)) {
    const j = jsonIn(await appCall($, { tool: APP + 'get_session', session_id: b.lid }).catch(() => undefined), '{')
    about.set(b.lid!, { at: now, model: parseable(j?.model) ? j.model : undefined, effort: typeof j?.effort === 'string' && j.effort ? j.effort : undefined })
    if (said.length === 0) said = choicesIn(j)
  }
}
async function readStandings($: any, now: number) {
  if (!isShown) return
  for (const b of roster(world(now)).show.filter(b => b.ver === undefined && b.lid).slice(0, 12)) {
    const old = standings.get(b.lid!)
    if (old && now - old.at < 20_000) continue
    const s = await standingOf($, b.lid!, rows?.find(r => r.lid === b.lid)?.cwd ?? '').catch((err: unknown) => void log($, 'no file for a session: ' + String(err)))
    standings.set(b.lid!, { at: now, s: s ?? old?.s })
  }
}

const slash = (p: string) => p.replace(/\\/g, '/')
/** Reopened, a session can come back under a new id: it takes over what its old self left. */
async function adopt($: any) {
  if (!me?.lid) return
  // Its demands come along, each by one change of its own record.
  for (const d of await loadDemands($)) if (d.sid !== me.id && (d.lid === me.lid || beats.some(b => b.id === d.sid && b.lid === me!.lid))) await editDemand($, d.id, x => (x.sid === d.sid ? { ...x, sid: me!.id, lid: me!.lid } : undefined))
  await bringOver($, 'app:' + me.lid, me.id, me.lid, me.title)
  for (const k of ((await keysIn($)) as string[]).filter(k => k.startsWith('s:') && k !== 's:' + me!.id)) {
    const old = (await take($, k)) as Beat | undefined
    if (old?.lid !== me.lid) continue
    for (const d of demands.get(old.id) ?? []) await editDemand($, d.id, x => (x.sid === old.id ? { ...x, sid: me!.id, lid: me!.lid } : undefined))
    if (me.steps.length === 0 && old.steps.length > 0) Object.assign(me, { steps: old.steps, first: old.first, due: old.due, acts: old.acts, told: old.told, ms: old.ms + me.ms, turn: old.ms + me.turn, startedAt: old.startedAt })
    counted = new Set(me.steps.filter(s => s.status === 'done').map(s => s.id))
    const order = (await take($, 'p:' + old.id)) as Order | undefined
    if (order?.want === 'pause' && old.hold) {
      isHeld = true
      me.hold = { ...old.hold, isStopped: turnId === undefined }
      me.state = 'hold'
      await put($, 'p:' + me.id, order)
    } else if (old.hold?.by === 'line' && turnId === undefined && !isHeld) {
      isHeld = true
      me.hold = { ...old.hold, isStopped: true }
      me.state = 'hold'
    } else if ((old.isCut || (old.isMid && !old.hold)) && turnId === undefined && me.ms === old.ms) me.isCut = true
    if (old.go?.handed || old.handoff?.state === 'done' || (await savedOff($, old))) me.go = { ...(me.go ?? freshGo()), lifted: old.go?.lifted, handed: true, sent: undefined }
    else if (turnId === undefined && !me.go?.end) reopened(keeper, old, me, await $.clock.now())
    await bringOver($, old.id, me.id, me.lid, me.title)
    await moveCrew($, crew, old.id, me.id).catch((err: unknown) => log($, 'agents: ' + String(err)))
    // The new record first: no panel finds neither.
    await save($)
    await drop($, 'p:' + old.id)
    await drop($, k)
  }
}

let dirs: string[] | undefined
/** Where the app keeps one small file per session (idea from Gearshift, MIT). */
async function metaDirs($: any): Promise<string[]> {
  if (dirs) return dirs
  const out: string[] = []
  const home = slash(String((await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME')) ?? ''))
  const local = slash(String((await $.env.get('LOCALAPPDATA')) ?? home + '/AppData/Local'))
  const roaming = slash(String((await $.env.get('APPDATA')) ?? home + '/AppData/Roaming'))
  for (const base of platform === 'windows' ? [local + '/Claude-Data', roaming + '/Claude'] : [home + '/Library/Application Support/Claude-Data', home + '/Library/Application Support/Claude']) {
    if (!(await $.fs.exists(base))) continue
    for (const r of [base, ...(await $.fs.list(base)).filter((d: any) => d.kind === 'dir' && d.name.startsWith('claude_')).map((d: any) => `${base}/${d.name}`)]) {
      const top = r + '/claude-code-sessions'
      if (!(await $.fs.exists(top))) continue
      for (const a of await $.fs.list(top)) if (a.kind === 'dir') for (const b of await $.fs.list(`${top}/${a.name}`)) if (b.kind === 'dir') out.push(`${top}/${a.name}/${b.name}`)
    }
  }
  return (dirs = out)
}
let looked = 0
/** Without an answer from the app, its own small file for this session names it. */
async function findOwnFile($: any) {
  // Tried again and again, a little less often each time: without the app's id a session shows as a second card.
  if (!me || (looked++ > 1 && looked % 6 !== 0)) return
  for (const dir of await metaDirs($)) {
    for (const f of (await $.fs.list(dir)).slice(-300)) {
      if (!/^local_[\w-]+\.json$/.test(f.name)) continue
      const text = String(await $.fs.read(`${dir}/${f.name}`))
      if (!text.includes(`"${me.id}"`)) continue
      const j = JSON.parse(text)
      me.lid = String(j.sessionId ?? f.name.slice(0, -5))
      if (j.title) me.title = String(j.title)
      return save($)
    }
  }
}

/** Once per computer, at once: learn from the sessions you already ran, so the first numbers mean something. */
async function readHistory($: any) {
  const now = await $.clock.now()
  const was = await take($, 'history6', { isVersioned: true })
  const old = was?.value as { at: number; isDone?: boolean } | undefined
  if (old?.isDone || (old && now - old.at < 10 * 60_000)) return
  if ((await put($, 'history6', { at: now }, { ifVersion: was?.version ?? 0 }))?.isSet === false) return
  const root = (await rootOfConfig($)) + '/projects'
  const files: { path: string; id: string; at: number; size: number }[] = []
  if (await $.fs.exists(root)) for (const d of await $.fs.list(root)) {
    if (d.kind !== 'dir') continue
    for (const f of await $.fs.list(`${root}/${d.name}`)) {
      if (!f.name.endsWith('.jsonl')) continue
      const s = await $.fs.stat(`${root}/${d.name}/${f.name}`)
      files.push({ path: `${root}/${d.name}/${f.name}`, id: f.name.slice(0, -6), at: s.mtimeMs, size: s.size ?? 0 })
    }
  }
  const newest = files.filter(f => f.id !== me?.id && f.size < 40_000_000).sort((a, b) => b.at - a.at).slice(0, 160)
  // The latest few first, for a number within moments; then all of them, oldest first, as they happened.
  const key = (x: { y: number; g: number }) => x.g + ':' + x.y
  const start = ((await take($, 'learned5')) as Learned | undefined) ?? emptyLearned()
  // Scores of versions before the countdown measured something else.
  const oldScores = start.scores.length
  for (const k of ['history2', 'history3', 'history4']) await drop($, k)
  const talked = (x: { y: number; n?: number }) => 't' + x.y + ':' + x.n
  const known = new Set([...[...start.steps, ...(start.replies ?? [])].map(key), ...(start.talks ?? []).map(talked)])
  let isFirst = true
  for (const batch of newest.length > 12 ? [newest.slice(0, 8), newest] : [newest]) {
    let l = emptyLearned()
    for (const f of [...batch].reverse()) {
      try {
        const r = pastReader(l, f.id)
        await readLines($, f.path, 0, r.feed)
        l = r.learned()
      } catch {
        // one unreadable file is no reason to stop
      }
    }
    if (l.steps.length + l.turns.length === 0) continue
    // These files hold what earlier versions had learned too, so they take its place. What was finished meanwhile stays.
    await change($, had => {
      const replies = [...(l.replies ?? []), ...(had.replies ?? []).filter(x => !known.has(key(x)))].slice(-300)
      return { v: 1, steps: [...l.steps, ...had.steps.filter(x => !known.has(key(x)))].slice(-500), replies, turns: replies.map(x => x.y), scores: (isFirst ? [...l.scores, ...had.scores.slice(oldScores)] : [...l.scores]).slice(-200), first: l.first, added: l.added, asks: had.asks, jobs: had.jobs, talks: [...(l.talks ?? []), ...(had.talks ?? []).filter(x => !known.has(talked(x)))].slice(-400) }
    })
    isFirst = false
    for (const x of [...l.steps, ...(l.replies ?? [])]) known.add(key(x))
    for (const x of l.talks ?? []) known.add(talked(x))
  }
  await put($, 'history6', { at: now, isDone: true })
  log($, `learned from ${newest.length} past sessions`)
}

// ---------- what a press does ----------

async function jump($: any, b: { lid?: string; title: string; term?: boolean }) {
  if (b.term && demoSince === 0) { const r = await toFront($, b as Beat, platform); await tell($, r.text, r.isBad); return $.ui.invalidate('ui.render') }
  const link = `claude://claude.ai/epitaxy/${b.lid ?? ''}`
  if (demoSince > 0 || !/^claude:\/\/claude\.ai\/epitaxy\/local_[\w-]+$/.test(link)) return $.ui.toast(demoSince > 0 ? 'This is sample data, so there is no session to open.' : `Open "${b.title}" from the list on the left.`)
  await tell($, `Opening "${b.title}".`)
  const ways = platform === 'windows' ? [['C:\\Windows\\explorer.exe', link], ['C:\\Windows\\System32\\rundll32.exe', 'url.dll,FileProtocolHandler', link]] : [['/usr/bin/open', link]]
  for (const w of ways) {
    try {
      await $.process.run(w, { timeoutMs: 15000 })
      return
    } catch (err) {
      log($, 'opening failed: ' + String(err))
    }
  }
  $.ui.toast(`Couldn't open it. Pick "${b.title}" from the list on the left.`)
}
/** Hands a message to a session through the app. Returns why not, or undefined once it is sent. */
async function message($: any, b: Beat, text: string): Promise<string | undefined> {
  if (!b.lid) return b.term ? 'it does not answer, so its terminal may be closed' : 'the app has no link to that session yet'
  try {
    const r = await appCall($, { tool: APP + 'send_message', session_id: b.lid, message: text })
    const no = r?.deny ?? (r?.isError || r?.result?.isError ? textOf(r) || 'the app said no' : undefined)
    return no === undefined ? undefined : String(no).slice(0, 140)
  } catch (err) {
    return String(err).slice(0, 140)
  }
}

let showTries = 0
let isShowWaiting = false
/** A first prompt as a title: without the markup a typed command comes wrapped in. */
const plainTitle = (text: string) => { const m = /<command-name>\s*\/?([^<\s]+)\s*<\/command-name>/.exec(text); const args = /<command-args>([\s\S]*?)<\/command-args>/.exec(text)?.[1] ?? ''; return (m ? `/${m[1]} ${args}` : text.replace(/<[^>]{1,40}>/g, ' ').replace(/\[(?:Image|Pasted text) #\d+[^\]]*\]/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 60) }
// ---------- clean finished ----------

// One press hides every finished step on every card and numbers the rest from one. It changes what is shown,
// at once and in every panel; no session's own list is touched. A step is known by its number and its words,
// so a new list is never hidden by an old press.
let cleaned = new Map<string, Set<string>>()
/** When this panel last changed that: until the store has it, what stands here is newer. */
let cleanedAt = 0
/** By its words alone: a session that writes its list anew gives its steps new numbers, and a finished one stays finished. */
const cleanKey = (s: Step) => s.text.replace(/\s+/g, ' ').trim().slice(0, 120)
/** Hidden by a press here and not yet seen in the store, by session. */
const unheard = new Map<string, Set<string>>()
/** Since when a session with hidden steps has had no record. */
const missed = new Map<string, number>()
function pressClean($: any): { n: number; back: () => Promise<unknown> } {
  const was = new Map<string, Set<string>>()
  let n = 0
  cleanedAt = beatAt
  for (const b of me ? [me, ...allBeats.filter(x => x.id !== me!.id)] : allBeats) {
    const f = b.id === me?.id ? undefined : filed.get(b.id)
    const done = (f && f.steps.length > 0 && !b.steps.some(s => isOpen(s) && !s.isGuess) ? f.steps : b.steps).filter(s => s.status === 'done' || s.status === 'skip')
    if (done.length === 0) continue
    const had = cleaned.get(b.id) ?? new Set<string>()
    const set = new Set([...had, ...done.map(cleanKey)])
    if (set.size === had.size) continue
    was.set(b.id, had)
    n += set.size - had.size
    cleaned.set(b.id, set)
    unheard.set(b.id, set)
    void put($, 'cl:' + b.id, [...set].slice(-1500)).catch((err: unknown) => log($, 'clean: ' + String(err)))
  }
  return { n, back: async () => { cleanedAt = beatAt; for (const [id, had] of was) { cleaned.set(id, had); unheard.delete(id) } await Promise.all([...was].map(([id, had]) => put($, 'cl:' + id, [...had]))) } }
}
const tidy2 = (b: Beat): Beat => {
  const set = cleaned.get(b.id)
  if (!set || set.size === 0) return b
  const steps = b.steps.filter(s => !((s.status === 'done' || s.status === 'skip') && set.has(cleanKey(s))))
  return steps.length === b.steps.length ? b : { ...b, steps, first: Math.min(b.first, steps.length) }
}
async function readCleaned($: any, all: Beat[]) {
  for (const k of ((await keysIn($)) as string[]).filter(k => k.startsWith('cl:'))) {
    const id = k.slice(3)
    if (!all.some(b => b.id === id)) {
      // A record may be missing for a moment: what you hid in it goes only once it is really gone.
      const since = missed.get(id) ?? beatAt
      missed.set(id, since)
      if (beatAt - since > 600_000) { await drop($, k); cleaned.delete(id); unheard.delete(id); missed.delete(id) }
      continue
    }
    missed.delete(id)
    const list = (await take($, k)) as string[] | undefined
    // Another panel may have taken it back, so the store's word counts, but for a press of a moment ago.
    // (Versions before this one wrote a step's number in front of its words.)
    if (!Array.isArray(list)) continue
    const said = new Set(list.map(x => String(x).replace(/^\d+\|/, '')))
    const mine = unheard.get(id)
    if (mine && ![...mine].every(x => said.has(x))) {
      // A press here that is not in the store yet stands, however long the store takes, and is written again.
      if (beatAt - cleanedAt > 5000) { cleanedAt = beatAt; void put($, k, [...mine].slice(-1500)).catch((err: unknown) => log($, 'clean: ' + String(err))) }
      continue
    }
    unheard.delete(id)
    if (beatAt - cleanedAt > 5000) cleaned.set(id, said)
  }
}
/** From the strip: the whole panel over the whole terminal, with the keyboard in it. Escape leads back to the strip. */
async function openFull($: any) {
  isShown = true
  await keep($)
  await $.ui.open({ id: PANE, title: 'Lanterns', focus: true, closeOnEscape: true, placement: 'full', rows: 60 })
  $.ui.invalidate('ui.render')
}
async function show($: any) {
  isShown = true
  await keep($)
  // No window shows this session yet: the panel opens when one attaches.
  const on = (await $.session.surfaces().catch(() => undefined)) as unknown
  // Right after a reload no window is attached for a moment: it is tried again until one is, so the panel always comes back.
  if (Array.isArray(on) && on.length === 0) {
    // Tried again for as long as it takes, one wait at a time: the panel always comes back once a window is there.
    if (!isShowWaiting) { isShowWaiting = true; $.clock.after(showTries++ < 30 ? 2000 : 10_000, () => { isShowWaiting = false; void show($).catch(() => undefined) }) }
    return
  }
  showTries = 0
  await $.ui.open({ id: PANE, title: 'Lanterns' })
}

/** The sessions on the panel, each with all that is known of it. */
function cardsNow(now: number): Beat[] {
  return roster(world(now)).show.filter(b => !isAwayHere(b)).map(b0 => {
    let b = b0
    if (b.ver === undefined && b.lid) {
      const a = about.get(b.lid)
      const s = standings.get(b.lid)?.s
      b = { ...b, model: moreExact(a?.model, s?.model) ?? b.model, effort: a?.effort, want: holds.get(b.lid)?.want }
      // Its own file says where it stands; the clock runs on from the last line while it works.
      if (s) b = { ...b, isRead: true, steps: b.steps.length > 0 && !isApp(b) ? b.steps : s.steps, first: s.first, ms: s.ms, turn: s.turn, since: b.state === 'work' ? Math.min(now, s.at) : undefined, asked: askedOf(s.asked, s.turn === 0), acts: s.acts, says: s.says }
      b.due = undefined
    }
    // Its list stands in its own file, and its own record does not have it yet.
    const f = b.id === me?.id ? undefined : filed.get(b.id)
    if (f && f.steps.length > 0 && !b.steps.some(s => isOpen(s) && !s.isGuess) && (b.filed === undefined || b.filed < f.m)) b = { ...b, steps: f.steps, first: f.first, due: undefined }
    // A title written by an older version from a typed command still carries its markup.
    if (b.title.includes('<command-')) b = { ...b, title: plainTitle(b.title) }
    b = asMoved(moves, tidy2(b), demands.get(b.id), now)
    const since = goneOn.get(b.id)
    if (since !== undefined && (now - since > 15_000 || (b.moved > since && b.state === 'work'))) goneOn.delete(b.id)
    else if (since !== undefined) b = { ...b, at: now, state: 'work', isCut: undefined, next: undefined, go: b.go && { ...b.go, no: undefined }, doing: { what: 'Going on, as you asked', since } }
    const p = picked.get(b.id)
    if (p && (now - p.at > 15_000 || (b.want?.at ?? 0) >= p.at)) picked.delete(b.id)
    else if (p) b = { ...b, want: { ...(b.want?.no ? {} : b.want), ...p } }
    return b
  })
}
/** Every record read from the store, shown or not. */
const beatsAll = () => allBeats
let truthFrom: unknown
let truthIs: (guess: number) => number = g => g
/** What the guesses of sessions have really meant on this computer, worked out anew when something was learned. */
function truth() {
  if (truthFrom !== learned) { truthFrom = learned; truthIs = truthOf(learned.steps.slice(-120)) }
  return truthIs
}
function evenFor(b: Beat, timed: Due, now: number): Due {
  const t = reading(b, now)
  return even(b.id, floored(timed, b.steps, t, truth()), t, b.steps.filter(isOpen).length + (timed.adds?.length ?? 0), b.shown)
}
const readSteps = new WeakMap<object, Beat['steps']>()
/** A card's words as a person reads them. Its records stay as they are. */
function readable(b: Beat): Beat {
  let steps = readSteps.get(b.steps)
  if (!steps) {
    steps = b.steps.some(s => forReader(s.text) !== s.text) ? b.steps.map((s, i) => ({ ...s, text: plainStep(s.text, i + 1) })) : b.steps
    readSteps.set(b.steps, steps)
  }
  const says = b.says?.map(x => ({ ...x, text: spoken(x.text) })).filter(x => x.text !== '')
  const title = forReader(b.title) || b.folder || 'Session'
  return { ...b, steps, title, ...(says ? { says } : {}), ...(b.doing ? { doing: { ...b.doing, what: forReader(b.doing.what) || 'Working' } } : {}) }
}
/** What you typed stands on a card until it is in the session's own list. Then the list shows it, and the note goes. */
const stillOpen = (by: Map<string, Demand[]>, now: number) => new Map([...by].map(([id, l]) => [id, l.filter(d => !(d.state === 'listed' || d.state === 'done') || now - Math.max(d.at, d.since ?? 0) < 60_000).map(d => ({ ...d, text: forReader(d.text) || d.text, steps: d.steps?.map((s, i) => ({ ...s, text: plainStep(s.text, i + 1) })) }))]))
function modelNow(now: number): Model {
  drawnAt = now
  const choices = (b: { model?: string }) => offer(said, [...new Set([...used, ...(b.model ? [b.model] : [])])], refused)
  const isUndo = undo !== undefined && !isUndoing && now - undo.at < 60_000 && undo.list.length > 0
  const open2 = demoSince > 0 ? demoNeeds : needs
  for (const l of open2.values()) for (const n of l) if (!drawnFirst.has(n.id)) drawnFirst.set(n.id, now)
  const common = { now, own: demoSince > 0 ? undefined : me, pics, moves: movesNow(moves, allBeats, now), crew: demoSince > 0 ? demoCrew : crew, needs: open2, sent: new Set([...sentAt].filter(([, at]) => now - at < 60_000).map(([id]) => id)), picks, archiving: new Set(archiving.keys()), idle: demoSince > 0 ? 12 : idleCount(now), sweeping, undo: isUndo ? { n: undo!.list.length, title: undo!.list[0]!.title } : undefined, armed: isHanding_ ? 'handall' : armed && now - armed.at < 3000 ? armed.name : '', note: note && now - note.at < 12_000 ? note : undefined, look, open, isFine, plans, unsaved, version: VERSION, isUpdating, news: progress.last && !progress.last.isBack && progress.last.v === VERSION && progress.to === VERSION && newsSeen !== VERSION && progress.news ? progress.news : '', updated: progress.last, nav, runs: demoSince > 0 ? [] : runs, looking: { at: progress.looked, fails: progress.fails ?? 0, err: progress.err, state: progress.state, to: progress.to, isOut: !isInstalled_ },
    broken: demoSince > 0 ? [] : PARTS.filter(([, part]) => isBroken(proof[part])).map(([, part, name]) => `${name}: ${proof[part]!.why}`), newer: isStale ? onDisk : '', forAll: forAll && now - forAll.at < 600_000 ? forAll : undefined, levels: (id: string | undefined) => levelsOf(id, said), choices }
  if (demoSince > 0) return { ...common, orders: new Map(), asks: new Map(), demands: demoDemands, unsaved: [], lost: [], limits: [{ kind: 'five_hour', pct: 38, resets: now + 7_500_000, at: now - 4000 }, { kind: 'seven_day', pct: 26, resets: now + 260_000_000, at: now - 4000 }], beats: demoBeats(now, demoSince, demoHeld).map(b => ({ ...b, due: withDemands(b.due, demoDemands.get(b.id) ?? [], reading(b, now)), want: demoWants.has(b.id) ? { ...demoWants.get(b.id), at: now } : b.want })), learned: demoLearned(), self: '', isDemo: true, canOpen: true, keeping: { isOn: true }, revivals: new Map(), choices: () => offer([], ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5'], []) }
  // A card whose Archive was pressed leaves at once; it comes back, with the reason, only if the app refuses.
  const beats = cardsNow(now).filter(b => !archiving.has(b.id)).map(b0 => {
    const c = b0.due ? undefined : clocks.get(b0.id)
    const b = c ? { ...b0, due: c.due, stood: c.stood } : b0
    // One just added counts from this very moment, before its session has read of it.
    const timed = unraised(b, withDemands(b.due, demands.get(b.id) ?? [], reading(b, now)), now)
    const due = timed && evenFor(b, timed, now)
    return readable(due === b.due ? b : { ...b, due })
  })
  // Demands for a session that has left the panel are shown until you have seen them.
  const all = me ? [me, ...beatsAll()] : beatsAll()
  const lost = [...demands].filter(([id]) => !beats.some(b => b.id === id)).flatMap(([id, l]) => l.filter(d => d.state === 'failed' || d.isUnsure || (isDue(d, now) && now - d.at > 15_000)).map(d => ({ id, d, isThere: all.some(b => b.id === id && now - b.at < STALE) })))
  return { ...common, orders, asks, demands: stillOpen(demands, now), lastTyped: new Map([...demands].map(([id, l]) => [id, l[l.length - 1]?.id ?? '0'])), lost, beats, learned, limits, day: today(dayLog, now), self: me?.id ?? '', isDemo: false, canOpen: platform === 'windows' || platform === 'macos', keeping: { isOn: keeper.isOn, cost: keeper.cost }, revivals, unresumed: new Map([...unresumed].filter(([, u]) => now - u.at < 60_000).map(([id, u]) => [id, u.why])), line: lineGuess ?? queue.line }
}

async function catchUp($: any, cwd: string) {
  if (!me) return
  const path = `${await rootOfConfig($)}/projects/${cwd.replace(/[^A-Za-z0-9]/g, '-')}/${me.id}.jsonl`
  if (!(await $.fs.exists(path))) return
  const s = await standIn($, path, me.id)
  if (!s || !me || me.steps.length > 0) return
  const isMidTurn = turnId !== undefined
  const wasAt = working(me, await $.clock.now())
  const isListOver = s.steps.every(x => x.status === 'done' || x.status === 'skip')
  if (!(isMidTurn && isListOver)) Object.assign(me, { steps: s.steps, first: s.first })
  me.ms = s.ms
  me.turn = isMidTurn ? s.turn : s.ms
  if (me.since !== undefined) me.since = await $.clock.now()
  const t = me.ms
  if (me.steps.some(isOpen)) me.due = nextList(undefined, [], me.steps, estimate(me.steps, t, learned), t)
  else if (me.due) me.due = shifted(me.due, t - wasAt)
  me.acts ??= s.acts
  me.says ??= s.says
  counted = new Set(me.steps.filter(x => x.status === 'done').map(x => x.id))
  await save($)
}

/** The settings menu's rows; the one for the model may name what it offers. */
async function menu($: any) {
  try {
    return await $.config.list()
  } catch {
    return []
  }
}

function setUp($: any): Promise<void> {
  if (setting) return setting
  const g = ++startGen
  // A start that fails or hangs is never the end: it is begun anew, sooner at first, then every half minute, for as
  // long as the session lives. Without this one bad moment left the session with no panel until the app was restarted.
  const retry = () => {
    if (g !== startGen || isStarted) return
    setting = undefined
    $.clock.after(Math.min(30_000, 2000 * 2 ** Math.min(startTry++, 4)), () => void setUp($).catch(() => undefined))
  }
  if (!isGuardSet) { isGuardSet = true; $.clock.every(10_000, () => void guard($, true).catch(() => undefined)) }
  $.clock.after(45_000, () => { if (g === startGen && !isStarted) { log($, 'start: no end after 45 s, begun anew'); retry() } })
  return (setting = begin($, g).then(() => { if (g === startGen) { isStarted = true; startTry = 0 } }).catch(async (err: unknown) => {
    if (String((err as Error)?.message ?? err) === SUPERSEDED) return
    // A fresh update that cannot start gives way to the version before.
    progress = ((await take($, 'upd').catch(() => undefined)) as Progress | undefined) ?? progress
    if (progress.state === 'trying' && progress.to === VERSION) await giveUp($, await $.clock.now(), String(err).slice(0, 100)).catch(() => undefined)
    log($, 'start: ' + String(err).slice(0, 160))
    retry()
    throw err
  }))
}
/** Starts this copy again from the beginning. Clocks of the start before stop counting. */
function restart($: any, why: string): Promise<void> {
  log($, 'start again: ' + why)
  isStarted = false
  setting = undefined
  isRetired = false
  // What was kept is written anew, also when nothing in it changed: it says which copy is in charge.
  keptText = ''
  return setUp($).catch(() => undefined)
}
/**
 * Looked at on every event and every ten seconds. A copy that did not finish starting, that stepped back for a newer
 * copy which then never spoke, or whose clocks have stopped, starts again; a panel that is gone is opened again.
 */
async function guard($: any, isClock = false) {
  if (isGuarding) return
  isGuarding = true
  try {
    const now = await $.clock.now()
    if (!isClock && now - pokedAt < 5000) return
    pokedAt = now
    if (!isStarted) { if (!setting) await setUp($).catch(() => undefined); return }
    if (isRetired && me) {
      const held = (await take($, 'v:' + me.id).catch(() => undefined)) as Live | undefined
      const beat = (await take($, 's:' + me.id).catch(() => undefined)) as Beat | undefined
      if (held && held.run !== RUN && beat && now - beat.at < 90_000) return
      return void (await restart($, 'the copy that took over is silent'))
    }
    if (tickAt > 0 && now - tickAt > 30_000 && now - loadedAt > 30_000) return void (await restart($, 'the clocks stopped'))
    if (isAuto && isShown && demoSince === 0) {
      const on = (await $.session.surfaces().catch(() => undefined)) as unknown
      const up = (await $.ui.panes().catch(() => undefined)) as { id: string }[] | undefined
      if (Array.isArray(on) && on.length > 0 && Array.isArray(up) && !up.some(x => x.id === PANE)) await show($).catch(() => undefined)
    }
  } finally {
    isGuarding = false
  }
}
async function begin($: any, g: number) {
  const mine = () => { if (g !== startGen) throw new Error(SUPERSEDED) }
  const every = (ms: number, f: () => unknown) => $.clock.every(ms, () => (g === startGen ? f() : undefined))
  every(2000, () => lookJobs($).catch((err: unknown) => log($, 'jobs: ' + String(err))))
  try {
    await $.command.register({ name: 'lanterns', description: 'Show every session and its time left', argumentHint: '[demo | check | auto on | auto off | strip on | strip off | detail on | detail off | update on | update off | forget]', immediate: true })
  } catch (err) {
    log($, String(err))
  }
  const now = await $.clock.now()
  loadedAt = now
  filesUnder(await rootOfConfig($).catch(() => ''), await isInTerminal($))
  const id = String(await $.session.id())
  const cwd = String(await $.session.cwd())
  const folder = cwd.split(/[\\/]/).filter(Boolean).pop() ?? ''
  const old = await newest($, await dirOfQueue($), id, (await take($, 's:' + id)) as Beat | undefined)
  // An update, or a restart? The mark in the process tells. Versions before
  // 0.6.0 left none: there a fresh record and a session that is busy tell the two apart.
  const mark = String((await $.env.get('LANTERNS_PROCESS').catch(() => '')) ?? '')
  const kept = (await take($, 'v:' + id)) as Live | undefined
  const live = kept && mark !== '' && mark.startsWith(id + ':') && kept.proc === mark ? kept : undefined
  proc = live ? mark : `${id}:${RUN}`
  // After a reload the panel comes back by itself, unless you had closed it in this session.
  // The panel comes back after every start and every reload, in every session. Only /lanterns auto off keeps it away.
  $.clock.after(1500, () => { if (isAuto) void show($).catch(() => undefined) })
  // A mark that another session's process left in the environment: this run was started from inside that session.
  const isFirstHere = ownMark === ''
  const isForeign = mark !== '' && mark !== ownMark && !mark.startsWith(id + ':') && /^[\w-]{8,}:/.test(mark)
  if (!live && !isForeign) { await $.env.set('LANTERNS_PROCESS', proc).catch((err: unknown) => log($, 'mark: ' + String(err))); ownMark = proc }
  const status = (await $.session.info().catch(() => undefined))?.state?.status
  isTakenOver = old?.v === 1 && (live !== undefined || (now - old.at < 25_000 && (status === 'busy' || status === 'waiting')))
  if (isTakenOver) {
    behind = 3
    turnId = live ? live.turnId : HERE
    if (status === 'idle') turnId = undefined
    if (live) {
      commandTurn = live.commandTurn
      isLet = live.isLet
      isSummed = live.isSummed
      open = live.open
      for (const id of live.opens ?? (open ? [open] : [])) nav.cards.add(id)
      carry = live.carry
      handingAt = live.handingAt
      unsaved = live.unsaved
      Object.assign(moves, live.boxes)
      for (const [k, j] of live.jobs) jobs.set(k, j)
      for (const k of live.theirs ?? []) theirs.add(k)
      tasksDir = live.jobs.map(([, j]) => j.file?.replace(/[^\\/]+$/, '')).find(x => x) ?? ''
      for (const h of live.helpers) helpers.add(h)
      for (const w of live.waits) waits.add(w)
      for (const [k, v] of live.waiters ?? []) waiters.set(k, v)
      for (const [k, v] of live.uses ?? []) uses.set(k, v)
      for (const [d, t] of live.takenIn) takenIn.set(d, t ?? undefined)
    }
    await bringOver($, id, id, old!.lid, old!.title)
    for (const d of await loadDemands($)) if (d.sid === id && (d.state === 'sending' || d.state === 'sent')) heirs.add(d.id)
  }
  mine()
  me = isTakenOver ? { ...old!, ver: TAKES, isMid: turnId !== undefined } : old?.v === 1
    ? { ...old, ver: TAKES, since: undefined, helpers: 0, doing: undefined, state: old.state === 'done' || old.hold ? old.state : 'rest', isCut: old.isCut || (old.isMid && !old.hold && !old.handoff) || undefined, handoff: old.handoff && { ...old.handoff, state: old.handoff.state === 'running' ? 'done' : old.handoff.state }, ask: undefined, at: now }
    : { v: 1, ver: TAKES, id, title: folder || 'New session', folder, state: 'rest', at: now, moved: now, startedAt: now, ms: 0, turn: 0, steps: [], first: 0, helpers: 0 }
  me.cwd = cwd
  // You wrote here after the hand-off, and the version before this one left it marked as handed off: your word counts.
  if (me.go?.handed && me.handoff?.state !== 'running' && me.handoff?.state !== 'waiting') {
    const root = await rootOfConfig($).catch(() => ''), word = await lastWordAt($, root, id)
    const saved = await $.fs.read(`${root}/lanterns/ledger/${id}.check.json`).then((s: unknown) => Number(JSON.parse(String(s)).savedAt) || 0, () => 0)
    if (word > Math.max(saved, me.handoff?.at ?? 0) && (saved > 0 || me.handoff !== undefined)) { me.go = { ...me.go, handed: undefined, lifted: word }; me.handoff = undefined }
  }
  // A hand-off that was asked for and taken, and whose command never began: a copy of the mod went away in between. It is
  // still your order, and no work goes before it.
  const due_ = (await take($, 'c:' + id)) as Ask | undefined
  if (due_?.isTaken && !due_.isBegun && now - due_.at < 600_000 && (me.handoff === undefined || me.handoff.at <= due_.at) && me.handoff?.state !== 'done') {
    me.handoff = { at: due_.at, state: 'waiting' }
    me.isCut = undefined
    me.next = undefined
  }
  isTerm = await isInTerminal($)
  me.term = isTerm || undefined
  me.sid = undefined
  me.away = undefined
  if (isTerm) {
    me.lid = undefined
    // Nothing asked of it yet, so it has no name of its own: it says that, and where it stands.
    if (me.title === folder && old?.v !== 1) me.title = `New session in ${folder}`
    const on = await $.session.model().catch(() => undefined)
    if (me.model === undefined && parseable(on)) me.model = on
  }
  // Loaded again while something waits for you: it still does.
  if (waits.size > 0 && turnId !== undefined && !me.hold) { me.state = 'ask'; me.ask = lastWhy() ?? me.ask }
  // A run started from inside another session (its command ran `claude -p`, or a plugin's helper did) carries that
  // session's mark in its environment. It is part of that session: it gets no card and is never paused or sent on.
  const host = String((await $.env.get('CLAUDE_CODE_HOST_SESSION_ID').catch(() => '')) ?? '')
  const born = String((await $.env.get('CLAUDE_CODE_SESSION_ID').catch(() => '')) ?? '')
  const from = isForeign ? mark.split(':')[0]! : born !== '' && born !== id && /^[\w-]{8,}$/.test(born) && isFirstHere ? born : ''
  // One with a screen of its own is a session of its own, though it was opened from another one's shell.
  if (!isTakenOver && old?.v !== 1 && from !== '' && from !== id && !(await hasScreen($))) me.under = from
  if (me.under !== undefined && (await hasScreen($))) me.under = undefined
  // The app tells every session its own id there. Without it a session showed as a second card, or as none.
  if (!isTerm && me.under === undefined && me.lid === undefined && born === id && /^local_[\w-]+$/.test(host)) me.lid = host
  if (me.under !== undefined) log($, `a run inside session ${me.under}: no card of its own`)
  await readSwitch($, keeper, await trialOf($, id))
  limits = ((await take($, 'lim')) as Limit[] | undefined) ?? limits
  // What was done before this copy took over counts as done.
  if (isTakenOver) {
    keeper.acts = 1
    // Handed over by the copy before, which may have gone too early: looked at again in ten seconds.
    if (me.go?.sent !== undefined) me.go = { ...me.go, sent: now - 50_000 }
  } else if (!(await savedOff($, me))) reopened(keeper, old, me, now)
  await markSaved($)
  // From here on this copy is the one in charge.
  mine()
  await keep($)
  counted = new Set(me.steps.filter(s => s.status === 'done').map(s => s.id))
  // A pause outlives a restart: nothing runs in a session that has just opened, so it is stopped.
  const order = (await take($, 'p:' + id)) as Order | undefined
  if (order?.want === 'pause') {
    isHeld = true
    me.hold = { ...(me.hold ?? { at: now, isMidway: me.isCut === true || (isTakenOver && turnId !== undefined), jobs: [], held: 0 }), ...(isTakenOver ? {} : { isStopped: true }), stuck: undefined } as NonNullable<Beat['hold']>
    if (isTakenOver && me.hold.isStopped === undefined) me.hold.isStopped = turnId === undefined
    me.state = 'hold'
  } else if (me.hold?.by === 'line') {
    isHeld = true
    if (!isTakenOver) me.hold.isStopped = true
    me.state = 'hold'
  } else if (me.hold) {
    me.hold = undefined
    me.state = 'rest'
  }
  // Opened just now, with nothing said in it yet. Its record is written at once, so every panel has its card.
  const isBlank = me.state === 'rest' && !me.hold && !me.handoff && me.steps.length === 0 && me.ms === 0
  // A chat that cannot be read counts as empty only where there is no earlier record.
  const chat = isBlank && !isTakenOver ? ((await $.session.messages().catch(() => undefined)) as unknown[] | undefined) : undefined
  me.isNew = (isTakenOver ? me.isNew : isBlank && (chat ? chat.length === 0 : old?.v !== 1)) || undefined
  if (me.isNew) await save($)
  try {
    platform = String((await $.session.info()).platform ?? '')
  } catch {
    platform = ''
  }
  isAuto = (await take($, 'auto')) !== false
  isBand = (await take($, 'band')) !== false
  isFine = (await take($, 'fine')) !== false
  fromSaved(nav, await take($, 'nav').catch(() => undefined))
  isUpdating = (await take($, 'updates')) !== false
  progress = ((await take($, 'upd')) as Progress | undefined) ?? progress
  newsSeen = String((await take($, 'newsSeen')) ?? '')
  used = ((await take($, 'used')) as string[] | undefined) ?? []
  await bringOver($, id, id, me.lid, me.title).catch((err: unknown) => log($, String(err)))
  learned = ((await take($, 'learned5')) as Learned | undefined) ?? learned
  look = (await take($, 'look')) === 'light' ? 'light' : 'dark'
  const row = ((await menu($)) as { key: string; options?: string[] }[] | undefined)?.find(x => /^model$/i.test(x.key))
  if (row?.options?.length) said = choicesIn({ models: row.options })
  // The turn that was under way when a reply ended in between.
  if (isTakenOver && turnId === undefined && me.state === 'work') {
    behind = 3
    clockOff(now)
    await lookAgain($)
    me.state = 'rest'
    await turnEnds($, seatOf($), { reason: 'answer' }, countReply)
    await markSaved($)
  }
  await save($)
  const isUp = ((await $.ui.panes().catch(() => [])) as { id: string }[]).some(p => p.id === PANE)
  if (isUp) isShown = true
  $.ui.invalidate('ui.render')
  mine()
  tickAt = await $.clock.now()
  // Sign of life, so a session that was closed mid-step does not look alive.
  every(isTerm ? 5000 : 20_000, () => void save($))
  // A step ticked in its file, by whatever wrote it, shows within a second.
  if (isTerm) every(1000, () => void ownFile($).catch((err: unknown) => log($, 'own step file: ' + String(err))))
  every(3000, () => void nameTick($).catch((err: unknown) => { log($, 'name: ' + String(err)) }))
  if (isTerm) every(5000, () => void readTitle($).catch((err: unknown) => log($, 'title: ' + String(err))))
  // With many sessions about it looks at the store less often, and at once when a press left word that there is something.
  every(500, () => (async () => { if (!isSlow || obeys++ % 4 === 0 || (me !== undefined && (await isPoked($, me.id)))) await obey($) })().catch((err: unknown) => log($, 'pause: ' + String(err))))
  $.clock.after(300, () => void readApp($).catch((err: unknown) => log($, String(err))))
  // A list the store does not hold yet, such as one begun before this mod ran, is read from the session's own file.
  if (me.steps.length === 0) $.clock.after(100, () => void catchUp($, cwd).catch((err: unknown) => log($, String(err))))
  every(1000, async () => {
    if (isRetired) return
    const t = await $.clock.now()
    tickAt = t
    feelSleep(t)
    // The seconds go on by themselves also while something below waits for the store.
    if (isShown && t - drawnAt > 1500) void refresh($, t).catch((err: unknown) => log($, 'draw: ' + String(err)))
    if (isShown && demoSince === 0 && seenAt === 1) void readOwn($).catch((err: unknown) => log($, 'records: ' + String(err)))
    // The earlier copy may still write once while it finishes: this one has the last word.
    if (dirty || (isTakenOver && t - loadedAt < 30_000)) await save($, !dirty)
    if (me?.state === 'ask' && turnId === undefined) await answerReply($)
    await witness($, t)
    await tryOut($, t).catch((err: unknown) => log($, 'trial: ' + String(err)))
    await freeOverdue($, t).catch((err: unknown) => log($, 'overdue: ' + String(err)))
    if (t - diskAt > 10_000) {
      diskAt = t
      const text = await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`).catch(() => '')
      const v = /"version"\s*:\s*"([\d.]+)"/.exec(String(text))?.[1] ?? ''
      isStale = v !== '' && v !== VERSION && onDisk === v
      onDisk = v
      if (isStale && isNewer(v, VERSION)) loadNew($, v)
    }
    if (unsaved.length > 0) void resave($).catch((err: unknown) => log($, 'demand: ' + String(err)))
    if (t - paintAt >= (isSlow ? 2000 : 900)) { paintAt = t; await paint($, t).catch((err: unknown) => log($, 'panel for another: ' + String(err))) }
    if (me && !me.lid && t - askedAt > (t - loadedAt < 60_000 ? 5000 : 10_000)) void readApp($).catch((err: unknown) => log($, String(err)))
    if (!isShown && !isOnBand(t)) return
    const isSeen = seenAt === 1
    seenAt = 0
    if (isSeen) lookAt = t
    const isDueNow = t - readAt >= (t < quickUntil || !isSlow || isTerm ? 900 : t - lookAt < 9000 ? (isCrewAtWork(beats) ? 900 : 4000) : 20_000)
    if (demoSince === 0 && (isDueNow || ((await keysIn($)) as string[]).some(k => k.startsWith('s:') && !known.has(k)))) await readBeats($)
    if (demoSince === 0 && t - limitsAt >= (isSlow ? 5000 : 0)) void ((limitsAt = t), askLimits($, t)).catch((err: unknown) => log($, 'limits: ' + String(err)))
    if (demoSince === 0 && t - askedAt > (t < quickUntil ? 1500 : 4000)) void readApp($).catch((err: unknown) => log($, String(err)))
    await refresh($, t)
    // A short one crosses its line fast, so it is drawn more often.
    if (isQuick()) for (const ms of [250, 500, 750]) $.clock.after(ms, () => $.ui.invalidate('ui.render'))
  })
  // A question that comes or goes is looked for more often than the rest: a card you have answered in its own
  // session must not go on asking you.
  let askKeys = ''
  every(400, async () => {
    if (isRetired || !isShown || demoSince > 0 || looking) return
    const got = ((await keysIn($)) as string[]).filter(k => k.startsWith('n:') || k.startsWith('aq:')).sort().join()
    if (got === askKeys) return
    askKeys = got
    await readBeats($)
    await refresh($, await $.clock.now())
  })
  $.clock.every(500, () => void tickCrew($, crewSeat($)).catch((err: unknown) => log($, 'agents: ' + String(err))))
  // The queue has a clock of its own: it does not stand behind anything that waits for the store.
  every(500, () => void (async () => { await tickLine($, deskOf($)); if (queue.line?.isOn && carry && !isHeld) await goOn($) })().catch((err: unknown) => log($, 'queue: ' + String(err))))
  $.clock.after(2000, () => void keepCurrent($).catch((err: unknown) => log($, 'update: ' + String(err))))
  every(5000, () => void keepCurrent($).catch((err: unknown) => log($, 'update: ' + String(err))))
  $.clock.after(500, () => void readHistory($).catch(err => log($, 'history: ' + String(err))))
}

/** Where the panel was last drawn, what it looked like, and when the app last asked for it. */
let site: { ui: any; cols: number; placement: any } | undefined
let drawnSig = ''
/** The questions the last drawing showed: one that has come or gone is not held back like other news. */
let drawnAsks = ''
const askSig = () => [...needs.values()].flat().map(n => n.id + (n.isStuck ? '!' : '')).sort().join()
let hookAt = 0
/** How many rows you have scrolled down. */
let offset = 0
function compose($: any, now: number): any {
  const { ui, cols, placement } = site!
  // Scrolled down, with nothing pressed just now: what stands above keeps its height.
  nav.rooms.isDown = offset > 1 && now - nav.pressedAt > 2500
  // Its clock goes in steps of five seconds: bars and seconds that creep would make every drawing a new one.
  // In a terminal the seconds count: a drawing there is small, and no press is lost by it.
  const at = now < quickUntil || isQuick() || isTerm ? now : Math.floor(now / 5000) * 5000
  let tree: any = draw(ui, modelNow(at), cols, placement, actsFor($))
  if (face) {
    const mine = new Map<string, any>()
    const walk = (x: any): void => { if (x?.props?.key !== undefined && x.props.onPress) mine.set(String(x.props.key), x.props.onPress); (Array.isArray(x?.children) ? x.children : Array.isArray(x?.props?.children) ? x.props.children : []).forEach(walk) }
    walk(tree)
    const own = actsFor($)
    tree = hang(face.tree, ui, (key, f, args) => {
      if (key === 'check') return own.check()
      if (key === 'look-now') return own.lookNow()
      if (key.startsWith('all-')) return own.all(key.slice(4))
      if (isOwn(key) && mine.has(key)) return mine.get(key)(...args)
      return touch($, key, f, args).catch((err: unknown) => log($, String(err)))
    })
  }
  return tree
}
/**
 * Every new drawing makes the app forget the buttons of the one before, and a press that is on its way then does
 * nothing. So the panel is drawn anew only when something on it has changed, and every few seconds to learn
 * whether it is still looked at.
 */
async function refresh($: any, now: number) {
  if (site && demoSince === 0 && now >= quickUntil && now - hookAt < 5900) {
    try {
      await askFace($, now, site.cols, String(site.placement))
      if (sigOf(compose($, now)) === drawnSig) return
      // Several sessions writing at once change it all the time: one drawing for what came within two seconds.
      if (askSig() === drawnAsks && drawnSig !== '' && now - hookAt < (isCrewAtWork(beats) ? 800 : 1900)) return
    } catch {
      // drawn by the app's own call then
    }
  }
  $.ui.invalidate('ui.render')
}

/** The folds that last, written once for several presses in a row. */
function saveNav($: any) {
  if (isNavSaving) return
  isNavSaving = true
  $.clock.after(3000, () => { isNavSaving = false; void put($, 'nav', toSave(nav)).catch((err: unknown) => log($, 'folds: ' + String(err))) })
}
/** What each press on the panel does. `isLent`: the panel is drawn for another session. */
function actsFor($: any, n: Nav = nav, isLent = false): Acts {
  const redraw = () => $.ui.invalidate('ui.render')
  // Whatever a press changes on the panel is drawn from memory before anything is waited for. One that fails says so.
  const failed = (err: unknown) => { log($, 'press: ' + String(err)); void tell($, `That did not go through: ${String((err as Error)?.message ?? err).slice(0, 120)}. Press it again.`, true) }
  const acts: Acts = {
    ...navActs(n, {
      redraw, save: () => { if (n === nav) saveNav($) },
      // The part to be shown may be drawn only now, so the app is asked a moment later.
      ...(n === nav ? { scroll: (key: string) => $.clock.after(150, () => void $.ui.scroll({ to: { key }, in: PANE, block: 'center' }).then((r: any) => { if (r?.deny) log($, 'scroll: ' + String(r.deny)) }, (err: unknown) => log($, 'scroll: ' + String(err)))) } : {}),
    }),
    toggle: id => { open = toggleCard(n, id) ? id : ''; if (n === nav) void keep($); redraw() },
    jump: b => void jump($, b),
    crew: (b, list, p) => void pressAgents($, b, list, p).then(redraw).catch((err: unknown) => tell($, 'The number of sub-agents was not changed: ' + String(err).slice(0, 120), true)),
    answer: (b, n, reply) => void pressAnswer($, n.id, b.title, reply).then(redraw).catch((err: unknown) => tell($, 'Your answer did not go in: ' + String(err).slice(0, 120), true)),
    pick: (n, q, label, isMany) => {
      const old = picks.get(n.id) ?? {}
      const had = old[q] ?? []
      picks.set(n.id, { ...old, [q]: isMany ? (had.includes(label) ? had.filter(x => x !== label) : [...had, label]) : [label] })
      redraw()
    },
    add: (b, text, isFirst) => void pressWithPictures($, b, text, isFirst).then(redraw).catch(failed),
    picture: (b, off) => void pressPicture($, b, off).then(redraw).catch(failed),
    keep: text => { unsaved = unsaved.filter(x => x.text !== text); redraw() },
    again: d => void retryDemand($, d).then(redraw).catch(failed),
    drop: (id, d) => void dropDemand($, id, d).then(redraw).catch(failed),
    copy: text => void $.ui.copy({ text }).then(() => $.ui.toast('Copied.')).catch(failed),
    change: (list, what, value, isAll) => { const did = pressChange($, list, what, value, isAll); void noteChange($, moves, movesDesk($), list, what, value, isAll, did).catch(() => undefined); void did.then(redraw).catch(failed); redraw() },
    updates: () => { isUpdating = !isUpdating; void put($, 'updates', isUpdating).catch(failed); redraw() },
    seen: () => { newsSeen = VERSION; void put($, 'newsSeen', VERSION).catch(failed); redraw() },
    go: b => void pressGo($, b).then(redraw).catch(failed),
    keepOn: () => { void flip($, keeper).then(redraw).catch(failed); redraw() },
    fine: () => { isFine = !isFine; void put($, 'fine', isFine).catch(failed); redraw() },
    look: () => { look = look === 'dark' ? 'light' : 'dark'; void put($, 'look', look).catch(failed); redraw() },
    line: p => void pressQueue($, p).then(redraw).catch(failed),
    hold: list => { void press($, list, 'pause').then(redraw).catch(failed); redraw() },
    run: list => { void press($, list, 'run').then(redraw).catch(failed); redraw() },
    archive: b => void pressArchive($, b).catch((err: unknown) => tell($, `\"${b.title}\" was not archived: ${String(err).slice(0, 120)}`, true)),
    clean: () => { const { n, back } = pressClean($); void $.clock.now().then((t: number) => noteClean(moves, movesDesk($), t, n, back)); redraw() },
    sweep: () => void sweep($).catch((err: unknown) => tell($, 'Archiving stopped: ' + String(err).slice(0, 120), true)),
    move: p => void move($, moves, movesDesk($, isLent), p).catch((err: unknown) => tell($, 'That did not work: ' + String(err).slice(0, 120), true)),
    undo: () => void pressUndo($).catch((err: unknown) => tell($, 'Undo did not work: ' + String(err).slice(0, 120), true)),
    handoff: b => void pressHandoff($, b).then(redraw).catch(failed),
    // Handed back, so what it sends counts as sent from the press.
    all: cmd => runHere($, cmd).then(redraw).catch(failed),
    leaveDemo: () => { demoSince = 0; readAt = 0; redraw() },
    check: () => void copyReport($).catch(failed),
    lookNow: () => void lookNow($).then(redraw).catch(failed),
  }
  // After any press the lines keep their places for a while, so the next press meets the session you see.
  for (const [k, f] of Object.entries(acts) as [keyof Acts, (...a: any[]) => unknown][]) if (k !== 'find') (acts as any)[k] = (...a: any[]) => { n.pressedAt = drawnAt; return f(...a) }
  return acts
}

/** Most events look after the copy first: one that is not running as it should starts again (guard). */
function care($: any) {
  void guard($).catch(() => undefined)
}
/** A start that is slow or fails never holds the event up or makes its hook fail: it goes on, and is tried again, by itself. */
function started($: any): Promise<unknown> {
  return Promise.race([setUp($).catch(() => undefined), new Promise<void>(done => $.clock.after(8000, done))])
}
export const register: Register = (on: any) => {
  on('session.start', async ($: any, e: any, next: any) => {
    await started($)
    return next(e)
  })
  // The desktop app attaches to a session when it draws it: that is when the panel opens.
  on('session.attach', async ($: any, e: any, next: any) => {
    const r = await next(e)
    await started($)
    if (e.surface === 'desktop' && isAuto) void show($).catch((err: unknown) => log($, String(err)))
    return r
  })
  on('session.end', async ($: any, e: any, next: any) => {
    if (me) {
      clockOff(await $.clock.now())
      me.isNew = undefined
      if (turnId !== undefined && !me.hold && !me.handoff) me.isCut = true
      // A conversation you cleared is over, and nothing of it goes on in the next one.
      if (e.reason === 'clear') Object.assign(me, { isCut: undefined, go: undefined, next: undefined, steps: [], first: 0, state: 'rest', dropped: undefined, droppedTold: undefined, nudges: undefined })
      if (e.reason === 'clear') me.spent = undefined
      if (me.state !== 'done' && me.state !== 'hold') me.state = 'rest'
      me.helpers = 0
      me.kids = undefined
      // Its terminal closes: its card goes with it, unless it is paused or was cut off. Resume opens those again.
      if (isTerm && e.reason !== 'clear' && !me.hold && !me.isCut) me.away = await $.clock.now()
      await save($)
      if (isAside) await noteRun($, true).catch(() => undefined)
      await copied()
      await leaves($, deskOf($), e.reason === 'clear').catch((err: unknown) => log($, 'queue: ' + String(err)))
    }
    return next(e)
  })

  on('turn.start', async ($: any, e: any, next: any) => {
    care($)
    await setUp($)
    if (!main(e)) {
      helpers.add(e.agentId)
      if (me) me.helpers = helpers.size
      dirty = true
      return next(e)
    }
    const now = await $.clock.now()
    turnedAt = now
    if (String(e.text ?? '').startsWith('<task-notification>')) await ended($, endedIn(String(e.text)))
    if (swap?.isOver && String(e.text ?? '').trim() === NUDGE) {
      // The same work in a new reply: its list, its clock and what you asked stay as they are.
      swap = undefined
      turnId = e.turnId
      beganAt = now
      hasInput = true
      if (me) { me.moved = now; me.state = waits.size > 0 ? 'ask' : 'work'; dirty = true }
      return next(e)
    }
    const isYourWord = yourText !== '' && String(e.text ?? '').includes(yourText) && !/^\s*(?:<command-(?:message|name)>\s*\/?|\/)(?:handoff|alloff)\b/i.test(yourText)
    yourText = ''
    if (turnBegins(seatOf($), e.text, e.turnId, isYourWord ? now : undefined)) return next(e)
    if (me) { me.isNew = undefined; me.away = undefined }
    await enter($, deskOf($), String(e.text ?? '')).catch((err: unknown) => log($, 'queue: ' + String(err)))
    if (me?.go?.isOn) await prove($, 'goon')
    turnId = e.turnId
    beganAt = now
    hasInput = true
    // A new message is the answer, wherever it was written.
    if (me) await settleNeeds($, () => true)
    const added = (demands.get(me?.id ?? '') ?? []).find(d => isOpenDemand(d) && String(e.text ?? '').includes(markOf(d)))
    if (added) takenIn.set(added.id, e.turnId)
    // A press runs at once or not at all. One that only reaches the session long after the press (it stood in line
    // behind a long reply) is not your wish of this moment any more: it is ended before it does anything, and said so.
    if (errand !== undefined && errand.at !== undefined && now - errand.at > 20_000 && String(e.text ?? '').startsWith('/' + errand.name)) {
      const late = errand
      errand = undefined
      commandTurn = undefined
      note = { text: `/${late.cmd} was pressed ${Math.round((now - late.at!) / 1000)} s ago and only reached this session now, so it was not run. Press it again if you still want it.`, isBad: true, at: now }
      const r0 = await next(e)
      void $.turn.abort({ turnId: e.turnId }).catch((err: unknown) => log($, 'late press: ' + String(err)))
      return r0
    }
    const isErrand = errand !== undefined && !errand.isPlain && commandTurn === undefined && String(e.text ?? '').startsWith('/' + errand.name)
    if (isErrand) isLet = isHeld
    // Your own /handoff or /alloff, typed or pressed: the reply that runs it is a hand-off from its first moment, whether
    // or not the app tells of a loaded command. From then on nothing sets this session going again but you.
    const typed = /^\s*(?:<command-message>\s*|\/)(handoff|alloff)\b/i.exec(String(e.text ?? '')) ?? /<command-name>\s*\/?(handoff|alloff)\s*<\/command-name>/i.exec(String(e.text ?? '').slice(0, 400))
    if (typed && me && (!isHeld || isLet)) {
      handingAt = now
      const asked_ = (await take($, 'c:' + me.id).catch(() => undefined)) as Ask | undefined
      if (asked_ && !asked_.isBegun) await put($, 'c:' + me.id, { ...asked_, isTaken: true, isBegun: true }).catch(() => undefined)
      if (typed[1]!.toLowerCase() === 'alloff') await put($, 'alloff', now).catch(() => undefined)
      void stopJobs($).catch((err: unknown) => log($, 'jobs at hand-off: ' + String(err)))
    }
    const isHanding = now - handingAt < 60_000 && (!isHeld || isLet)
    handingAt = 0
    if (isExpected || isErrand || isHanding) {
      isExpected = false
      commandTurn = e.turnId
      if (me && isHanding) me.handoff = { at: now, state: 'running' }
      else if (me && !isHeld && me.handoff?.state === 'done') me.handoff = undefined
      if (isHeld && isLet) return next(e)
    } else if (me && !isHeld && !(commandTurn !== undefined && me.handoff?.state === 'running')) {
      // (What you type into the reply that is handing off leaves it a hand-off.)
      wasHanded = me.handoff?.state === 'done' && !isYourWord ? me.handoff : undefined
      didWork = false
      me.handoff = undefined
    }
    if (me && isHeld) {
      // Whatever arrived stays in the conversation, unread, until you resume.
      if (me.hold) {
        me.hold.held++
        me.hold.isStopped = false
      }
      await save($)
      const r = await next(e)
      $.ui.toast(me.hold?.by === 'line' ? 'This session waits its turn in the Lanterns queue. It answers by itself then.' : 'This session is paused. Press Resume in Lanterns and it answers.')
      void stopAll($).catch((err: unknown) => log($, String(err)))
      return r
    }
    if (me) {
      me.isCut = undefined
      carry = ''
      dropAsks(by => by === '')
      me.state = waits.size > 0 ? 'ask' : 'work'
      me.ask = lastWhy()
      me.doing = undefined
      me.moved = now
      clockOff(now)
      const had = me.ms - me.turn
      me.turn = me.ms
      heardRequest(naming, added?.text ?? String(e.text ?? ''))
      asked = (added?.text ?? String(e.text ?? '')).slice(0, 400)
      me.asked = askedOf((added?.text ?? String(e.text ?? '')).slice(0, 2000), me.ms === 0, had)
      clockOn(now)
      // Until the app names it, a session goes by what you first asked of it.
      if (!me.lid && me.ms === 0 && String(e.text ?? '').trim() && !(isTerm && /^\s*(?:\/|<command)/.test(String(e.text)))) me.title = plainTitle(added?.text ?? String(e.text))
      // A new request from someone starts a new list. Our own "go on" message is none: the finished list stays.
      if (!isGoText(e.text) && me.steps.length > 0 && me.steps.every(s => s.status === 'done' || s.status === 'skip') && !(me.go?.isOn && me.dropped?.length)) {
        me.steps = []
        me.first = 0
        me.dropped = me.droppedTold = undefined
        me.nudges = me.nudged = undefined
        counted = new Set()
        guesses = []
      }
      if (me.steps.length > 0) isAdding = true
      // Until the session writes its own list, the demands your prompt names stand in for it: there at once, at no cost.
      if (me.steps.length === 0 && !added && commandTurn !== e.turnId) {
        const named = wordSteps(String(e.text ?? ''))
        const g = named.length > 0 ? named : isFine ? typedSteps(typedWords(e)).map((text, i): Step => ({ id: i + 1, text, status: i === 0 ? 'now' : 'todo', isGuess: true })) : []
        if (g.length > 0) {
          const t0 = working(me, now)
          me.steps = g.map(s => (s.status === 'now' ? { ...s, a: t0 } : s))
          me.first = g.length
        }
      }
      startClock(now, added !== undefined, me.go?.isOn === true || voiceOf(String(e.text ?? '')).is !== 'prompt')
      await save($)
    }
    return next(e)
  })
  on('turn.step', async function* ($: any, e: any, next: any) {
    care($)
    await setUp($)
    if (!isIdle(keeper, e.turnId)) await enter($, deskOf($)).catch((err: unknown) => log($, 'queue: ' + String(err)))
    if (me && e.agentId !== undefined) for (const id of [...waits]) if (waiters.get(id)?.by === e.agentId) await go($, id)
    // The door: a paused session sends no request to the model, its helpers' included.
    if ((isHeld && !isLet) || isCutAgent(crew, e.agentId) || isIdle(keeper, e.turnId)) {
      yield { kind: 'stop', stopReason: 'end_turn', usage: null }
      return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
    }
    if (swap && main(e)) {
      if (e.index === 0 || swap.turnId === e.turnId) swap = undefined
      else {
        swap.turnId = e.turnId
        // The guard that lets no reply end with steps open lets this one: it goes on in a moment.
        await $.fs.write(`${await rootOfConfig($)}/lanterns/stop/${me?.id}`, new Date(await $.clock.now()).toISOString()).catch(() => undefined)
        stopFiled = undefined
        yield { kind: 'stop', stopReason: 'end_turn', usage: null }
        return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
      }
    }
    if (me) {
      me.moved = turnedAt = await $.clock.now()
      if (main(e)) {
        if (isTakenOver) await lookAgain($)
        // Loaded in the middle of a turn, the panel learns of it here.
        turnId = e.turnId
        // A request to the model can only go out once every tool call has its answer: nothing asks for permission any more,
        // also where a hook refused the tool and nothing ever said that the question was over.
        heardAsk = false
        // A question for you ends with its own call, which this copy sees as long as it has seen it begin.
        const over = [...waits].filter(id => id !== 'form' && id !== 'note' && (waiters.get(id)?.by ?? '') === '' && !(calls.has(id) && HUMAN.has(calls.get(id)!.tool)))
        if (over.length > 0) {
          dropAsks((_by, id) => over.includes(id))
          await settleNeeds($, n => n.use !== undefined && over.includes(n.use)).catch(() => undefined)
          if (waits.size === 0 && me.state === 'ask' && !isHeld) { me.ask = undefined; me.state = 'work'; clockOn(me.moved); void save($).catch(() => undefined) }
        }
        // A step means that no question is open any more, whoever saw its answer.
        if ((me.isCut || isTakenOver) && me.state !== 'work' && !me.handoff) {
          waits.clear()
          waiters.clear()
          me.ask = undefined
          me.isCut = undefined
          me.state = 'work'
          clockOn(me.moved)
        }
        if (waits.has('note')) await go($, 'note')
        ensureClock(me.moved)
        const x = wanted(e)
        ranOn($, x, undefined)
        dirty = true
        let isBegun = false
        let r: any
        requestBegins(keeper, me.moved)
        try {
          const run = next(x)
          let got = await run.next()
          const seen_ = newStream()
          while (!got.done) {
            isBegun = true
            requestMoves(keeper, beatAt)
            me.moved = Math.max(me.moved, beatAt)
            const words = streamed(seen_, got.value)
            if (words && me) {
              me.says = [...(me.says ?? []).filter(x => !x.isLive), { at: me.moved ?? beatAt, text: words, isLive: true }].slice(-5)
              dirty = true
            }
            yield got.value
            got = await run.next()
          }
          r = got.value
        } catch (err) {
          if (x === e || isBegun || !me?.want) throw err
          // It could not run on what you chose, so it goes on as it was.
          me.want = { at: me.want.at, isTold: true, no: `The change did not work: ${String(err).slice(0, 80)}` }
          ranOn($, e, undefined)
          r = yield* next(e)
        }
        requestEnds(keeper)
        await costs($, keeper, me, e.index, r?.usage).catch((err: unknown) => log($, 'cost: ' + String(err)))
        try {
          await heard($, r?.answer, r?.usage)
          me.spent = spend(me.spent, r?.usage, await $.clock.now())
          const answered = r?.usage?.model
          if (parseable(answered) && !isSame(answered, me?.model)) ranOn($, { ...x, index: 0 }, answered)
        } catch {
          // replaced in the middle of the reply: the reply itself still goes back
        }
        return r
      }
      dirty = true
    }
    let r2: any
    if (main(e)) r2 = yield* next(e)
    else {
      heardStep(crew, e)
      const run = next(e)
      let got = await run.next()
      while (!got.done) {
        heardChunk(crew, e.agentId, got.value)
        yield got.value
        got = await run.next()
      }
      r2 = got.value
      heardAnswer(crew, e.agentId, r2?.usage?.model)
    }
    if (r2?.usage) await readLimits($)
    if (me && r2?.usage) me.spent = spend(me.spent, r2.usage, await $.clock.now().catch(() => beatAt))
    return r2
  })
  // The app says when a limit has moved.
  on('session.measure', async ($: any, e: any, next: any) => {
    if (Array.isArray(e.rateLimits) && (e.changed?.includes('rateLimits') ?? true)) await readLimits($, e.rateLimits).catch((err: unknown) => log($, String(err)))
    return next(e)
  })

  // Every row as it is kept: a notice that comes in the middle of a reply shows only here.
  on('session.append', async ($: any, e: any, next: any) => {
    if (jobs.size > 0 && (e.origin?.kind === 'task-notification' || e.door === 'delivery')) {
      const text = (e.message?.content ?? []).map((c: any) => String(c?.text ?? '')).join('\n')
      await ended($, endedIn(text)).catch((err: unknown) => log($, 'notice: ' + String(err)))
    }
    return next(e)
  })

  on('tool.run', async ($: any, e: any, next: any) => {
    if (isSessionCall(e)) await setUp($)
    if (isHeld && !isLet && isSessionCall(e)) return { deny: 'Paused by the user.' }
    if (isSessionCall(e) && !HUMAN.has(e.tool)) await go($, e.tool_use_id)
    return next(e)
  })
  on('tool.call', async ($: any, e: any, next: any) => {
    care($)
    // The panel's own questions to the app are not the session's work.
    if (!isSessionCall(e)) return next(e)
    await setUp($)
    if (!me) return next(e)
    if (isHeld && !isLet) return { deny: 'Paused by the user. Stop here; you will be told when to carry on.' }
    const id = e.tool_use_id
    const isMain = main(e)
    const no = await crewGate($, crewSeat($), e).catch(() => undefined)
    if (no !== undefined) return { deny: no }
    if (!isMain) heardFrom(crew, e, await $.clock.now())
    if (isMain) await seen($, e)
    calls.set(id, { tool: e.tool, text: sameText(e), by: String(e.agentId ?? '') })
    if (HUMAN.has(e.tool)) await wait($, id, e.tool === 'ExitPlanMode' ? 'Has a plan for you to approve' : `Asks: ${String(e.questions?.[0]?.question ?? 'a question')}`, e.tool, e, String(e.agentId ?? ''))
    else if (isMain && !isPlanTool(e.tool)) {
      const now = await $.clock.now()
      me.doing = { what: doing(e.tool, e), since: now }
      me.moved = now
      dirty = true
    }
    const began = await $.clock.now()
    let act: Act | undefined
    if (isMain && !isPlanTool(e.tool) && !HUMAN.has(e.tool)) {
      const step = me.steps.find(s => s.status === 'now')?.id ?? 0
      const old = me.acts?.step === step ? me.acts : { step, n: 0, list: [] }
      act = { what: doing(e.tool, e) }
      me.acts = { step, n: old.n + 1, list: [...old.list, act].slice(-12) }
      sinceTick++
    }
    try {
      // A question stays answerable from the panel for as long as it is open.
      let r = e.tool === QUESTION_TOOL && Array.isArray(e.questions) && !isAside && me.under === undefined ? await answerable($, e, me.id, () => next(e)) : await next(e)
      // From here on nothing may cost the session its result: a new version can replace this copy while the tool
      // runs, and every call of the old copy then fails. Whatever goes wrong below, the result goes back.
      try {
      if (act && (r?.deny || r?.isError)) act.isNo = true
      if (!r?.deny) me.trail = noteTool(me.trail, e.tool, e, r?.isError === true, await $.clock.now())
      if (!isPlanTool(e.tool) && !(isHeld && !isLet)) acted(keeper, r)
      // Asked once, beside a result it reads anyway: it interrupts nothing.
      if (isMain && isFine && (me.told === undefined || me.toldFile === undefined) && commandTurn === undefined && !me.handoff && r && !r.deny) {
        const text = await askText($)
        noteAsked(working(me, await $.clock.now()))
        if (text !== '') r = { ...r, context: [...(r.context ?? []), text] }
      }
      // The number of sub-agents you set, or your Stop of them: once, the same way.
      if (isMain && commandTurn === undefined && !me.handoff && r && !r.deny) {
        const word = await crewWord($, crewSeat($))
        if (word !== '') crew.toldIn = turnId
        if (word !== '') r = { ...r, context: [...(r.context ?? []), word] }
      }
      // Your /alloff has this session read the handoff command's file: the same goes beside it.
      if (isMain && e.tool === 'Read' && isHandoffFile(e.file_path) && me.handoff?.state === 'running' && r && !r.deny) {
        const added = await selfNote($).catch(() => '')
        if (added) r = { ...r, context: [...(r.context ?? []), added] }
      }
      // The time this call held the session up, shown on its card.
      if (isMain && r && !r.deny) {
        const held = heldUp(e.tool, e, (await $.clock.now()) - began)
        if (held > 0) { me.waited = (me.waited ?? 0) + held; dirty = true }
      }
      // About to wait idle, or going round the same call: one word, once.
      if (isMain && isFine && commandTurn === undefined && !me.handoff && r && !r.deny) {
        const word = heed(heeded, e.tool, e, me.steps.filter(s => s.status === 'todo').length, (await $.clock.now()) - began)
        if (word) r = { ...r, context: [...(r.context ?? []), word] }
      }
      // A step far past its time: asked once to cut it finer, so progress shows and a real block is named.
      const long = me.steps.find(s => s.status === 'now' && !s.isGuess)
      if (isMain && isFine && long && ((me.nudged !== long.id && !me.nudges?.includes(long.id)) || began - (me.nudgedAt ?? began) > 5 * 60_000) && commandTurn === undefined && !me.handoff && r && !r.deny) {
        const ran = working(me, await $.clock.now()) - (long.a ?? me.turn)
        // So also when many calls have gone by and the list has not moved: the user sees no progress.
        if (ran > Math.max(5 * 60_000, 2 * (long.h ?? 0)) || (me.acts?.step === long.id && me.acts.n >= STILL && ran > 5 * 60_000)) {
          me.nudged = long.id
          me.nudges = [...(me.nudges ?? []), long.id].slice(-200)
          me.nudgedAt = began
          r = { ...r, context: [...(r.context ?? []), longStep(long.text, Math.round(ran / 60_000))] }
        }
      }
      // Stopping one that is already over fails, and it is gone all the same.
      if (e.tool === 'TaskStop' && r?.isError && /no task found|not running|already/i.test(String(r.text))) jobs.delete(String(e.task_id ?? e.shell_id))
      if (!r?.deny && !r?.isError) {
        noteJob(e, r?.result, r?.text)
        didWork = true
      }
      if (isMain && isPlanTool(e.tool) && !r?.deny && !r?.isError) await planTool($, e.tool, e, r?.result).catch(() => undefined)
      // Steps that left the list undone: told once, beside a result it reads anyway.
      const gone = isMain && isFine && commandTurn === undefined && !me.handoff ? untold(me.dropped, me.droppedTold) : []
      if (gone.length && r && !r.deny) {
        me.droppedTold = [...(me.droppedTold ?? []), ...gone]
        r = { ...r, context: [...(r.context ?? []), putBack(gone)] }
      }
      } catch {
        // the copy was replaced in the middle: the next one takes over
      }
      return r
    } finally {
      try {
        calls.delete(id)
        if (act) act.ms = (await $.clock.now()) - began
        await go($, id)
        // What only a notice told of is over once no call is left that it could be about.
        if (calls.size === 0) for (const w of ['note', 'form']) if (waits.has(w)) await go($, w)
        if (isMain) await ownFile($).catch(() => undefined)
        me.moved = await $.clock.now()
        dirty = true
      } catch {
        // as above
      }
    }
  })

  // Your own prompt: the same request rides along once, before any list is written.
  on('prompt.submit', async ($: any, e: any, next: any) => {
    care($)
    await setUp($)
    // Paused costs nothing: what comes by itself starts no reply at all. Your own words and other sessions' stay.
    if (me && isHeld && me.hold && me.hold.by !== 'line' && AUTOMATIC.has(String(e.origin?.kind))) {
      me.hold.aside = (me.hold.aside ?? 0) + 1
      await save($)
      return { drop: 'Paused in Lanterns' }
    }
    // Put away, it stays at rest in the same way, until you write there yourself.
    if (me?.away !== undefined && (AUTOMATIC.has(String(e.origin?.kind)) || e.origin?.kind === 'plugin')) return { drop: 'Put away in Lanterns' }
    const isYours = e.origin?.kind !== 'plugin' && !e.isMeta && !e.command && !AUTOMATIC.has(String(e.origin?.kind)) && !isNotice(e.text)
    // Only what you typed yourself can be a demand: never the end of a job, another session's words or a notice of the app.
    const ownWords = isYours ? typedWords(e) : ''
    if (ownWords.trim() !== '') yourText = ownWords.trim().slice(0, 200)
    const isFirst = isYours && isFine && me !== undefined && (me.told === undefined || me.toldFile === undefined) && !isHeld
    const text = isFirst ? await askText($) : ''
    const word = isYours && !isHeld ? await crewWord($, crewSeat($), true).catch(() => '') : ''
    // A demand you type stands in the list at once, whatever the session is doing, and the session is told to cut it itself.
    const typed = isYours && !isHeld && isFine && me !== undefined && me.under === undefined && ownWords !== '' && !String(e.text ?? '').includes('lanterns-') ? typedSteps(ownWords) : []
    const more = [text, typed.length > 0 && !isFirst ? MORE_STEPS : '', word].filter(Boolean)
    const r = await next(more.length > 0 ? { ...e, context: [...(e.context ?? []), ...more] } : e)
    if (typed.length > 0 && r?.drop === undefined) void noteTyped($, ownWords, typed).catch((err: unknown) => log($, 'typed: ' + String(err)))
    if (word !== '' && r?.drop !== undefined) await crewUnsaid($, crewSeat($), String(r.drop)).catch(() => undefined)
    if (r?.drop !== undefined) return r
    try {
      if (me && me.under === undefined) { const id = me.id; void Promise.all([rootOfConfig($), $.clock.now()]).then(([root, at]) => hearPrompt($, root, id, e, at)).catch((err: unknown) => log($, 'ledger: ' + String(err))) }
      if (isFirst && me) noteAsked(working(me, await $.clock.now()))
    } catch {
      // replaced in the middle
    }
    if (e.turnId !== undefined) {
      // One from a mod goes in as a note of the system, which carries no level.
      if (e.origin?.kind !== 'plugin') hasInput = true
      if (isYours) isAdding = true
    }
    return r
  })
  // The name of a session you did not name goes in with your message, so that the tab and the list of sessions have it at once.
  on('classic.UserPromptSubmit', async ($: any, e: any, next: any) => {
    const r = await next(e)
    if (!isTerm || !me || e.agent_id !== undefined || r?.sessionTitle) return r
    const name = await nameWith($, nameSeat($), String(e.prompt ?? '')).catch((err: unknown) => { log($, 'name: ' + String(err)); return undefined })
    return name ? { ...r, sessionTitle: name } : r
  })
  // A summary of the conversation leaves the request out, so it is made once more.
  on('classic.PostCompact', async ($: any, e: any, next: any) => {
    care($)
    if (e.agent_id === undefined) isSummed = true
    if (me && e.agent_id === undefined) { me.told = undefined; me.toldFile = undefined }
    if (e.agent_id === undefined) forgetTerms(me)
    if (e.agent_id === undefined) crewForgets(crew)
    return next(e)
  })
  // You pressed Stop. Nothing here goes on by itself after that.
  on('session.stop', async ($: any, e: any, next: any) => {
    care($)
    await stopPressed($, seatOf($)).catch((err: unknown) => log($, 'stop: ' + String(err)))
    return next(e)
  })
  on('classic.StopFailure', async ($: any, e: any, next: any) => {
    if (e.agent_id === undefined) apiFailed(keeper, me, e.error, await $.clock.now())
    return next(e)
  })

  on('skill.prompt', async ($: any, e: any, next: any) => {
    if (main(e)) await loaded($, e.skill).catch((err: unknown) => log($, String(err)))
    const r = await next(e)
    if (!main(e) || !isNamed(e.skill, 'handoff') || typeof r?.text !== 'string') return r
    const added = await selfNote($).catch((err: unknown) => void log($, 'handoff: ' + String(err)))
    return added ? { ...r, text: `${r.text}\n\n${added}` } : r
  })

  on('turn.complete', async ($: any, e: any, next: any) => {
    care($)
    await setUp($)
    if (main(e) && isTakenOver) await lookAgain($)
    if (!main(e)) {
      for (const id of [...waits]) if (waiters.get(id)?.by === e.agentId) await go($, id)
      helpers.delete(e.agentId)
      if (me) me.helpers = helpers.size
      dirty = true
      return next(e)
    }
    if (swap?.turnId === e.turnId && !e.isAborted && e.reason === 'answer') {
      swap.isOver = true
      turnId = undefined
      $.clock.after(20, () => void swapOn($).catch((err: unknown) => log($, 'effort: ' + String(err))))
      return next(e)
    }
    swap = undefined
    if (idleOver(keeper, e.turnId)) return next(e)
    if (crew.toldIn !== undefined) { if (e.reason !== 'answer') await crewLost($, crewSeat($)).catch(() => undefined); crew.toldIn = undefined }
    if (e.turnId === turnId || turnId === HERE) turnId = undefined
    // Begun after an update was put in place, and ended: by now the new code should be here.
    if (progress.state === 'trying' && beganAt > progress.at! + 5000) missedAt = await $.clock.now()
    if (me?.want?.model && e.reason === 'error' && !isSame(base.model, me.want.model)) me.want = { at: me.want.at, isTold: true, no: `The reply failed on ${modelLabel(me.want.model)}, so it is back on ${modelLabel(base.model)}` }
    if (me && commandTurn === e.turnId) {
      commandTurn = undefined
      isLet = false
      // Claude answered without loading the command: run it the ordinary way, once.
      if (errand && !errand.isSeen && !errand.isPlain && !errand.isOnWay && e.reason === 'answer') asTyped($, 'was not loaded')
      else errand = undefined
      if (me.handoff?.state === 'running') me.handoff.state = e.reason === 'error' ? 'failed' : 'done'
      if (me.handoff?.state === 'done') {
        const over = me.handoff
        over.sum = await sumOf($, await rootOfConfig($).catch(() => ''), me.id, over.at)
        $.ui.toast(sumLine(over.sum)!)
      }
      // Back to a full stop, and checked again.
      if (me.hold) me.hold.isStopped = false
    }
    if (me && isHeld) {
      me.moved = await $.clock.now()
      waits.clear()
      waiters.clear()
      dirty = true
      return next(e)
    }
    if (me) {
      const now = await $.clock.now()
      // A helper that goes on in the background may still wait for you; a Stop ends that too.
      dropAsks(by => by === '' || e.isAborted === true)
      clockOff(now)
      me.moved = now
      me.doing = undefined
      // A list that only your own words gave was never ticked: the reply that answered them is its end.
      if (e.reason === 'answer' && me.steps.length > 0 && me.steps.every(s => s.isGuess)) { const t1 = working(me, now); me.steps = me.steps.map(s => (isOpen(s) ? { ...s, status: 'done' as const, a: s.a ?? t1, b: t1, isBatch: true } : s)) }
      await ownFile($).catch((err: unknown) => log($, 'own step file: ' + String(err)))
      const isOver = me.steps.every(s => s.status === 'done' || s.status === 'skip')
      const lastLine = String(e.answer ?? '').trim().split('\n').pop() ?? ''
      // A turn that got nothing done after a handoff leaves the session handed off.
      if (wasHanded && !didWork && !me.handoff) me.handoff = wasHanded
      wasHanded = undefined
      const held = (keeper.isOn || isRunning(queue, me.id)) && !isOver && e.reason === 'answer' ? waitsForYou(String(e.answer ?? '')) : undefined
      // "Shall I go on?" with steps open is no question of yours: the go that follows answers it.
      const isAsk = me.handoff?.state !== 'done' && !e.isAborted && (QUESTION.test(lastLine) || held !== undefined) && !(!isOver && asksLeave(String(e.answer ?? '')))
      me.state = isAsk ? 'ask' : e.reason === 'answer' && isOver && jobs.size === 0 ? 'done' : 'rest'
      me.ask = isAsk ? (held ?? lastLine.replace(/[*_`#]/g, '').slice(0, 140)) : undefined
      await turnEnds($, seatOf($), e, countReply)
      await markSaved($)
      // At every end: demands from the panel that never got a step. A finished list: also what left it undone.
      let lost: string[] = []
      if (e.reason === 'answer' && !isAsk && me.steps.length > 0 && !me.handoff && me.go && keeper.isOn) {
        lost = untold([...(isOver ? me.dropped ?? [] : []), ...missing([], me.steps, demands.get(me.id))], me.droppedTold)
        if (lost.length) {
          me.dropped = [...new Set([...(me.dropped ?? []), ...lost])]
          me.droppedTold = [...(me.droppedTold ?? []), ...lost]
          me.go.miss = lost
          me.state = 'rest'
        }
      }
      // The next message has a clock of its own: saving, limits and the queue's ticks do not hold it back.
      $.clock.after(PAUSE + 20, () => void sendOn($, seatOf($)).catch((err: unknown) => log($, 'going on: ' + String(err))))
      await settleNeeds($, n => n.use === undefined || !waits.has(n.use))
      for (const k of [...uses.keys()]) if (!waits.has(k)) uses.delete(k)
      if (waits.size > 0) { me.state = 'ask'; me.ask = lastWhy() ?? me.ask }
      if (isAsk) await put($, needKey(me.id + '-reply'), { v: 1, id: me.id + '-reply', sid: me.id, kind: 'reply', tool: '', head: 'Asks you', body: held ?? closingOf(String(e.answer ?? '')), at: now } satisfies Need)
      // The reply is over, but the list is not: a background job is the step under way, so the clock runs on with it.
      const isAway = me.state === 'rest' && jobs.size > 0 && me.steps.some(isOpen)
      if (isAway && me.due) {
        clockOn(now)
        const left = jobsLeft(now, String(e.answer ?? '')), work = [...jobs].filter(([, j]) => j.kind !== 'watch')
        me.until = { at: now + left, ids: (work.length ? work : [...jobs]).map(([id]) => id) }
        me.due = withJob(me.due, me.steps, left, working(me, now))
      } else
      // Background work without a list has a countdown of its own, on the wall clock.
      if (me.state === 'rest' && jobs.size > 0) {
        const due = startReply({ ...estimateTurn(0, learned, wordsFor([...jobs.values()][0]!.what)), isRough: true }, now, 'jobs', me.due && shifted(me.due, now - me.ms))
        me.due = { ...due, from: now - (me.ms - me.turn), plus: { ms: due.end - now, n: 0, at: now, why: 'job' } }
      }
      else if (!me.steps.some(isOpen)) me.due = isAsk || me.due?.adds?.length ? demandsOnly(me.due, me.ms) : me.due
      try {
        const u = await $.session.usage()
        me.ctx = u.context?.percent
        me.spent = priced(me.spent, u.cost, now)
        me.limits = undefined
        await readLimits($, u.rateLimits)
      } catch {
        // figures are a bonus
      }
      await keepGoing($, seatOf($)).catch((err: unknown) => log($, 'going on: ' + String(err)))
      await save($)
      if (me.state === 'done') await logDay($, [me], 'finished')
      const spent = me.ms - me.turn
      // A small one is often done without a step of its own: its reply is over, and so is it.
      if (e.reason === 'answer' && !isAsk) for (const d of demands.get(me.id) ?? []) if (d.state === 'taken' && !lost.includes(missedAs(d)) && (!takenIn.has(d.id) || takenIn.get(d.id) === e.turnId)) await editDemand($, d.id, asRead(d, x => ({ ...x, state: 'done', since: now })))
      if (e.reason === 'answer') await change($, l => (me?.asked?.n === undefined ? learnTurn(l, spent, asked) : learnTalk(learnTurn(l, spent, asked), spent, me.asked))).catch((err: unknown) => log($, String(err)))
    }
    return next(e)
  })

  // Claude Code is about to ask you. The app shows its own question as ever; the panel shows it too, and the first answer counts.
  on('classic.PermissionRequest', async ($: any, e: any, next: any) => {
    await setUp($)
    const r = await next(e)
    if (r?.decision || !me || (isHeld && !isLet)) return r
    heardAsk = true
    const now = await $.clock.now()
    const text = sameText(e.tool_input), by = String(e.agent_id ?? '')
    // Which call it is about: the same tool of the same asker, with the same words first, one not yet waiting first.
    const open = [...calls].filter(([, c]) => c.tool === e.tool_name && c.by === by).reverse()
    const same = open.filter(([, c]) => c.text === text)
    const use = (same.find(([id]) => !waits.has(id)) ?? same[0] ?? open[0])?.[0] ?? [...uses].reverse().find(([, u]) => u.tool === e.tool_name && u.text === text)?.[0]
    const held = use ?? `perm-${now}-${++needCount}`
    // The session says at once that it waits, and for what, also where no card can be pressed.
    if (!waits.has(held)) await wait($, held, `Asks permission: ${doing(e.tool_name, e.tool_input ?? {})}`, e.tool_name, e.tool_input, by)
    // On your phone, or in a run without a card, nobody can press here: the app's own question shows at once.
    if (isRemote || isAside || me.under !== undefined) return r
    if (e.tool_name === QUESTION_TOOL) {
      const d = await heldFor($, use, e.tool_input, ASK_HERE, () => lull($, false)).catch((err: unknown) => { log($, 'question: ' + String(err)); return undefined })
      return d ? { ...(r ?? {}), decision: d } : r
    }
    const need = { ...needOf(e, me.id, `${me.id}-${now}-${++needCount}`, now), ...(use !== undefined ? { use } : {}) }
    const decision = await askHere($, need, e).catch((err: unknown) => { log($, 'ask: ' + String(err)); return undefined })
    // Answered on the card, and no call of its own to see it run: the wait is over here.
    if (decision && use === undefined) await go($, held)
    return decision ? { ...(r ?? {}), decision } : r
  })
  // Asks that only the app can answer are shown all the same.
  on('classic.Notification', async ($: any, e: any, next: any) => {
    await setUp($)
    if (me && me.under === undefined && !isHeld && turnId !== undefined && e.notification_type === 'permission_prompt' && !heardAsk) $.clock.after(1500, () => void (async () => {
      // Said late about a question that is answered already, it must not call you back.
      if (!me || isRetired || heardAsk || waits.size > 0 || turnId === undefined || calls.size === 0) return
      const at = await $.clock.now()
      await wait($, 'note', String(e.message))
      const id = `${me.id}-${at}-${++needCount}`
      await put($, needKey(id), { v: 1, id, sid: me.id, kind: 'other', tool: '', head: String(e.title ?? 'Asks for your permission'), body: String(e.message ?? ''), at, use: 'note' } satisfies Need)
    })().catch((err: unknown) => log($, String(err))))
    return next(e)
  })
  on('classic.Elicitation', async ($: any, e: any, next: any) => {
    await setUp($)
    const r = await next(e)
    // One a hook has answered already asks nobody.
    if (me && !isHeld && !r?.action) {
      const at = await $.clock.now()
      await wait($, 'form', `Asks: ${String(e.message)}`)
      const id = `${me.id}-${at}-${++needCount}`
      await put($, needKey(id), { v: 1, id, sid: me.id, kind: 'other', tool: '', head: `${String(e.mcp_server_name)} asks you`, body: String(e.message ?? ''), at, use: 'form' } satisfies Need)
    }
    return r
  })
  on('classic.ElicitationResult', async ($: any, e: any, next: any) => {
    await go($, 'form')
    return next(e)
  })

  // The engine's own list of what still runs in the background, at every stop.
  on('classic.Stop', async ($: any, e: any, next: any) => {
    care($)
    if (Array.isArray(e.background_tasks)) {
      const live = new Set<string>()
      for (const t of e.background_tasks) {
        if (/complete|fail|stop|kill/i.test(String(t.status))) continue
        live.add(t.id)
        if (!jobs.has(t.id) && !theirs.has(t.id)) jobs.set(t.id, { kind: t.type === 'shell' ? 'command' : t.type === 'subagent' ? 'helper' : t.type === 'workflow' ? 'workflow' : 'watch', what: String(t.command ?? t.description ?? t.name ?? t.type).slice(0, 160), ...(t.command && t.description && t.description !== t.command ? { name: String(t.description).slice(0, 80) } : {}), at: beatAt })
      }
      for (const id of [...jobs.keys()]) if (!live.has(id)) await jobOver($, id)
    }
    if (me && Array.isArray(e.session_crons)) {
      me.wakes = e.session_crons.length || undefined
      dirty = true
    }
    return next(e)
  })

  on('command.run', { command: 'lanterns' }, async ($: any, e: any) => {
    care($)
    const a = String(e.args ?? '').trim().toLowerCase()
    if (a === 'auto off' || a === 'auto on') {
      isAuto = a === 'auto on'
      await put($, 'auto', isAuto)
      $.ui.toast(isAuto ? 'The panel opens by itself in every session.' : 'The panel opens only when you type /lanterns.')
      return {}
    }
    if (a === 'strip on' || a === 'strip off') {
      isBand = a === 'strip on'
      await put($, 'band', isBand)
      $.ui.toast(isBand ? 'A narrow terminal shows a strip with every session above the prompt.' : 'No strip above the prompt. /lanterns opens the panel.')
      $.ui.invalidate('ui.render')
      return {}
    }
    if (a === 'detail on' || a === 'detail off') {
      isFine = a === 'detail on'
      await put($, 'fine', isFine)
      $.ui.toast(isFine ? 'Sessions are asked once for a finely cut step list.' : 'Sessions write their step lists as they like.')
      return {}
    }
    if (a === 'update on' || a === 'update off') {
      isUpdating = a === 'update on'
      await put($, 'updates', isUpdating)
      $.ui.toast(isUpdating ? 'New versions install themselves.' : 'New versions wait until you run the install line.')
      return {}
    }
    if (a === 'forget') {
      await put($, 'learned5', emptyLearned())
      learned = emptyLearned()
      $.ui.toast('Everything it had learned about your pace is gone.')
      return {}
    }
    if (a === 'check') {
      await copyReport($)
      return {}
    }
    demoSince = a === 'demo' ? await $.clock.now() : 0
    readAt = 0
    if (isTerm && (e.presentation?.columns ?? ROOMY) < ROOMY) await openFull($)
    else await show($)
    $.ui.invalidate('ui.render')
    return {}
  })
  // Alt+V in the orange or the purple box, as at the prompt: the newest picture of your clipboard goes beside the field.
  on('ui.focus', async ($: any, e: any, next: any) => { const at = /^(?:band-)?(add|first)-(.+)-[^-]+$/.exec(String(e.element ?? '')); fieldOf = at?.[2] ?? ''; isFirstField = at?.[1] === 'first'; return next(e) })
  on('ui.key', async ($: any, e: any, next: any) => {
    if (e.component === 'Prompt' || fieldOf === '' || String(e.key).toLowerCase() !== 'v' || !(e.alt || e.meta || e.ctrl)) return next(e)
    const b = [...(me ? [me] : []), ...beats].find(x => x.id === fieldOf)
    if (!b) return next(e)
    void pressPicture($, b, undefined, isFirstField).catch((err: unknown) => log($, 'picture: ' + String(err)))
    return {}
  })
  on('ui.close', async ($: any, e: any, next: any) => {
    care($)
    if (e.id === PANE && e.origin !== 'unload') {
      isShown = false
      await keep($)
    }
    return next(e)
  })

  // A terminal too narrow for the panel beside it, as one of several panes in a window: a strip above the prompt
  // says how every session stands, and opens the panel.
  on('ui.render', { component: 'AbovePrompt' }, async ($: any, e: any, next: any) => {
    if (!e.props.hasSurvey && !e.props.isCollapsed && offset >= AWAY && isShown && (await $.clock.now()) - hookAt < 60_000) {
      try {
        const line = topLine($.ui.resolve(e), look, e.props.bodyColumns ?? 60, { ...actsFor($), top: () => void $.ui.scroll({ to: 'start', in: PANE }).catch((err: unknown) => log($, 'scroll: ' + String(err))) }, e.surface === 'terminal')
        if (line) return line
      } catch (err) {
        log($, 'top line: ' + String(err))
      }
    }
    if (e.surface !== 'terminal' || !isTerm || !isBand || !isAuto || !isStarted || e.props.hasSurvey || e.props.isCollapsed) return next(e)
    try {
      const pane = ((await $.ui.panes().catch(() => [])) as { id: string; isPlaced?: boolean }[]).find(p => p.id === PANE)
      if (pane?.isPlaced === true || (e.viewport?.columns ?? 80) >= ROOMY) return next(e)
      const now = await $.clock.now()
      bandAt = now
      seenAt = 1
      if (demoSince === 0 && readAt === 0) await readBeats($).catch((err: unknown) => log($, 'read: ' + String(err)))
      drawnAt = Math.max(drawnAt, now)
      const tree = band($.ui.resolve(e), modelNow(now), e.props.bodyColumns ?? 60, e.props.maxRows ?? 8, { ...actsFor($), full: () => void openFull($).catch((err: unknown) => log($, String(err))) }, e.viewport?.rows)
      return tree ?? next(e)
    } catch (err) {
      log($, 'strip: ' + String(err))
      return next(e)
    }
  })

  // Its top goes out of sight, or comes back: the line above the prompt comes and goes with it, in that same moment.
  on('ui.scroll', async ($: any, e: any, next: any) => {
    const r = await next(e)
    if (e.component === 'Pane' && e.requestId === PANE) {
      const was = offset >= AWAY
      offset = Number(e.offset ?? offset)
      if (was !== offset >= AWAY) $.ui.invalidate('ui.render')
    }
    return r
  })
  on('ui.render', { component: 'Pane' }, async ($: any, e: any, next: any) => {
    care($)
    if (e.requestId !== PANE) return next(e)
    isShown = true
    renderedAt = drawnAt > 0 ? drawnAt : renderedAt
    seenAt = 1
    // The panel is never left empty: when the store is busy or anything else fails, the last drawing stays.
    try {
    // Drawn from memory alone: nothing here waits for the store or a file, which others may hold for seconds.
    if (demoSince === 0 && readAt === 0 && !looking) void readBeats($).then(() => $.ui.invalidate('ui.render'), (err: unknown) => log($, 'read: ' + String(err)))
    const now = await $.clock.now()
    const cols = e.props.bodyColumns ?? 50
    void askFace($, now, cols, String(e.props.placement)).catch((err: unknown) => log($, 'relay: ' + String(err)))
    site = { ui: e.surface === 'terminal' ? terminalUi($.ui.resolve(e)) : $.ui.resolve(e), cols, placement: e.props.placement }
    offset = Number(e.props.scroll?.offset ?? 0)
    drawn = compose($, now)
    drawnSig = sigOf(drawn)
    drawnAsks = askSig()
    hookAt = now
    } catch (err) {
      if (drawn === undefined) throw err
    }
    // A drawing that lost cards for a moment is not shown: the panel would shrink, and the view would jump to the top.
    const kept = still(heldDraw, drawn, await $.clock.now(), `${open}|${archiving.size}|${sweeping ? 1 : 0}|${demoSince}|${e.props.bodyColumns ?? 50}|${undo?.at ?? 0}|${nav.pressedAt}|${nav.find}|${nav.findNo}|${JSON.stringify(moves.view)}|${moves.n}`)
    heldDraw = kept.held
    // An older drawing stands for now: the new one is still to come.
    if (kept.draw !== drawn) drawnSig = ''
    return kept.draw
  })
}
