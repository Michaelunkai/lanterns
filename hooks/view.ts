// What the panel shows. Takes plain data, returns a tree; every press is handed in.
import { droppedLine } from './pace'
import { reading, working, type Beat } from './beat'
import { isOpenDemand, type Demand } from './demand'
import { leftOf, type Due, type Left } from './due'
import { record, type Learned } from './estimate'
import { figure, gauge, glyph, segments, SHAPES, SPIRITS, unlit, type Look, type Mood } from './figures'
import { GROUP_NAME, GROUPS, groupOf, isHit, isWaiting, kidsOf, rootsOf, settle, waitsFor, type Group, type Run } from './groups'
import { engineWords, kidRows, sumUp, type Kid } from './kids'
import { breadth, lined } from './letters'
import type { Line, LinePress } from './line'
import { runLines, type RunLine } from './lines'
import { lineBox, waitWords } from './lineview'
import { sumLine } from './ledger'
import { percentOf } from './percent'
import type { Pic } from './pictures'
import { race } from './race'
import { LANE, lane, longestFor, PURPLE, purpleBox, aheadOf, barOf, GOLD, MOST_ROWS, orangeBox, SIGN, stepList, sprite, stepBar } from './term'
import { cardText } from './cardtext'
import { isUnfolded, newNav, type Nav, type NavActs } from './nav'
import { lineOf, MANY, shareOf } from './rows'
import { around, chaptersOf, countWord, strip, tally, totalsOf, whereOf, type Chapter, type Row } from './stepsview'
/** The panel's own polls of the app, which a session still on older panel code records as its actions. */
const OWN_POLL = /^Using ccd session mgmt: (get session|list sessions)$/
import { exactName, menu } from './dial'
import { isSame, levelName, modelLabel, type Choice } from './models'
import type { Ask, Order } from './pause'
import type { Need, Reply } from './needs'
import { STALE, staleOf } from './roster'
import { oldWords, staleFor, trustBox } from './trust'
import { ROW, spare, tall } from './tall'
import { spentCard, spentTop } from './spent'
import { trailBox } from './trail'
import { dayBox, type Done } from './daylog'
import { arrange, type Move, type Moves } from './moves'
import { moreBox, news, toolRow, topRow } from './moveview'
import { brief, clock, clockBy, left, span, ticking } from './words'
import type { Crew, CrewPress } from './agents'
import { atWork, crewBar, crewCount, LIVE_RED, liveWords, runningOf } from './agentsview'

export type Model = {
  now: number
  beats: Beat[]
  /** The last thing you typed for each session: a field is empty again after it, and only then. */
  lastTyped?: Map<string, string>
  /** What you last asked of each session: pause or run. */
  orders: Map<string, Order>
  asks: Map<string, Ask>
  /** A button for all sessions that has been pressed once and waits for the second press. */
  armed: string
  note?: { text: string; isBad: boolean }
  learned: Learned
  /** Your plan's limits, each as last heard from the server. */
  limits: { kind: string; pct: number; resets?: number; at: number }[]
  /** Sessions that finished today. */
  day?: Done[]
  /** What each session that has stopped needs from you, answers under way, and picks half made. */
  needs: Map<string, Need[]>
  sent: Set<string>
  picks: Map<string, Record<string, string[]>>
  /** Cards whose session is being archived now. */
  archiving: Set<string>
  /** How many sessions the button at the top would archive. */
  idle: number
  sweeping?: { done: number; of: number }
  undo?: { n: number; title: string }
  demands: Map<string, Demand[]>
  /** Demands that could not even be saved, with their words. */
  unsaved: { sid: string; text: string; why: string; isFirst?: boolean }[]
  version: string
  /** A version that stands on the disk but has not loaded in this session. */
  newer: string
  isUpdating: boolean
  /** What arrived with this version, until you have seen it. */
  news: string
  updated?: { v: string; at: number; isBack?: boolean; why?: string }
  /** How the last look for a new version went. */
  looking?: { at?: number; fails: number; err?: string; state?: string; to?: string; isOut: boolean }
  /** Parts whose last try on this computer failed, with the reason. */
  broken: string[]
  /** What planning has used so far, as reported by the model. */
  plans?: { n: number; in: number; out: number }
  /** Why a Resume just pressed has not happened, by card. */
  unresumed?: Map<string, string>
  /** Demands whose session has gone. */
  lost: { id: string; d: Demand; isThere?: boolean }[]
  /** What each session could change to. */
  choices: (b: { model?: string }) => Choice[]
  levels: (id: string | undefined) => string[]
  forAll?: { what: 'model' | 'effort'; value: string; ids: string[]; no: Map<string, string> }
  /** Sessions are asked for finely cut step lists. */
  isFine: boolean
  look: Look
  open: string
  self: string
  /** The session this panel stands in, also when it has finished and has no card: its name always stands on top. */
  own?: Beat
  isDemo: boolean
  canOpen: boolean
  /** Sessions go on by themselves until their steps are done, and what that has cost so far. */
  keeping: { isOn: boolean; cost?: { n: number; fresh: number; cached: number } }
  /** The queue: how many run at once, who runs and who waits. */
  line?: Line
  /** What became of bringing back sessions that had closed. */
  revivals: Map<string, { n: number; no?: string }>
  /** What you have folded, opened and searched for. */
  nav?: Nav
  /** Helper runs inside living sessions. */
  runs?: Run[]
  /** Pictures that wait beside the field of a session, and a word about the last try. */
  pics?: Map<string, { has: Pic[]; said?: string; /** Pasted into the purple box, so that is where they show. */ isFirst?: boolean }>
  /** How many sub-agents you allow, for all sessions and for each. */
  crew?: { all?: Crew; own: Map<string, Crew> }
  /** Your choice of cards, what "More" shows, and what the last presses did. */
  moves: Moves
}
export type Acts = NavActs & {
  /** Takes a picture off again from what you send this session next. Alt+V in its box puts one there. */
  picture?: (b: Beat, off: number) => void
  /** More or fewer sub-agents, or none at once. No session: all of them. */
  crew?: (b: Beat | undefined, list: Beat[], p: CrewPress) => void
  toggle: (id: string) => void
  jump: (b: { lid?: string; title: string }) => void
  add: (b: Beat, text: string, isFirst?: boolean) => void
  drop: (id: string, demand: string) => void
  again: (demand: string) => void
  /** Done with words that could not be saved. */
  keep: (text: string) => void
  copy: (text: string) => void
  change: (list: Beat[], what: 'model' | 'effort', value: string, isAll: boolean) => void
  fine: () => void
  /** Sets one going again that stands still. */
  go: (b: Beat) => void
  keepOn: () => void
  updates: () => void
  seen: () => void
  look: () => void
  leaveDemo: () => void
  check: () => void
  lookNow: () => void
  line: (p: LinePress) => void
  hold: (list: Beat[]) => void
  run: (list: Beat[]) => void
  handoff: (b: Beat) => void
  /** Your answer to one ask. Nothing but a press or what you type gets here. */
  answer: (b: Beat, n: Need, reply: Omit<Reply, 'at'>) => void
  pick: (n: Need, q: string, label: string, isMany: boolean) => void
  archive: (b: Beat) => void
  /** Archives every session in which nothing runs. */
  sweep: () => void
  /** Hides every finished step on every card, and numbers the rest from one. */
  clean: () => void
  undo: () => void
  /** Everything in moves.ts. */
  move: (p: Move) => void
  all: (cmd: string) => unknown
}

export const INK = {
  dark: { page: '#10121C', card: '#1A1D2B', lift: '#232739', line: '#2C3147', text: '#F3F4FB', soft: '#B4BAD2', faint: '#8A91AE', ask: '#FFC24D', askCard: '#2C2417', askLine: '#6B5222', ok: '#5BDDA2', slow: '#FF9E78', hold: '#AAB5FF', holdCard: '#1B1F3A', holdLine: '#3A4380' },
  light: { page: '#F4F5FA', card: '#FFFFFF', lift: '#ECEEF6', line: '#DCDFEB', text: '#1B1E2C', soft: '#4C5269', faint: '#676D85', ask: '#8A5300', askCard: '#FFF5DF', askLine: '#F0CD85', ok: '#0E7A4B', slow: '#B4441B', hold: '#3F4DB8', holdCard: '#EEF0FF', holdLine: '#C3CAF7' },
}
/** A spirit's colour, readable as text on a light card too. */
const tint = (k: number, look: Look) => (look === 'dark' ? SPIRITS[k]!.b : SPIRITS[k]!.c)

/**
 * The minutes a card shows, made to add up: the total is the running step and the coming ones, to the minute.
 * Rounding runs from the last step to the first, so the coming steps keep their figure while the running one counts down.
 */
export function agree(time: Left, steps: Beat['steps'], more: { key: string; ms: number }[]): { total: number; now: number; of: Map<string, number> } {
  const M = 60_000
  const of = new Map<string, number>()
  const now = steps.find(s => s.status === 'now')
  const list = [...steps.filter(s => s !== now && time.steps[s.id] !== undefined).map(s => ({ key: String(s.id), ms: time.steps[s.id]! })), ...more]
  let sum = 0, shown = 0
  for (const x of [...list].reverse()) {
    sum += x.ms
    const at = Math.round(sum / M)
    of.set(x.key, (at - shown) * M)
    shown = at
  }
  const total = Math.max(shown * M, Math.round((sum + Math.max(0, time.total - sum)) / M) * M)
  // What the whole list has to spare is not the running step's: a step of a minute never says half an hour.
  const rest = total - shown * M, own = now ? time.steps[now.id] : undefined
  const mine = own !== undefined && list.length > 0 && rest > own + 1.5 * M ? Math.max(1, Math.ceil(own / M)) * M : rest
  if (now) of.set(String(now.id), mine)
  return { total: total === 0 ? Math.min(time.total, 40_000) : total, now: mine, of }
}

type Seen = { /** Everything it started. */ kids: Kid[]; b: Beat; mood: Mood; due?: Due; time?: Left; press: Press; kind: number; pct: number; done: number; total: number; isGone: boolean }

/** What the left button of a card does now: pause it, resume it, or wait for one of those. Every card has one. */
export type Press = 'pause' | 'run' | 'pausing' | 'resuming'
export function pressOf(b: Beat, now: number, order: Order | undefined): Press {
  const isGone = now - b.at > STALE
  // Fresh orders show at once; the session's own word decides after that.
  if (order?.want === 'run' && ((b.hold && b.hold.by !== 'line') || b.isCut) && now - order.at < 20_000) return 'resuming'
  if (order?.want === 'pause' && !b.hold && !isGone) return 'pausing'
  if (b.hold) return b.hold.isStopped || isGone ? 'run' : 'pausing'
  return b.isCut || (isGone && b.isMid) ? 'run' : 'pause'
}

export function moodOf(b: Beat, now: number): { mood: Mood; isGone: boolean } {
  const isGone = now - b.at > STALE
  if (b.state === 'hold') return { mood: 'hold', isGone }
  if (b.state === 'done') return { mood: 'done', isGone }
  if (isGone) return { mood: 'rest', isGone }
  if (b.state === 'ask') return { mood: 'ask', isGone }
  if (b.state === 'rest' && b.next) return { mood: b.next.at - now < 10_000 ? 'work' : 'plain', isGone }
  if (b.state === 'rest') return { mood: isWaiting(b) ? 'plain' : 'rest', isGone }
  // Silence is no fault: a long command or a long thought says nothing for a while.
  return { mood: 'work', isGone }
}

/** What the top of the panel said and could do when it was last drawn: the line that stands for it while it is scrolled away. */
export const heading: { now?: { text: string; sub: string; asks: number; hold: Beat[]; run: Beat[]; nHold: number; nRun: number } } = {}

/** Gives each session its own spirit, and never the same one twice while there are enough. */
export function assign(beats: Beat[]): Map<string, number> {
  const out = new Map<string, number>()
  const used = new Set<number>()
  const inOrder = [...beats].sort((x, y) => x.startedAt - y.startedAt || (x.id < y.id ? -1 : 1))
  // A colour once chosen stays. Two that chose the same one in the same moment: the older keeps it.
  for (const b of inOrder) if (b.hue !== undefined && b.hue >= 0 && b.hue < SPIRITS.length && !used.has(b.hue)) { used.add(b.hue); out.set(b.id, b.hue) }
  for (const b of inOrder) {
    if (out.has(b.id)) continue
    let k = [...b.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % SHAPES
    if (used.size >= SPIRITS.length) used.clear()
    // Eight first, as far apart as can be; the eight more colours only once those are taken.
    for (let i = 0; i < SHAPES && used.has(k); i++) k = (k + 1) % SHAPES
    while (used.has(k)) k = (k + 1) % SPIRITS.length
    used.add(k)
    out.set(b.id, k)
  }
  return out
}

const BOX = new Set('key,hover,position,top,left,right,bottom,anchor,flexDirection,flexGrow,flexShrink,flexWrap,alignItems,alignSelf,justifyContent,gap,columnGap,rowGap,width,height,minWidth,minHeight,margin,marginX,marginY,marginTop,marginBottom,marginLeft,marginRight,padding,paddingX,paddingY,paddingTop,paddingBottom,paddingLeft,paddingRight,borderStyle,borderColor,borderDimColor,backgroundColor,overflow,overflowX,overflowY,display,mono,blur,children'.split(','))

/** A record without the panel's own polls, so no card ever shows them as what a session does. */
function sansPolls(b: Beat): Beat {
  const doing = b.doing && OWN_POLL.test(b.doing.what) ? undefined : b.doing
  const list = b.acts?.list.filter(y => !OWN_POLL.test(y.what))
  if (!b.acts || !list || list.length === b.acts.list.length) return doing === b.doing ? b : { ...b, doing }
  return { ...b, doing, acts: { ...b.acts, list, n: Math.max(list.length, b.acts.n - (b.acts.list.length - list.length)) } }
}
export function draw(ui: any, m: Model, columns: number, placement: string, acts: Acts): any {
  m = { ...m, beats: m.beats.map(sansPolls) }
  const { Text, Button, Svg, Input, Select } = ui
  // The app refuses a whole panel for one prop it does not know, and the panel then stays empty. So a Box
  // only ever gets the props the app takes; anything else is left out here.
  const Box = (p: Record<string, unknown>) => { const q: Record<string, unknown> = {}; for (const k of Object.keys(p)) if (BOX.has(k)) q[k] = p[k]; return ui.Box(q) }
  const canPick = typeof Select === 'function'
  const c = INK[m.look]
  const canSvg = typeof Svg === 'function'
  // A terminal: no pictures, and every row counts.
  const isTerm = ui.isTerminal === true
  if (isTerm) ui.look = m.look
  const px = Math.max(260, Math.min(2000, Math.round(columns * 8)))
  const isNarrow = columns < 44
  // A wide panel stands the steps beside the live output, in larger letters, instead of long empty rows.
  const isWide = columns >= 92
  // Every text is drawn large: the smallest on a wide panel is a heading, on a narrow one the body size.
  // On a very wide panel every text is drawn at the app's largest size; what matters less is told apart by colour and weight.
  const isHuge = columns >= 150
  const UP: Record<string, string> = isHuge ? { caption: 'title', footnote: 'title', body: 'title', heading: 'title', title: 'title' } : isWide ? { caption: 'heading', footnote: 'heading', body: 'title', heading: 'title', title: 'title' } : { caption: 'body', footnote: 'body', body: 'heading', heading: 'title', title: 'title' }
  const PRESS = isWide ? 'title' : 'heading'
  const N = (text: string, { room: _, ...p }: Record<string, unknown> = {}) => Text({ color: c.soft, ...p, size: UP[String(p.size ?? 'footnote')], children: [text] })
  const { L, breadthOf, isDrawn, size: letter } = cardText({ Svg: canSvg ? Svg : undefined, T: N, c, columns })
  // On a very wide panel no text is left at the app's own size. A text that shares its line leaves room for a button.
  const T = (text: string, p: Record<string, unknown> = {}) => (isDrawn ? L(text, { room: columns * 8 - 80 - 11 * letter, ...p }) : N(text, p))
  const press_ = (text: string, color: string, weight: string, isSmall = false) => (isDrawn ? L(text, { color, weight, mid: true }) : Text({ color, size: isSmall ? 'heading' : PRESS, weight, wrap: 'truncate-end', children: [text] }))
  const mark = isDrawn ? Math.round(letter * 0.85) : 15
    const row = (children: any[], p: Record<string, unknown> = {}) => Box({ flexDirection: 'row', columnGap: 'sm', alignItems: 'center', ...p, children: children.filter(Boolean) })
  const col = (children: any[], p: Record<string, unknown> = {}) => Box({ flexDirection: 'column', ...p, children: children.filter(Boolean) })
  const empty = (h: number) => canSvg && h > 0 && Svg({ source: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 ${h}" width="8" height="${h}"></svg>`, alt: '', width: 8, height: h })
  /** A part that keeps the room it once had, so nothing below it ever moves by itself. */
  const roomy = (key: string, x: any, ahead = 0) => {
    // A terminal keeps its place by rows, and has none to leave empty.
    if (isTerm) return x
    const h = x ? tall(x) : 0, { left, cut } = spare(nav.rooms, `${key}|${columns}`, h, m.now, ahead)
    if (cut === 0) return false
    return (x || left > 0) && Box({ key: 'room-' + key, flexDirection: 'column', ...(cut ? { height: cut / ROW, overflow: 'hidden' } : {}), children: [x, empty(left)].filter(Boolean) })
  }
  const pill = (key: string, label: string, onPress: () => void, isMain = false, more: Record<string, unknown> = {}) =>
    Button({
      key, label, plain: true, onPress, ...more,
      children: [Box({ flexDirection: 'row', justifyContent: 'center', backgroundColor: isMain ? c.ask : c.lift, borderStyle: 'round', borderColor: isMain ? c.ask : c.line, paddingX: 'md', paddingY: 'xs', children: [press_(label, isMain ? (m.look === 'dark' ? '#2B1A00' : '#FFFFFF') : c.text, isMain ? 'bold' : 'medium')] })],
    })

  const kinds = assign(m.own && !m.beats.some(b => b.id === m.own!.id) ? [...m.beats, m.own] : m.beats)
  const nav = m.nav ?? newNav()
  const everyone: Seen[] = m.beats.map(b => {
    const { mood, isGone } = moodOf(b, m.now)
    const due = mood === 'done' || mood === 'rest' ? undefined : b.due
    const time = due && leftOf(due, reading(b, m.now))
    const live = b.steps.filter(s => s.status !== 'skip')
    const done = live.filter(s => s.status === 'done').length
    const now = live.find(s => s.status === 'now')
    const ahead = now ? time?.steps[now.id] : undefined
    const spent = now ? Math.max(0, working(b, m.now) - (now.a ?? 0)) : 0
    const part = ahead === undefined ? 0 : Math.min(0.97, spent / Math.max(1, spent + ahead))
    return { kids: [], b, mood, isGone, due, time, press: pressOf(b, m.now, m.orders.get(b.id)), kind: kinds.get(b.id)!, done, total: live.length, pct: percentOf(b, due, time, m.now) ?? (live.length ? (done + part * (now ? 1 : 0)) / live.length : 0) }
  })
  // What a session started stands under it and is no session of its own in any count.
  const roots = rootsOf(m.beats)
  const seen = everyone.filter(s => !roots.has(s.b.id))
  const childrenOf = (id: string) => everyone.filter(s => roots.get(s.b.id) === id).sort((x, y) => x.b.startedAt - y.b.startedAt || (x.b.id < y.b.id ? -1 : 1))
  // A session that stands still until you press something needs you as much as one that asks.
  const isStuck = (b: Beat) => b.go?.no !== undefined || m.revivals.get(b.id)?.no !== undefined
  // One fixed order, by when each was first seen: cards that changed places as their minutes moved made the panel jump under the pointer.
  // It goes by the app's id: a session first known from the app alone keeps its place once its own record is there.
  const spotId = (s: Seen) => s.b.lid ?? s.b.id
  const spots = settle(nav.places, seen.map(s => ({ id: spotId(s), startedAt: s.b.startedAt, group: childrenOf(s.b.id).some(x => x.mood === 'ask') ? 'ask' as const : groupOf(s.mood, isStuck(s.b)) })), m.now, nav.pressedAt)
  // In the few rows of a terminal the ones at rest stand behind those with something going on.
  const isStill = (s: Seen) => isTerm && (s.mood === 'rest' || s.mood === 'done') ? 1 : 0
  seen.sort((x, y) => isStill(x) - isStill(y) || spots.get(spotId(x))!.place - spots.get(spotId(y))!.place)

  const busy = seen.filter(s => s.mood === 'work' || s.mood === 'ask')
  // In a terminal every step of every session has its row: how long its text may be so that the app draws all of them.
  let room_: number | undefined
  // Rows are shared out the same way: a short list leaves its share to a long one.
  let rows_: number | undefined
  const rowRoom = () => (rows_ ??= longestFor(everyone.map(s => s.b.steps.length), MOST_ROWS, 0))
  const textRoom = () => (room_ ??= longestFor(everyone.flatMap(s => s.b.steps.map(x => (nav.cards.has(s.b.id) ? x.text.length : Math.min(columns, x.text.length))))))
  // Only a clock that runs has a finish time: one that waits for you or is paused stands still.
  // Added demands as rows of their own.
  const addedOf = (b: Beat, due: Seen['due'], time: Seen['time']) => {
    // What you added stands among the steps from the first moment: planned, or as the one step it is so far.
    const open = (m.demands.get(b.id) ?? []).filter(d => isOpenDemand(d) && d.ms > 0 && !due?.took?.includes(d.id))
    // The ones for the front of the line stand before the others, the newest of them on top.
    return [...open.filter(d => d.isFirst).reverse(), ...open.filter(d => !d.isFirst)].flatMap(d => {
      const a = time?.adds[d.id], isFirst = d.isFirst === true
      return d.steps ? d.steps.map((x, i) => ({ key: `a-${d.id}-${i}`, text: x.text, ms: a?.steps[i] ?? x.ms, isFirst })) : [{ key: `a-${d.id}`, text: d.text.trim().replace(/\s+/g, ' ').slice(0, 300), ms: a?.ms ?? d.ms, isFirst }]
    })
  }
  // They run side by side, so all is done when the last of them is: also one that another session started, and each with
  // the very minutes its own card shows, what you added to it included.
  const timed = everyone.filter(s => s.time && !s.isGone && (s.mood === 'work' || s.mood === 'plain'))
  const shownBy = new Map(timed.map(s => [s.b.id, s.time!.total <= 0 ? 0 : agree(s.time!, s.b.steps, addedOf(s.b, s.due, s.time)).total]))
  const last = timed.length ? Math.max(...shownBy.values()) : undefined
  /** The same to the second: every finish on the panel is told from it, so none is a minute off the other. */
  const lastExact = Math.max(0, ...timed.map(s => s.time!.total))
  // One whose present step outlasts its time stands still at the least that is left. One that works and has no time yet may take longer than all.
  const isLeast = timed.some(s => s.time!.isHeld) || everyone.some(s => s.mood === 'work' && !s.isGone && !s.time)
  const asks = seen.filter(s => s.mood === 'ask').length
  const works = busy.length - asks, waiting = seen.filter(s => s.mood === 'plain').length
  // One the queue holds is not paused by you: Resume all leaves it in the row, Pause all takes it along.
  const isLined = (b: Beat) => b.hold?.by === 'line' && m.line?.isOn === true
  const spot = (b: Beat) => (m.line?.list ?? []).filter(p => p.state === 'wait').findIndex(p => p.id === b.id) + 1
  const helds = seen.filter(s => s.mood === 'hold' && !isLined(s.b)).length
  const toHold = (l: Seen[]) => l.filter(s => (s.press === 'pause' && !s.b.isNew) || (s.press === 'run' && isLined(s.b))).map(s => s.b)
  const toRun = (l: Seen[]) => l.filter(s => s.press === 'run' && !isLined(s.b)).map(s => s.b)
  const canHold = toHold(seen), canRun = toRun(seen)
  // The buttons count sessions alone, and take along what those sessions started.
  const allHold = toHold(everyone), allRun = toRun(everyone)

  // ---- the small form of a minimized pane ----
  if (placement === 'widget') {
    return Box({
      flexDirection: 'column', backgroundColor: c.page, padding: 'sm', rowGap: 'xs',
      children: [
        row(seen.slice(0, 5).map(s => (canSvg ? Svg({ source: figure(s.kind, s.mood, s.pct, m.look, 34), alt: s.b.title, width: 34, height: 34 }) : T('●', { color: tint(s.kind, m.look) }))), { columnGap: 'xs' }),
        T(asks ? `${asks} ${asks === 1 ? 'needs' : 'need'} you` : last !== undefined ? (last <= 0 ? 'Finishing now' : `All done in ${left(last)}`) : works ? `${works} working` : 'All quiet', { color: asks ? c.ask : c.text, size: 'footnote', weight: 'semibold' }),
      ],
    })
  }

  // ---- top ----
  const askLeft = seen.filter(s => s.mood === 'ask' && s.time && s.time.total > 0).reduce((n, s) => Math.max(n, s.time!.total), 0)
  const headline =
    last !== undefined ? (last <= 0 ? 'Finishing now' : `${isNarrow ? 'Done' : 'All done'} ${isLeast ? 'after' : 'around'} ${clockBy(m.now + lastExact, m.now)}`)
    : asks ? 'Waiting for you'
    : busy.length ? `${busy.length} ${busy.length === 1 ? 'session' : 'sessions'} at work`
    : helds ? `${helds} ${helds === 1 ? 'session' : 'sessions'} paused`
    : seen.length ? 'Only background work' : 'Nothing is running'
  const sub = last !== undefined
    ? [last > 0 ? `${isLeast ? 'at least' : 'in'} ${left(last)}` : 'the last words', asks ? `${asks} more after you answer` : '', helds ? `${helds} paused` : ''].filter(Boolean).join(', ')
    : asks ? (askLeft > 0 ? `${left(askLeft)} of work left once you answer` : 'It goes on once you answer')
    : busy.length ? 'Timing it now'
    : helds ? 'Nothing runs until you press Resume' : seen.length ? 'No session is on a reply right now' : 'A session shows here while it works, waits for you or is paused'
  const isMany = seen.length >= MANY
  // With groups below, each of these leads to its own.
  const chip = (text: string, color: string, g: Group) => {
    const face = [row([T('●', { color, size: 'caption' }), T(text, { color: c.soft, size: 'footnote' })], { columnGap: 'xs' })]
    return isMany ? Button({ key: `to-${g}`, label: `Go to: ${GROUP_NAME[g]}`, plain: true, onPress: () => { acts.fold('g:' + g, true); acts.show('grp-' + g) }, children: face }) : face[0]
  }
  // Every session by its name in its own colour, your own first; a press leads to its card.
  // Of its own session a panel says so, and how it stands: also once that one is over and has no card any more.
  const away = m.own && !m.beats.some(b => b.id === m.own!.id) ? m.own : undefined
  const awayAs = away && (away.handoff?.state === 'done' ? 'handed off' : away.hold ? 'paused' : away.steps.length > 0 && away.steps.every(s => s.status === 'done' || s.status === 'skip') ? 'finished' : away.isNew ? 'new' : 'at rest')
  const ownName = away && Box({ key: `name-${away.id}`, flexShrink: 0, children: [T(`${away.title.length > 28 ? away.title.slice(0, 27) + '…' : away.title} · here, ${awayAs}`, { color: tint(kinds.get(away.id)!, m.look), weight: 'bold', size: 'footnote' })] })
  const nameRow = (seen.length > 0 || ownName) && Box({ key: 'names', flexDirection: 'row', flexWrap: 'wrap', justifyContent: isNarrow ? 'flex-start' : 'flex-end', columnGap: isTerm ? 2 : 'md', ...(isNarrow ? {} : { flexShrink: 1, minWidth: 0, width: '45%' }), children: [ownName, ...[...seen].sort((x, y) => Number(y.b.id === m.self) - Number(x.b.id === m.self)).map(s =>
    Box({ key: `name-${s.b.id}`, flexShrink: 0, children: [Button({ key: `nm-${s.b.id}`, label: `Show the card of ${s.b.title}`, plain: true, onPress: () => showCard(s.b), children: [T((s.b.title.length > 28 ? s.b.title.slice(0, 27) + '…' : s.b.title) + (s.b.id === m.self ? ' · here' : ''), { color: tint(s.kind, m.look), weight: 'bold', size: 'footnote' })] })] }))].filter(Boolean) })
  const top = row(
    [
      // With room for it, all of this stands in one line, and the sessions begin higher up.
      (isDrawn || isTerm ? row : col)([
        T(headline, { color: c.text, size: 'heading', weight: 'bold', tabular: true }),
        T(sub, { size: 'footnote', tabular: true }),
        row([asks > 0 && chip(`${asks} ${asks === 1 ? 'needs' : 'need'} you`, '#FFB224', 'ask'), works > 0 && chip(`${works} working`, SPIRITS[0]!.b, 'work'), waiting > 0 && chip(`${waiting} waiting on a job`, '#6FE3E1', 'wait'), helds > 0 && chip(`${helds} paused`, '#8C9BFF', 'hold')], { columnGap: 'md', ...(isDrawn || isTerm ? {} : { flexWrap: 'wrap', marginTop: 'xs' }) }),
      ], { flexGrow: 1, flexShrink: 1, ...(isDrawn ? { columnGap: 'lg' } : isTerm ? { columnGap: 2, flexWrap: 'wrap' } : {}) }),
      !isNarrow && nameRow,
    ],
    { alignItems: 'flex-start' },
  )

  // ---- one button for all ----
  const big = (key: string, kind: 'pause' | 'run', label: string, onPress: () => void) => {
    const ink = kind === 'run' ? '#06331F' : '#10164A'
    return Button({
      key, label, plain: true, onPress,
      children: [Box({ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', columnGap: 'sm', backgroundColor: kind === 'run' ? '#4FDDA0' : '#A3B0FF', borderStyle: 'round', borderColor: kind === 'run' ? '#7CF0BE' : '#C3CCFF', paddingX: 'lg', paddingY: 'sm', children: [isTerm && N(SIGN[kind]!, { color: ink, weight: 'bold' }), canSvg && Svg({ source: glyph(kind, ink), alt: '', width: isDrawn ? letter : 18, height: isDrawn ? letter : 18 }), L(label, { mid: true, color: ink, size: 'body', weight: 'bold' })].filter(Boolean) })],
    })
  }
  // Both stand there whenever each has something to act on: one running session is enough for Pause all, one paused for Resume all.
  const holdAll = allHold.length > 0 ? big('all', 'pause', canHold.length > 1 ? `Pause all ${canHold.length}${isTerm ? ' sessions' : ''}` : 'Pause all', () => acts.hold(allHold)) : undefined
  const runAll = allRun.length > 0 ? big(holdAll ? 'resume-all' : 'all', 'run', canRun.length > 1 ? `Resume all ${canRun.length}${isTerm ? ' sessions' : ''}` : 'Resume all', () => acts.run(allRun)) : undefined
  heading.now = m.isDemo || seen.length === 0 ? undefined : { text: headline, sub, asks, hold: allHold, run: allRun, nHold: canHold.length, nRun: canRun.length }
  const half = (x: any) => Box({ flexGrow: 1, flexShrink: 1, width: '50%', minWidth: 0, flexDirection: 'column', children: [x] })
  const allButton = holdAll && runAll ? Box({ flexDirection: isNarrow ? 'column' : 'row', columnGap: 'sm', rowGap: 'sm', children: isNarrow ? [holdAll, runAll] : [half(holdAll), half(runAll)] }) : holdAll ?? runAll

  const wideBox = (key: string, label: string, text: string, press: (() => void) | undefined) =>
    Button({ key, label, plain: true, onPress: press ?? (() => {}), children: [
      Box({ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', columnGap: 'sm', backgroundColor: c.lift, borderStyle: 'round', borderColor: c.line, paddingX: 'md', paddingY: isDrawn ? 'sm' : 'xs', children: [isTerm && N(SIGN.box!, { color: press ? (m.look === 'dark' ? '#FFB08A' : '#A8481C') : c.faint }), canSvg && Svg({ source: glyph('box', press ? (m.look === 'dark' ? '#FFB08A' : '#A8481C') : c.faint), alt: '', width: mark, height: mark }), press_(text, press ? c.text : c.faint, 'semibold')].filter(Boolean) }),
    ] })

  /** What ends work takes two presses on the same button: a stray click, or a row that moved under the pointer, stops nothing. */
  const isSure = (key: string) => nav.sure?.key === key && m.now - nav.sure.at < 8000
  const surely = (key: string, act: () => unknown) => () => { if (isSure(key)) { acts.sure(undefined, 0); return act() } acts.sure(key, m.now) }
  // Your own commands for every session. handall runs at once; alloff, which stops them all, is asked for twice.
  const wide = (cmd: string, kind: 'hand' | 'off', color: string) => {
    const isArmed = m.armed === cmd, isAsked = cmd === 'alloff' && !isArmed && isSure('all-alloff')
    const ink = isArmed ? '#2B1A00' : color
    return Box({ ...(isTerm ? { flexShrink: 0 } : { flexGrow: 1, flexShrink: 1, minWidth: 0 }), flexDirection: 'column', children: [Button({
      key: 'all-' + cmd, label: isArmed ? `Your /${cmd} command is running` : cmd === 'handall' ? 'handall: runs your /handall command, the app may ask you to allow its starts' : `${cmd}: runs your /${cmd} command`, plain: true, onPress: cmd === 'alloff' ? surely('all-alloff', () => acts.all(cmd)) : () => acts.all(cmd),
      children: [Box({ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', columnGap: 'sm', backgroundColor: isArmed ? '#FFC24D' : c.lift, borderStyle: 'round', borderColor: isArmed ? '#FFD98C' : c.line, paddingX: 'md', paddingY: isDrawn ? 'sm' : 'xs', children: [isTerm && N(SIGN[kind]!, { color: ink }), canSvg && Svg({ source: glyph(kind, ink), alt: '', width: mark, height: mark }), press_(isArmed ? (isNarrow ? 'Running' : `${cmd}: running`) : isAsked ? (isNarrow ? 'Sure?' : 'Stop all? Press again') : cmd, isArmed ? ink : c.text, 'semibold')].filter(Boolean) })],
    })] })
  }
  // ---- model and effort ----
  /** Rows of buttons with a name before each, in a terminal: the same places on the panel and on every card. */
  const laneIn = (width: number) => (name: string, buttons: any[], cell = 0) => lane({ Box, T: N, c, columns: width }, name, buttons, cell)
  const pick = (key: string, options: { value: string; label: string }[], value: string, onSelect: (v: string) => void) => menu(ui, pill, key, { options, value }, nav.menu === key, () => acts.menu(key), onSelect, t => T(t, { size: 'footnote', color: c.faint }), c.line)
  /** Model and effort side by side, each a dropdown with its name before it. In a narrow panel one under the other. */
  const engineRow = (width: number, model: any, effort: any) => {
    const named = (name: string, x: any, room?: number) => Box({ flexDirection: 'row', columnGap: isTerm ? 0 : 'sm', alignItems: isTerm ? undefined : 'flex-start', flexShrink: 0, ...(room ? { width: room } : {}), children: [Box({ width: isTerm ? LANE : LANE + 2, flexShrink: 0, ...(isTerm ? {} : { paddingY: 'xs' }), children: [isTerm ? N(name, { color: c.soft }) : T(name, { size: 'footnote', color: c.soft, weight: 'semibold' })] }), x] })
    return width < 58 ? col([named('Model', model), named('Effort', effort)], { rowGap: isTerm ? 0 : 'xs' }) : Box({ flexDirection: 'row', columnGap: isTerm ? 0 : 'md', alignItems: 'flex-start', children: [named('Model', model, isTerm ? LANE + 27 : LANE + 24), named('Effort', effort)] })
  }
  const alive = everyone.map(s => s.b)
  const wants = (b: Beat, what: 'model' | 'effort') => (b.want?.no ? undefined : b.want?.[what]) ?? b[what]
  const shared = (what: 'model' | 'effort') => {
    const v = alive.map(b => wants(b, what))
    return v.length && v[0] !== undefined && v.every(x => (what === 'model' ? isSame(x, v[0]) : x === v[0])) ? v[0] : undefined
  }
  const choose = (what: 'model' | 'effort', b: Beat | undefined, value: string | undefined): { options: { value: string; label: string }[]; value: string } => {
    const list = what === 'model'
      ? m.choices(b ?? {}).map(c => ({ value: c.id, label: c.label }))
      : (b ? m.levels(wants(b, 'model')) : ['low', 'medium', 'high', 'xhigh', 'max'].filter(l => alive.some(x => m.levels(wants(x, 'model')).includes(l)))).map(l => ({ value: l, label: levelName(l) }))
    const hit = value === undefined ? undefined : list.find(o => (what === 'model' ? isSame(o.value, value) : o.value === value))
    // The model in use is named exactly, also where the app's list only says the newest of its family.
    if (hit) return { options: what === 'model' && value !== undefined ? list.map(o => (o === hit ? { ...o, label: exactName(value, o.label) } : o)) : list, value: hit.value }
    // What is not known is called that, never guessed.
    const none = b ? (what === 'effort' && list.length === 0 && b.model ? 'No effort setting' : value !== undefined ? (what === 'model' ? modelLabel(value) : levelName(value)) : `Unknown ${what}`) : value === undefined ? (what === 'model' ? 'Mixed models' : 'Mixed effort') : what === 'model' ? modelLabel(value) : levelName(value)
    return { options: [{ value: '', label: none }, ...list], value: '' }
  }
  const allPick = (what: 'model' | 'effort') => {
    const c = choose(what, undefined, shared(what))
    return pick('all-' + what, c.options, c.value, v => { if (v !== '') acts.change(alive, what, v, true) })
  }
  const changed = () => {
    const f = m.forAll
    if (!f) return undefined
    const name = f.what === 'model' ? modelLabel(f.value) : levelName(f.value) + ' effort'
    const mine = alive.filter(b => f.ids.includes(b.id) && !f.no.has(b.id))
    const isOn = (b: Beat) => (f.what === 'model' ? isSame(b.model, f.value) : b.effort === f.value)
    const on = mine.filter(isOn).length
    const bad = [...f.no.values(), ...mine.filter(b => !isOn(b) && b.want?.no).map(b => b.want!.no!)]
    const wait = mine.filter(b => !isOn(b) && !b.want?.no).length
    return [`${name}: ${on} ${on === 1 ? 'session is' : 'sessions are'} on it`, wait ? `${wait} from the next step, answer or Resume` : '', bad.length ? `${bad.length} not changed (${[...new Set(bad)].slice(0, 2).join('; ')})` : ''].filter(Boolean).join(', ')
  }
  const engines = canPick && alive.length > 0 && col([
    engineRow(columns - 6, allPick('model'), allPick('effort')),
    changed() && T(changed()!, { size: 'caption', color: c.faint }),
  ], { rowGap: 'xs' })
  const said = (m.note || m.undo) && row([
    Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T(m.note?.text ?? (m.undo!.n === 1 ? `Archived "${m.undo!.title}"` : `Archived ${m.undo!.n} sessions`), { size: 'footnote', color: m.note?.isBad ? c.slow : c.soft })] }),
    m.undo && Box({ flexShrink: 0, children: [pill('undo', 'Undo', acts.undo)] }),
  ])
  // Every session in which nothing runs, gone in one press. The figure is what it would take now.
  const cleaning = wideBox('clean', 'Clean finished: hide every finished step on every card and number the rest from one', 'Clean finished', acts.clean)
  const clearing = m.sweeping
    ? wideBox('sweep', 'Archiving', `Archiving ${m.sweeping.done}${m.sweeping.of > 0 ? ` of ${m.sweeping.of}` : ''}…`, undefined)
    : wideBox('sweep', 'Archive every session that is not running', m.idle > 0 ? `Archive idle ${m.idle}` : 'Archive idle', acts.sweep)

  // ---- a line for every session that runs ----
  const lineFor = (s: Seen, isChild = false): RunLine => {
    const { b } = s, more = addedOf(b, s.due, s.time).length, w = whereOf(b.steps)
    return {
      id: b.id, title: b.title, kind: s.kind, mood: s.mood, shown: shownBy.get(b.id), exact: s.time?.total, isLeast: s.time?.isHeld === true,
      agents: crewCount(m.crew ?? { own: new Map() }, b, m.now, STALE), done: s.done, of: s.total + more, pct: s.pct,
      doing: s.mood === 'ask' ? b.ask ?? 'Waits for your answer' : s.mood === 'rest' || s.mood === 'done' ? '' : b.doing?.what ?? (w.name || (s.mood === 'plain' ? 'Waits for a job' : 'Thinking')),
      model: engineWords(b), ctx: b.ctx, jobs: b.jobs?.length ?? 0, ...(isChild ? { isChild } : {}),
    }
  }
  /** All of them in one pile, started ones under the one that started them. A press leads to its card, where its orange box is. */
  const pile = (go: (b: Beat) => void) => runLines(
    [...seen].sort((x, y) => Number(y.b.id === m.self) - Number(x.b.id === m.self)).flatMap(s => [s, ...childrenOf(s.b.id)]).map((s): RunLine => ({ ...lineFor(s, roots.has(s.b.id)), spot: spotId(s), press: () => go(s.b) })),
    { Box, Button, T: N, c, look: m.look, columns: columns - 6, now: m.now, red: LIVE_RED[m.look], gold: GOLD[m.look], ...(isTerm ? {} : { scale: Math.max(1.25, letter / 10) }) })

  // ---- all steps of all sessions ----
  const sum = totalsOf(seen.map(s => ({ steps: s.b.steps, added: addedOf(s.b, s.due, s.time).length })))
  const nice = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ',')
  const total = sum.of > 0 && row([
    T(`${nice(sum.of)} ${sum.of === 1 ? 'step' : 'steps'}${isWide ? ' in all' : ''}: ${nice(sum.done)} done, ${nice(sum.now)} under way, ${nice(sum.open)} open`, { size: 'footnote', color: c.text, weight: 'semibold', tabular: true, ...(isDrawn ? { room: Math.floor(columns * 8 * 0.6) } : {}) }),
    canSvg && !isNarrow && Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: [Svg({ source: gauge(sum.done / sum.of, c.ok, m.look, Math.round(px / 3)), alt: `${Math.floor((sum.done / sum.of) * 100)}% of all steps done` })] }),
    isTerm && !isNarrow && barOf(sum.done / sum.of, c.ok, Math.min(30, columns - 50), { Box, T: N, c }),
  ], { columnGap: 'md' })
  const placed = arrange(seen, m.moves.view, m.moves.ranks, m.moves.isPinned)
  const kit = { ui: { ...ui, Box }, T, row, col, pill, c }

  // ---- who finishes when ----
  // In a terminal each session's line at the top says all of it already.
  const sky = isMany || isTerm ? undefined : race(seen.flatMap(s => (s.time ? [{ id: s.b.id, title: s.b.title, kind: s.kind, mood: s.mood, pct: s.pct, time: s.time, shown: agree(s.time, s.b.steps, addedOf(s.b, s.due, s.time)).total, done: s.done, total: s.total + Object.values(s.time.adds).reduce((n, a) => n + Math.max(1, a.steps.length), 0) }] : [])), { Box, Svg: canSvg ? Svg : undefined, T: N, c, look: m.look, columns, now: m.now })

  /** In a terminal those at work stand right under the control, so the list further down leaves them out. */
  const atTop = (s: Seen | undefined): Kid[] => (isTerm && s && m.crew && acts.crew ? atWork(s.b, s.kids, m.now - s.b.at > STALE) : [])
  const crew = (b?: Beat) => crewBar(m.crew, b, seen.map(s => s.b), acts.crew, { isLane: !b && !isTerm, Box, Button, Svg: canSvg ? Svg : undefined, L, row: isTerm ? (l: any[], { borderStyle: _s, borderColor: _c, backgroundColor: _b, paddingX: _x, paddingY: _y, ...p }: any = {}) => row(l, p) : row, c, look: m.look, now: m.now, stale: STALE, isNarrow, letter: isDrawn ? letter : 18, isTerm, T: N }, b && atTop(seen.find(s => s.b.id === b.id)))

  // The app draws no panel of more than 20,000 parts. Far below that, open cards go back to the steps around the present one.
  const usual = everyone.reduce((n, s) => n + (nav.cards.has(s.b.id) ? s.b.steps.length : 0), 0) > 1000 ? 'near' : 'all'
  // ---- one session ----
  /** `cols`: the room it has, less where it stands under another. */
  const card = (s: Seen, cols = columns): any => {
    const { b, mood, due, time } = s
    // With room for it, the steps stand beside what the session writes and does right now, half and half.
    const isSplit = cols >= 92 && canSvg
    const inner = cols * 8 - 72, half = isSplit ? Math.floor((inner - 28) / 2) : inner
    const T = (text: string, p: Record<string, unknown> = {}) => (isDrawn ? L(text, { room: inner - 24, ...p }) : N(text, p))
    const isAsk = mood === 'ask'
    const isOpen = nav.cards.has(b.id)
    const now = b.steps.find(x => x.status === 'now')
    const color = isAsk ? '#FFB224' : mood === 'hold' ? '#8C9BFF' : mood === 'done' ? '#3FCF8E' : SPIRITS[s.kind]!.b
    const t = reading(b, m.now)
    const isBusy = mood === 'work' || isAsk
    const isHeld = mood === 'hold'
    const hand = b.handoff
    const unheard = m.asks.get(b.id)
    const isAsked = unheard !== undefined && !unheard.isTaken && !hand
    const isOver = time?.isOver === true && !isHeld
    const added = addedOf(b, due, time)
    // Every figure on the card comes from the same whole minutes, so they add up.
    const whole = time && agree(time, b.steps, added)
    const minutes = (key: string | number, ms: number) => whole?.of.get(String(key)) ?? ms
    const big = hand?.state === 'done' && !isHeld ? 'Handed off' : s.press === 'pausing' ? 'Pausing…' : s.press === 'resuming' ? 'Resuming…' : isHeld ? (isLined(b) ? 'In the queue' : 'Paused') : mood === 'done' ? 'Done' : whole ? left(whole.total) : isAsk ? 'Needs you' : isBusy || mood === 'plain' ? 'Timing…' : 'Stopped'
    const small = oldWords(b, m.now) || (
      isHeld ? (whole ? `${left(whole.total)} left` : '')
      : mood === 'done' ? `took ${span(working(b, m.now))}`
      : !time ? ''
      : isAsk ? 'once you answer'
      : isOver || due?.basis === 'tail' ? 'finishing'
      : time.isAbout ? 'about'
      : time.isHeld ? 'at least'
      : `done at ${clockBy(m.now + time.total, m.now)}`)
    // Only added work moves the finish back, and then this says so.
    const plus = due?.plus && t - due.plus.at < 300_000 && t >= due.plus.at ? due.plus : undefined
    const more = plus && `+${Math.max(1, Math.round(plus.ms / 60_000))} min, ${plus.why === 'message' ? 'new request' : plus.why === 'long' ? 'timed anew: its steps take longer' : plus.why === 'job' ? 'background job' : `${plus.n ? `${plus.n} ${plus.n === 1 ? 'step' : 'steps'} ${plus.why === 'plan' ? 'planned' : 'added'}` : 'new work'}`}`
    const askedFor = m.now - (m.orders.get(b.id)?.at ?? m.now)
    // Its reply is over and something of its own still runs: that is waiting, not stopping.
    const aside = waitsFor(b, due && time && time.total > 0 && due.kind === 'jobs' ? `about ${left(time.total)} left` : '')
    const where = whereOf(b.steps, added.length)
    const stepLine = where.of === 0 ? '' : `${isHeld && where.isNow ? `Stopped at step ${where.n} of ${where.of}` : where.word}${where.name ? `: ${where.name}` : ''}`
    const line =
      isAsked ? (m.now - unheard.at > 15_000 ? 'It does not answer, so /handoff did not run.' : 'Asking it to hand off')
      : hand?.state === 'waiting' ? 'Ending the reply, then /handoff'
      : hand?.state === 'running' ? '/handoff is running'
      : hand?.state === 'missing' ? 'There is no /handoff command here, so nothing was sent.'
      : hand?.state === 'failed' ? '/handoff did not run. Open it and type /handoff.'
      : hand?.state === 'done' && !isHeld ? sumLine(hand.sum, hand.sum && hand.sum.is !== 'none' ? (m.demands.get(b.id) ?? []).filter(d => d.at > (hand.sum as { at?: number }).at!).map(d => d.text) : []) ?? (s.total > s.done ? `Handed off with ${s.total - s.done} steps left` : 'Handed off')
      : s.press === 'pausing' && !isHeld ? (askedFor > 15_000 ? 'It does not answer. Open it and press Stop.' : 'Asking it to stop')
      : isAsk ? (b.ask ?? 'Waiting for your answer')
      : b.next && b.state === 'rest' && isWaiting(b) && b.next.at - m.now >= 10_000 ? `${aside}. It looks at it again at ${clock(b.next.at)}`
      : b.next && b.state === 'rest' ? (b.next.at - m.now < 10_000 ? `${b.next.why}${now ? ` with step ${where.n} of ${s.total}: ${now.text}` : ''}` : `${b.next.why}, at ${clock(b.next.at)}`)
      : mood === 'plain' && !now ? aside
      : isBusy && b.ver === undefined && b.steps.length === 0 ? 'Its steps show here once the panel has loaded in it'
      : isHeld && s.press === 'pausing' ? (b.hold?.stuck ? `Still stopping: ${b.hold.stuck}` : 'Stopping its work and helpers')
      : now ? stepLine
      : isHeld ? (isLined(b) ? waitWords(spot(b)) : 'Nothing runs until you resume')
      : mood === 'done' ? (s.total ? `All ${s.total} steps finished` : 'Finished its reply')
      : s.total > s.done && isWaiting(b) && !s.isGone ? aside
      : s.total > s.done ? (s.isGone ? `Closed with ${s.total - s.done} steps left` : `Stopped with ${s.total - s.done} steps left`)
      : b.doing?.what ?? (isBusy ? 'Thinking' : 'Waiting for your next message')
    const nowLeft = now && time?.steps[now.id] !== undefined ? whole!.now : undefined
    const third =
      m.unresumed?.get(b.id) ? m.unresumed.get(b.id)!
      : isHeld && hand?.state === 'done' ? 'Handed off, still paused'
      : isLined(b) ? (now ? waitWords(spot(b)) : '')
      : b.term && m.now - b.at > staleOf(b) && (isHeld || b.isCut) ? 'Its terminal closed. Resume opens it again.'
      : isHeld ?(b.hold!.stuck ? 'Open it and press Stop if this stays' : [b.hold!.jobs.length ? `ended ${b.hold!.jobs.length} background ${b.hold!.jobs.length === 1 ? 'job' : 'jobs'}, named to it again on Resume` : '', b.hold!.aside ? `set aside ${b.hold!.aside} automatic messages` : '', b.hold!.held ? `${b.hold!.held} waiting for you to resume` : ''].filter(Boolean).join(' · '))
      : m.revivals.get(b.id)?.no ? `${m.revivals.get(b.id)!.no}.`
      : b.isCut ? (m.keeping.isOn && b.go ? 'Cut off in the middle. It is opened again by itself.' : 'Cut off in the middle. Resume picks it up.')
      : b.dropped?.length ? droppedLine(b.dropped.length)
      : b.next && b.state === 'rest' ? `${s.total - s.done} of ${s.total} steps left`
      : mood === 'plain' && now ? `${aside}. It goes on by itself when that ends.`
      : isBusy && now ? [time && nowLeft !== undefined ? (time.isStepOver ? `${ticking(working(b, m.now) - (now.a ?? 0))} on this step so far` : `${ticking(working(b, m.now) - (now.a ?? 0))} on this step, ${nowLeft < 60_000 ? '' : 'about '}${left(nowLeft)} more`) : `${ticking(working(b, m.now) - (now.a ?? 0))} on this step`, b.doing && !isAsk && !isTerm ? b.doing.what : ''].filter(Boolean).join(' · ')
      : isBusy && b.steps.length > 0 && added.length === 0 && !b.steps.some(x => x.status === 'todo') ? 'Every step is ticked; finishing the reply'
      : isBusy && b.steps.length === 0 && added.length === 0 && time ? 'No step list, so this is for the whole reply'
      : ''
    const marks = [...b.steps.filter(x => x.status !== 'skip').map(x => x.status as 'done' | 'now' | 'todo'), ...added.map(() => 'todo' as const)]
    const gone = now ? working(b, m.now) - (now.a ?? 0) : 0
    const part = nowLeft !== undefined ? gone / Math.max(1, gone + nowLeft) : 0.1
    const times = b.steps.filter(x => x.status !== 'skip').map(x => (x.status === 'done' ? (x.a !== undefined && x.b !== undefined ? brief(Math.round((x.b - x.a) / 60_000) * 60_000) : '') : x.status === 'now' && time?.isStepOver ? brief(gone) : time?.steps[x.id] !== undefined ? brief(minutes(x.id, 0)) : '')).concat(added.map(x => brief(minutes(x.key, x.ms))))
    const size = isDrawn ? letter * 4 : isNarrow ? 52 : 76
    // Beside the lantern a slim panel has no room for a third column: the time stands under the title.
    const isTight = cols < (isTerm ? 56 : 72)
    // The step has a line of its own, always there; what else is to be said stands under it. Both keep their room when empty.
    const isStep = line === stepLine
    const status = [isStep ? '' : line, third].filter(Boolean).join(' · ')

    const tallied = tally(s.done, s.total + added.length)
    const cell = [
              row([
                tallied !== '' && L(tallied, { end: true, color: m.look === 'dark' ? '#FFC94D' : '#8A5A00', size: 'footnote', weight: 'bold', tabular: true, wrap: 'truncate-end' }),
                L(big, { end: true, color: staleFor(b, m.now) !== undefined ? c.faint : isAsk ? c.ask : isHeld ? c.hold : mood === 'done' ? c.ok : mood === 'rest' ? c.faint : m.look === 'dark' ? c.text : c.text, size: isNarrow ? 'body' : 'heading', weight: 'bold', tabular: true, wrap: 'truncate-end' }),
              ], { columnGap: isTerm ? 2 : 'md' }),
              small !== '' && L(small, { end: true, size: 'caption', color: c.faint, tabular: true, wrap: 'truncate-end' }),
              // One line for both, so the card never loses a row under your pointer: a click meant for a field would land beside it.
              more ? L(more, { end: true, size: 'caption', color: c.ask, tabular: true, wrap: 'truncate-end' }) : due?.isRough && time && !isHeld && !isOver && L('first guess', { end: true, size: 'caption', color: c.slow, wrap: 'truncate-end' }),
            ]

    const beside = Math.max(200, inner - size - 32 - Math.max(breadthOf([big], { size: 'heading' }) + (tallied ? breadthOf([tallied]) + 16 : 0), breadthOf([small, more || 'first guess'])))
    const head = Button({
      key: `card-${b.id}`,
      label: `${b.title}: ${big}. ${isOpen ? 'Hide' : 'Show'} its steps`,
      plain: true,
      onPress: () => acts.toggle(b.id),
      children: [
        col([
          row([
            canSvg ? Svg({ source: figure(s.kind, mood, s.pct, m.look, size), alt: `${SPIRITS[s.kind]!.name}, ${Math.round(s.pct * 100)}% done`, width: size, height: size }) : isTerm && !isNarrow ? sprite(s.kind, mood, { Box, T: N }) : T('◉', { color }),
            col([
              L(b.title, { room: beside, color: c.text, size: 'body', weight: 'semibold', ...(isTight ? { maxLines: 2 } : { wrap: 'truncate-end' }) }),
              // A narrow panel has no room for a third column, so the time stands under the title.
              isTight && row(cell, { columnGap: 'sm', flexWrap: 'wrap' }),
              L(stepLine || where.word, { room: beside, color: stepLine ? c.text : c.soft, size: 'footnote', maxLines: 2 }),
              L(status || '\u00a0', { room: beside, color: isAsk ? c.ask : c.soft, size: 'caption', maxLines: 2, tabular: true }),
            ], { flexGrow: 1, flexShrink: 1, minWidth: 0, rowGap: 0 }),
            !isTight && col(cell, { alignItems: 'flex-end', flexShrink: 0 }),
          ], { columnGap: 'md', ...(isTerm ? { alignItems: 'flex-start' } : {}) }),
          // Few steps carry their minutes. Many are marks alone, as many as fit one line. Opened, the marks stand under this button, where each can say its step.
          marks.length > 0 && canSvg && !isOpen && Svg({ source: marks.length <= Math.floor((cols * 8 - 40) / 60) ? segments(marks, part, color, m.look, cols * 8 - 60, times) : strip(marks, color, m.look, cols * 8 - 60, isDrawn ? 18 : 12), alt: `${s.done} of ${s.total + added.length} steps done` }),
          marks.length > 0 && isTerm && row([stepBar(marks, color, Math.min(80, cols - 18), { Box, T: N, c }), tallied === '' && N(`${s.done}/${s.total + added.length}`, { color: c.text })]),
          marks.length > 0 && !canSvg && !isTerm && T(`${'━'.repeat(s.done)}${'─'.repeat(s.total + added.length - s.done)} ${s.done}/${s.total + added.length}`, { color }),
        ], { rowGap: 'sm' }),
      ],
    })

    // Both buttons, on every card, in every state and at every width. While one is being carried out it says so.
    const action = (key: string, label: string, kind: 'pause' | 'run' | 'hand' | 'box', text: string, press: (() => void) | undefined) => {
      const isRun = kind === 'run' && press !== undefined
      const ink = press === undefined ? c.faint : isRun ? (m.look === 'dark' ? '#06331F' : '#FFFFFF') : c.text
      const tone = press === undefined ? c.faint : isRun ? ink : kind === 'hand' ? (m.look === 'dark' ? '#6FE3E1' : '#0C7C80') : kind === 'box' ? (m.look === 'dark' ? '#FFB08A' : '#A8481C') : m.look === 'dark' ? '#AAB5FF' : '#3F4DB8'
      return Box({ ...(isTerm ? { flexShrink: 0 } : { flexGrow: 1, flexShrink: 1, minWidth: 0 }), flexDirection: 'column', children: [Button({
        key, label, plain: true, onPress: press ?? (() => {}),
        children: [Box({ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', columnGap: 'sm', backgroundColor: isRun ? (m.look === 'dark' ? '#4FDDA0' : '#0E7A4B') : c.lift, borderStyle: 'round', borderColor: isRun ? (m.look === 'dark' ? '#7CF0BE' : '#0E7A4B') : c.line, paddingX: 'md', paddingY: 'xs', children: [isTerm && N(SIGN[kind]!, { color: tone }), canSvg && Svg({ source: glyph(kind, tone), alt: '', width: mark, height: mark }), press_(text, ink, 'semibold', isMany && !isOpen)].filter(Boolean) })],
      })] })
    }
    const isHanding = isAsked ? m.now - unheard!.at <= 15_000 : hand?.state === 'waiting' || hand?.state === 'running'
    const toggle =
      s.press === 'pausing' ? action(`hold-${b.id}`, `Pausing ${b.title}`, 'pause', 'Pausing…', undefined)
      : s.press === 'resuming' ? action(`hold-${b.id}`, `Resuming ${b.title}`, 'run', 'Resuming…', undefined)
      : s.press === 'run' && isLined(b) ? action(`hold-${b.id}`, `Put ${b.title} first in the queue`, 'run', 'Next', () => acts.line({ do: 'first', id: b.id }))
      : s.press === 'run' ? action(`hold-${b.id}`, `Resume ${b.title}`, 'run', 'Resume', () => acts.run([b]))
      : action(`hold-${b.id}`, `Pause ${b.title}`, 'pause', 'Pause', () => acts.hold([b]))
    const handoff = isHanding ? action(`hand-${b.id}`, `Handing off ${b.title}`, 'hand', 'Handing off…', undefined) : action(`hand-${b.id}`, `handoff ${b.title}`, 'hand', isSure(`hand-${b.id}`) ? isTerm ? 'Press again' : 'Stop it? Press again' : 'handoff', surely(`hand-${b.id}`, () => acts.handoff(b)))

    // One press archives it, whatever its state. It stands apart from Pause, with handoff in between.
    const archive = m.archiving.has(b.id) ? action(`arch-${b.id}`, `Archiving ${b.title}`, 'box', 'Archiving…', undefined) : action(`arch-${b.id}`, `Archive ${b.title}`, 'box', isBusy && isSure(`arch-${b.id}`) ? isTerm ? 'Press again' : 'Stop it? Press again' : 'Archive', isBusy ? surely(`arch-${b.id}`, () => acts.archive(b)) : () => acts.archive(b))
    const w = working(b, m.now)
    const sign = { done: '✓', now: '●', todo: '○', skip: '–' }
    // Opened, every step stands there: done, under way and open. One press leaves the ones around the present one.
    const view = nav.views.get(b.id) ?? usual
    // What stands beside a step: its mark and number, its time, and the frame of the one under way.
    const numRoom = Math.ceil(breadth(`○ ${'0'.repeat(String(where.of).length)}`, letter) / 8)
    const folds = (key: string, byItself: boolean) => isUnfolded(nav, key, byItself)
    /** A line that folds or unfolds what stands under or above it. */
    const fold = (key: string, isUp: boolean, text: string, more: string, press: () => void, isBold = false) => Button({ key, label: `${text} ${more}. ${isUp ? 'Fold' : 'Show'}`, plain: true, onPress: press, children: [row([
      Box({ flexShrink: 0, children: [turn(isUp, isBold ? c.text : c.soft)] }),
      Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [L(text, { room: stepRoom, size: 'footnote', color: isBold ? c.text : c.soft, weight: isBold ? 'semibold' : 'regular', wrap: 'truncate-end' })] }),
      more !== '' && Box({ flexShrink: 0, children: [L(more, { end: true, size: 'footnote', color: c.soft, tabular: true })] }),
    ])] })
    const timeOf = (x: Beat['steps'][number]) => {
      const e = time?.steps[x.id] === undefined ? undefined : minutes(x.id, 0)
      const at =
        x.status === 'done' ? (x.a !== undefined && x.b !== undefined ? `${x.isBatch && x.b - x.a >= 45_000 ? 'about ' : ''}${span(x.b - x.a)}` : '')
        : x.status === 'skip' ? 'dropped'
        : e === undefined ? (x.status === 'now' ? ticking(w - (x.a ?? w)) : '')
        : x.status === 'now' ? (time!.isStepOver ? `${ticking(w - (x.a ?? w))} so far` : `${left(e)} left`) : left(e)
      return at
    }
    // A step gets all the room that its number and the longest time of the list leave.
    const stepRoom = half - numRoom * 8 - Math.max(...['under 1 min', ...b.steps.map(timeOf)].map(t => breadth(t, letter, 400))) - 34
    const stepRow = ({ s: x, n, text }: Row<Beat['steps'][number]>) => {
      const at = timeOf(x)
      const isNow = x.status === 'now'
      const face = row([
        Box({ flexShrink: 0, ...(isDrawn ? { width: numRoom } : {}), children: [L(x.status !== 'skip' ? `${sign[x.status]} ${n}` : sign[x.status], { color: x.status === 'done' ? c.ok : isNow ? tint(s.kind, m.look) : c.faint, size: 'footnote', tabular: true })] }),
        Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [L(text, { room: stepRoom, color: isNow ? c.text : x.status === 'todo' ? c.soft : c.faint, size: 'footnote', weight: isNow ? 'semibold' : 'regular', ...(isOpen ? {} : { maxLines: isNow ? 2 : 1 }) })] }),
        Box({ flexShrink: 0, children: [L(at || '\u00a0', { end: true, color: isNow ? c.text : c.faint, size: 'footnote', tabular: true })] }),
      ], { alignItems: 'flex-start' })
      // The one under way stands in a frame of its own, and has a name of its own to be found by.
      return isNow ? Box({ key: `now-${b.id}`, flexDirection: 'column', backgroundColor: c.lift, borderStyle: 'round', borderColor: tint(s.kind, m.look), paddingX: 'sm', children: [face] }) : Box({ key: `s-${x.id}`, flexDirection: 'column', children: [face] })
    }
    const sumLeft = (l: Row<Beat['steps'][number]>[]) => { const ms = l.reduce((n, r) => n + (time?.steps[r.s.id] === undefined ? 0 : minutes(r.s.id, 0)), 0); return ms > 0 ? left(ms) : '' }
    const addedRow = (x: { key: string; text: string; ms: number; isFirst?: boolean }) => row([
      Box({ flexShrink: 0, children: [L(x.isFirst ? '▲' : '+', { size: 'footnote', weight: 'bold', color: x.isFirst ? PURPLE[m.look].line : c.ask })] }),
      Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [L(x.text, { room: stepRoom, size: 'footnote', color: c.text, ...(isOpen ? {} : { maxLines: 2 }) })] }),
      Box({ flexShrink: 0, children: [L(left(minutes(x.key, x.ms)), { end: true, color: c.faint, size: 'footnote', tabular: true })] }),
    ], { key: x.key, alignItems: 'flex-start' } as any)
    /** In a terminal every step stands there at all times, each with its box, and under them what you have added. */
    /** In gold, one row: what it does this very moment, and how long until its next step. */
    const goldLine = () => {
      if (mood === 'rest' || mood === 'done') return undefined
      const gold = GOLD[m.look], said = b.says?.[b.says.length - 1], last = b.acts?.list[b.acts.list.length - 1]
      const since = b.doing ? ` · ${ticking(Math.max(0, m.now - b.doing.since))}` : ''
      const what = isHeld ? 'Paused: nothing runs until you press Resume' : isAsk ? b.ask ?? 'Waits for your answer' : mood === 'plain' ? aside || 'Waits' : said?.isLive ? said.text.replace(/\s+/g, ' ').slice(-200) : b.doing ? `${b.doing.what}${since}` : last && last.ms !== undefined ? `Thinking, after: ${last.what}` : 'Thinking or writing'
      const i = b.steps.filter(x => x.status !== 'skip').findIndex(x => x.status === 'now')
      const to = where.n < where.of && i >= 0 ? `to step ${i + 2}` : 'to the end'
      const ms = nowLeft ?? (time ? whole!.total : undefined)
      const when = isHeld || isAsk ? '' : ms === undefined ? 'timing it' : ms <= 0 ? 'finishing' : `${time?.isStepOver ? 'about ' : ''}${left(ms)} ${to}`
      return Box({ key: `gold-${b.id}`, flexDirection: 'row', columnGap: 2, children: [Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [N(`► ${what}`, { color: gold, weight: 'bold', wrap: 'truncate-end' })] }), when !== '' && Box({ flexShrink: 0, children: [N(when, { color: gold, weight: 'bold' })] })].filter(Boolean) })
    }
    const everyStep = () => {
      let n = 0
      const plus = (x: (typeof added)[number]) => ({ key: x.key, status: 'todo', n: ++n, text: `${x.isFirst ? '▲' : '+'} ${x.text}`, time: left(minutes(x.key, x.ms)) })
      const step = (x: Beat['steps'][number]) => ({ key: String(x.id), status: x.status as string, n: x.status === 'skip' ? 0 : ++n, text: x.text, time: timeOf(x) })
      // What goes first in line stands right after the step under way, before every open one.
      const at = b.steps.findIndex(x => x.status === 'now'), to = at >= 0 ? at + 1 : Math.max(0, b.steps.findIndex(x => x.status === 'todo') < 0 ? b.steps.length : b.steps.findIndex(x => x.status === 'todo'))
      const all = [...b.steps.slice(0, to).map(step), ...added.filter(x => x.isFirst).map(plus), ...b.steps.slice(to).map(step)].filter(x => view !== 'open' || (x.status !== 'done' && x.status !== 'skip'))
      const more = added.filter(x => !x.isFirst).map(plus)
      if (all.length + more.length === 0) return view === 'open' && b.steps.length > 0 ? [N('Every step is done.', { color: c.ok })] : []
      const todo = b.steps.filter(x => x.status === 'todo').length + added.length
      return [
        row([N('Steps', { color: c.text, weight: 'bold' }), tally(s.done, s.total + added.length) === '' && N('none yet', { color: c.soft })], { columnGap: 2 }),
        ...stepList(b.id, [...all, ...more], tint(s.kind, m.look), isOpen, Math.max(40, rowRoom()), { Box, T: N, c }, isOpen ? textRoom() : Math.min(columns, textRoom())),
      ]
    }
    /** A field that is always there, right under the steps. */
    // On every session, always in sight: what you type here goes to it beside its work, which is not stopped.
    const pics = m.pics?.get(b.id)
    const attachedTo = acts.picture && { has: pics?.has ?? [], said: pics?.said, drop: (i: number) => acts.picture!(b, i), Button, id: b.id }
    const lastId = () => m.lastTyped?.get(b.id) ?? (mine.length ? mine[mine.length - 1]!.id : 0)
    const firstBox = () => purpleBox({ Box, T: N, isTerm, isShort: isNarrow }, m.look, `first-box-${b.id}`, Input({ key: `first-${b.id}-${lastId()}`, label: '', placeholder: 'First in line: do next', submitLabel: 'First', onSubmit: (text: string) => { if (text.trim() || pics?.has.length) acts.add(b, text, true) } }), pics?.isFirst ? attachedTo : undefined)
    const addBox = (rows = 1) => col([firstBox(), orangeBox({ Box, T: N, isTerm, isShort: isNarrow }, m.look, `field-${b.id}`, Input({ key: `add-${b.id}-${m.lastTyped?.get(b.id) ?? (mine.length ? mine[mine.length - 1]!.id : 0)}`, label: '', placeholder: isTerm ? `Type a demand or step for ${b.title.slice(0, 40)}` : 'Type a demand or step', submitLabel: 'Add', ...(rows > 1 ? { rows } : {}), onSubmit: (text: string) => { if (text.trim() || pics?.has.length) acts.add(b, text) } }), pics?.isFirst ? { has: [], drop: () => {}, Button, id: b.id } : attachedTo)], { key: `boxes-${b.id}`, rowGap: isTerm ? 0 : 'xs' })
    /** Closed: the step under way and the next three. Opened: all of them, in their groups, around the one under way. */
    const list = () => {
      const chapters = chaptersOf(b.steps)
      if (!isOpen) {
        const rows = chapters.flatMap(x => x.rows).sort((x, y) => b.steps.indexOf(x.s) - b.steps.indexOf(y.s)).map(r => ({ ...r, text: r.s.text }))
        const next = rows.filter(r => r.s.status === 'todo'), few = isSplit ? 5 : 3, rest = next.slice(few), at = rows.find(r => r.s.status === 'now')
        return [
          isSplit && where.done > 0 && L(`✓ ${countWord(where.done, 'step')} done`, { room: half, size: 'footnote', color: c.ok }),
          at && stepRow(at), ...added.filter(x => x.isFirst).slice(0, 6).map(addedRow), ...next.slice(0, few).map(stepRow),
          rest.length > 0 && L(`and ${rest.length} more, ${sumLeft(rest)}. Press the card for every step.`, { room: half, size: 'caption', color: c.faint }),
          ...added.filter(x => !x.isFirst).slice(0, 6).map(addedRow),
          added.length > 6 && L(`and ${added.length - 6} more added. Press the card for every step.`, { room: half, size: 'caption', color: c.faint }),
        ]
      }
      const isGrouped = chapters.length > 1 || chapters[0]?.name !== ''
      const first = chapters.find(x => x.isNow) ?? chapters.find(x => x.done < x.of)
      const part = (x: Chapter<Beat['steps'][number]>, most: number) => {
        const p = around(x.rows, view, most), id = `${b.id}-${x.key.trim()}`
        const isUp = view === 'near' && folds(`c:up:${id}`, false), isDown = view === 'near' && folds(`c:dn:${id}`, false)
        const over = p.above.filter(r => r.s.status !== 'todo').length
        return [
          p.above.length > 0 && fold(`up-${id}`, isUp, over === p.above.length ? `${countWord(over, 'finished step')} above` : `${countWord(p.above.length, 'step')} above`, '', () => (view === 'open' ? acts.view(b.id, 'all') : acts.fold(`c:up:${id}`, !isUp))),
          ...(isUp ? p.above.map(stepRow) : []),
          ...p.shown.map(stepRow),
          ...(isDown ? p.below.map(stepRow) : []),
          p.below.length > 0 && fold(`dn-${id}`, isDown, isDown ? 'Fold the later steps' : `${countWord(p.below.length, 'more step')}`, isDown ? '' : sumLeft(p.below), () => acts.fold(`c:dn:${id}`, !isDown)),
        ]
      }
      const shut = view === 'open' ? chapters.filter(x => x.done >= x.of) : []
      const live = b.steps.filter(x => x.status !== 'skip'), at0 = live.findIndex(x => x.status === 'now')
      return [
        live.length > 0 && L(`${at0 >= 0 ? `Step ${at0 + 1} of ${live.length}` : countWord(live.length, 'step')} · ${live.filter(x => x.status === 'done').length} done · ${at0 >= 0 ? '1 under way · ' : ''}${live.filter(x => x.status === 'todo').length} to do`, { room: half, size: 'footnote', color: c.text, weight: 'semibold' }),
        ...added.filter(x => x.isFirst).map(addedRow),
        ...(isGrouped ? chapters.filter(x => !shut.includes(x)).map(x => {
          const key = `c:in:${b.id}-${x.key.trim()}`
          const isIn = folds(key, view === 'all' || (view === 'open' ? x.done < x.of : x === first))
          return Box({ key: `ch-${x.key}`, flexDirection: 'column', rowGap: 'xs', children: [
            fold(`chap-${b.id}-${x.key.trim()}`, isIn, x.name || 'Other steps', `${x.done === x.of ? '✓ ' : ''}${x.done} of ${x.of}`, () => acts.fold(key, !isIn), true),
            isIn && Box({ flexDirection: 'column', rowGap: 'xs', paddingLeft: 'md', children: part(x, 9).filter(Boolean) }),
          ].filter(Boolean) })
        }) : part(chapters[0]!, 11)),
        shut.length > 0 && L(`${countWord(shut.length, 'group')} finished: ${shut.map(x => x.name || 'other steps').join(', ')}`, { room: half, size: 'caption', color: c.faint }),
        ...added.filter(x => !x.isFirst).map(addedRow),
        time && b.steps.some(x => x.status === 'todo') && !time.isOver && L('The running step also holds the time kept for steps that run long and for the closing words.', { room: half, size: 'caption', color: c.faint }),
      ]
    }
    /** One press each: to the step under way, only what is open, every step. */
    const tools = () => {
      const to = chaptersOf(b.steps).find(x => x.isNow)
      return row([
        to && pill(`jump-${b.id}`, 'Step under way', () => { acts.fold(`c:in:${b.id}-${to.key.trim()}`, true); acts.show(`now-${b.id}`) }),
        s.total > s.done && s.done > 0 && pill(`only-${b.id}`, view === 'open' ? 'Done ones too' : 'Only open steps', () => acts.view(b.id, view === 'open' ? 'all' : 'open')),
        !isTerm && (b.steps.length > 11 || chaptersOf(b.steps).length > 1) && pill(`steps-all-${b.id}`, view === 'all' ? 'Fewer steps' : 'Every step', () => acts.view(b.id, view === 'all' ? 'near' : 'all')),
      ], { flexWrap: 'wrap', rowGap: 'xs' })
    }
    // What the session does and writes right now, newest first, in its own words and as plain text.
    const live = (isBeside: boolean) => {
      const says = [...(b.says ?? [])].reverse()
      const doing = b.doing && (isBusy || mood === 'plain') ? b.doing.what : ''
      const a = b.acts, x = b.steps.find(y => y.status === 'now')
      const has = isOpen && a && x && a.step === x.id && a.n > 0
      if (says.length === 0 && !has && doing === '' && !isBusy) return undefined
      const room = (isBeside ? half : inner) - 32, side = breadth('00:00', letter) + 12
      const lh = Math.round(letter * 1.35)
      let used = 0, rowsUsed = 0
      const text = (t: string, width: number, most: number, p: Record<string, unknown>) => { if (isDrawn) { const n = lined(t, letter, width, most, p.weight ? 600 : 400).length; used += n * lh + 4; rowsUsed += n } return L(t, { room: width, size: 'caption', maxLines: most, ...p }) }
      const now = isTerm ? false : text(doing ? `Now: ${doing}` : isBusy && !isAsk ? 'Now: thinking' : 'Nothing runs in it right now', room, 1, { color: tint(s.kind, m.look), weight: 'semibold', wrap: 'truncate-end' })
      // Closed, the newest message has two or three lines and the others one, so the card keeps its height as they come.
      const first = isOpen ? 6 : isSplit ? 3 : 2, other = isOpen ? 2 : 1, acts_ = isOpen ? 4 : 0
      // The newest takes the room of those that have not come yet: nothing is cut while there is space for it.
      const most = (i: number) => (i === 0 ? first + (isOpen || isSplit ? Math.max(0, 5 - says.length) * other : 0) : other)
      const rows = says.map((y, i) => row([
        Box({ flexShrink: 0, children: [L(clock(y.at), { size: 'caption', color: c.faint, tabular: true })] }),
        Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [text(isOpen ? y.text : y.text.replace(/\s+/g, ' ').slice(0, 600), room - side, most(i), { color: i === 0 ? c.text : c.soft })] }),
      ], { key: `say-${b.id}-${y.at}-${i}`, alignItems: 'flex-start' } as any))
      const lines = 1 + first + 4 * other + (acts_ > 0 ? 2 + acts_ : 0), parts = 1 + 5 + (acts_ > 0 ? 1 + acts_ : 0)
      const act = (y: { what: string; ms?: number; isNo?: boolean }, i: number) => row([Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [text(`· ${y.what}${y.isNo ? ' (did not work)' : ''}`, room - 5 * letter, 1, { color: y.isNo ? c.slow : c.soft, wrap: 'truncate-end' })] }), Box({ flexShrink: 0, children: [L(y.ms === undefined ? 'now' : ticking(y.ms), { end: true, size: 'caption', color: c.faint, tabular: true })] })], { key: `act-${i}`, alignItems: 'flex-start' } as any)
      // Drawn letters have a known height: what the words leave empty shows its latest actions instead.
      const spareRows = (least: number) => (isDrawn ? Math.max(least, Math.min((isOpen ? 12 : lines) - rowsUsed, Math.floor((lines * lh + parts * 4 - used) / (lh + 4)))) : least)
      const did = has ? [
        text(`Done in this step so far: ${a.n} ${a.n === 1 ? 'action' : 'actions'}${a.n > a.list.length ? `, the last ${a.list.length} here` : ''}. These are actions, not planned steps.`, room, 2, { color: c.faint }),
        ...a.list.slice(-spareRows(acts_)).map(act),
      ] : !isOpen && isDrawn && a && x && a.step === x.id && spareRows(0) > 0 ? a.list.slice(-spareRows(0)).map(act) : []
      // Closed, its height is that of all it may ever hold: words come in all the time, and nothing under it may move with them.
      // Opened that would be a tall empty box beside a short list: there it keeps the room it has once needed, and three rows more.
      const kept = isDrawn && isOpen ? spare(nav.rooms, `live-${b.id}|${columns}`, used, m.now, Math.max(0, Math.min(3 * (lh + 4), lines * lh + parts * 4 - used))) : undefined
      const blank = (kept ? (kept.cut ? 0 : kept.left) : isDrawn ? lines * lh + parts * 4 - used : 0) + 2
      // A terminal draws no empty picture: there the rows stand in a box as tall as all they may ever take, from the first word.
      if (isTerm) return col([Box({ flexDirection: 'column', height: lines - 1, overflow: 'hidden', children: [...rows, ...did] })], { key: `live-${b.id}`, backgroundColor: c.lift, borderStyle: 'round', borderColor: c.line, paddingX: 'md' })
      return col([now, ...rows, ...did, empty(blank)], { key: `live-${b.id}`, rowGap: 'xs', backgroundColor: c.lift, borderStyle: 'round', borderColor: c.line, paddingX: 'md', paddingY: 'sm', ...(kept?.cut ? { height: (kept.cut + 20) / ROW, overflow: 'hidden' } : {}) })
    }
    /** The steps on the left, what it writes and does on the right. On a narrow panel one above the other. */
    const work = () => {
      if (isTerm) return [live(false), col([isOpen && tools(), ...everyStep()], { key: `steps-${b.id}` })]
      const hasList = added.length > 0 || (isOpen ? b.steps.length > 0 : s.total > s.done && b.steps.length > 0)
      const l = hasList ? roomy(`steps-${b.id}-${isOpen}-${view}-${nav.pressedAt}`, col([isOpen && tools(), ...list()], { key: `steps-${b.id}`, rowGap: 'xs' }), isSplit && !isOpen ? 0 : letter + 8) : undefined
      const r = live(isSplit && hasList)
      if (!isSplit || !l || !r) return [r, l]
      return [Box({ key: `work-${b.id}`, flexDirection: 'row', columnGap: 'lg', alignItems: 'flex-start', children: [l, r].map(x => Box({ width: '50%', flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: [x] })) })]
    }
    const why = !due ? '' :
      due.basis === 'session' ? `Timed from ${due.finished} finished ${due.finished === 1 ? 'step' : 'steps'} here and ${due.history} from before.`
      : due.basis === 'history' ? `Timed from ${due.history} steps in past sessions.`
      : due.basis === 'turns' ? `No step list, so this goes by ${due.history} past replies.`
      : due.basis === 'guess' ? 'A first guess from a common length for such work. Your own pace takes over as steps and replies finish.' : ''
    const facts = [b.folder, b.ctx !== undefined ? `context ${Math.round(b.ctx)}% full` : '', (b.waited ?? 0) >= 60_000 ? `waited ${left(b.waited!)} on its own commands` : '', b.helpers > 0 ? `${b.helpers} ${b.helpers === 1 ? 'sub-agent' : 'sub-agents'} running` : ''].filter(Boolean).join(' · ')
    const isSelf = b.id === m.self
    // What it runs on, with a waiting change named as one.
    const engine = () => {
      const w = b.want?.no ? undefined : b.want
      const mc = choose('model', b, w?.model ?? b.model)
      const ec = choose('effort', b, w?.effort ?? b.effort)
      const isLate = { model: w?.model !== undefined && !isSame(w.model, b.model), effort: w?.effort !== undefined && w.effort !== b.effort }
      const when = isHeld ? 'once you resume' : isAsk ? 'once you answer' : mood === 'plain' ? 'from its next reply' : b.ver === undefined ? 'from its next reply' : 'from its next step'
      const wait = [isLate.model ? modelLabel(w!.model) : '', isLate.effort ? `${levelName(w!.effort)} effort` : ''].filter(Boolean).join(' and ')
      return col([
        canPick && engineRow(cols - 6,
          pick(`model-${b.id}`, mc.options, mc.value, v => { if (v !== '') acts.change([b], 'model', v, false) }),
          pick(`effort-${b.id}`, ec.options, ec.value, v => { if (v !== '') acts.change([b], 'effort', v, false) })),
        !canPick && T([modelLabel(b.model) || 'Model unknown', b.effort ? `${levelName(b.effort)} effort` : ''].filter(Boolean).join(' · '), { size: 'caption', color: c.faint }),
        wait !== '' && T(`${wait} ${when}. Now on ${[isLate.model ? modelLabel(b.model) || 'an unknown model' : '', isLate.effort ? (b.effort ? levelName(b.effort) : 'an unknown level') : ''].filter(Boolean).join(', ')}.`, { size: 'caption', color: c.hold }),
        b.want?.no && T(b.want.no, { size: 'caption', color: c.slow }),
      ], { rowGap: 'xs' })
    }
    // What it needs from you, in full, and your answer to it.
    const ask = (n: Need) => {
      const wide = (key: string, label: string, note: string, isOn: boolean, press: () => void) => Button({ key, label: note ? `${label}: ${note}` : label, plain: true, onPress: press, children: [
        Box({ flexDirection: 'column', backgroundColor: isOn ? (m.look === 'dark' ? '#5A4417' : '#FFE3A8') : c.lift, borderStyle: 'round', borderColor: isOn ? c.ask : c.line, paddingX: 'md', paddingY: 'xs', children: [T(label, { size: 'footnote', weight: 'semibold', color: c.text }), note !== '' && T(note, { size: 'caption' })].filter(Boolean) }),
      ] })
      const rows = n.body.split('\n')
      const isLong = !isOpen && n.kind !== 'question' && rows.length > 40
      const body = isLong ? rows.slice(0, 40).join('\n') : n.body
      const has = m.picks.get(n.id) ?? {}
      const list = n.questions ?? []
      const isOne = list.length === 1 && !list[0]!.isMany
      const isWhole = list.every(q => (has[q.q] ?? []).length > 0)
      // The app draws a field of one line about 24 letters wide, whatever room there is: its hint has to fit that.
      const typed = (key: string, label: string, submitLabel: string, onSubmit: (text: string) => void) => Input({ key: `${key}-${n.id}`, label: '', placeholder: label, submitLabel, onSubmit: (text: string) => { if (text.trim()) onSubmit(text) } })
      const answers = (more: Record<string, string> = {}) => ({ act: 'answers' as const, answers: { ...Object.fromEntries(list.map(q => [q.q, (has[q.q] ?? []).join(', ')])), ...more } })
      const send = (x: Omit<Reply, 'at'>) => acts.answer(b, n, x)
      return col([
        T(n.by ? `${n.head} (its helper: ${n.by})` : n.head, { size: 'footnote', weight: 'semibold', color: c.ask }),
        n.why && T(n.why, { size: 'caption' }),
        n.kind !== 'question' && n.body !== '' && Box({ flexDirection: 'column', backgroundColor: m.look === 'dark' ? '#14161F' : '#FFFFFF', borderStyle: 'round', borderColor: c.line, paddingX: 'md', paddingY: 'sm', ...(n.kind === 'permit' ? { mono: true } : {}), children: [T(body, { size: 'caption', color: c.text })] }),
        isLong && T(`and ${rows.length - 40} more lines. Press the card to read them all before you allow it.`, { size: 'caption', color: c.ask }),
        ...(m.sent.has(n.id) && !n.isStuck ? [T('Your answer is on its way.', { size: 'footnote', color: c.ok })]
          : n.isStuck || n.kind === 'other' ? [T(n.isStuck ? 'Your answer did not reach it from here. The app wants this one answered in the session.' : 'The app takes the answer to this one only in the session.', { size: 'caption' })]
          : n.kind === 'permit' ? [
            row([pill(`yes-${n.id}`, 'Allow', () => send({ act: 'allow' }), true), pill(`no-${n.id}`, 'Deny', () => send({ act: 'deny' }))]),
            ...(n.wider ?? []).map(w => wide(`wider-${n.id}-${w.n}`, w.label, '', false, () => send({ act: 'wider', n: w.n }))),
            typed('nowhy', 'Or deny and say why', 'Deny', text => send({ act: 'deny', text })),
          ]
          : n.kind === 'plan' ? [
            row([pill(`yes-${n.id}`, 'Approve the plan', () => send({ act: 'allow' }), true), pill(`no-${n.id}`, 'Keep planning', () => send({ act: 'deny' }))]),
            typed('nowhy', 'Or what to change', 'Send', text => send({ act: 'deny', text })),
          ]
          : n.kind === 'question' ? [
            ...list.flatMap((q, i) => [
              T(q.isMany ? `${q.q} (pick any number)` : q.q, { size: 'footnote', color: c.text }),
              ...q.options.map((o, k) => wide(`opt-${n.id}-${i}-${k}`, o.label, o.note, (has[q.q] ?? []).includes(o.label), () => (isOne ? send({ act: 'answers', answers: { [q.q]: o.label } }) : acts.pick(n, q.q, o.label, q.isMany)))),
              isOne ? typed('own', 'Or your own answer', 'Answer', text => send({ act: 'answers', answers: { [q.q]: text } }))
                : typed(`own${i}`, (has[q.q] ?? []).some(x => !q.options.some(o => o.label === x)) ? `Yours: ${has[q.q]!.join(', ')}`.slice(0, 60) : 'Or in your own words', 'Use', text => acts.pick(n, q.q, text.trim(), false)),
            ]),
            !isOne && (isWhole ? row([pill(`send-${n.id}`, list.length > 1 ? 'Send the answers' : 'Send the answer', () => send(answers()), true)]) : T('Pick an answer for each, then send them together.', { size: 'caption' })),
          ]
          : [typed('own', 'Write your answer', 'Answer', text => send({ act: 'text', text }))]),
      ], { key: `need-${n.id}`, rowGap: 'xs' })
    }
    const wanting = isAsk ? m.needs.get(b.id) ?? [] : []
    // Demands typed here, and what became of them.
    const mine = m.demands.get(b.id) ?? []
    const demands = () => {
      const at = (d: Demand) => {
        const ms = time?.adds[d.id]?.ms
        const plan = d.steps ? `${d.steps.length} ${d.steps.length === 1 ? 'step' : 'steps'}` : d.plan === 'planning' && m.now - d.at < 15_000 ? 'planning its steps' : ''
        const word =
          d.state === 'listed' ? 'in its step list'
          : d.state === 'done' ? 'picked up, and its reply is over'
          : d.state === 'taken' ? 'picked up'
          : d.state === 'failed' ? `not picked up: ${d.why ?? 'it did not go through'}`
          : d.isUnsure ? 'handed over, but nothing confirms it yet'
          : d.state === 'sent' ? 'handed over, waiting to see it arrive'
          : d.state === 'waiting' && d.tries ? `saved, trying again (${d.why ?? 'it did not go through'})`
          : isHeld || b.isCut ? 'saved, waits for Resume' : isAsk ? 'saved, waits for your answer' : hand ? 'saved, waits for the handoff to end' : 'saved, goes in after the present action'
        return [word, d.state === 'listed' || d.state === 'done' || d.state === 'failed' ? '' : plan, ms !== undefined && ms > 0 ? left(ms) : ''].filter(Boolean).join(' · ')
      }
      const isIn = (d: Demand) => d.state === 'taken' || d.state === 'listed' || d.state === 'done'
      const isBad = (d: Demand) => d.state === 'failed' || d.isUnsure === true
      return col([
        ...mine.map(d => col([
          row([
            Box({ flexShrink: 0, children: [T(isIn(d) ? '✓' : isBad(d) ? '!' : '◷', { size: 'footnote', color: isIn(d) ? c.ok : isBad(d) ? c.slow : c.ask })] }),
            Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: [T(d.text, { room: inner - 16 * letter, size: 'footnote', color: c.text, ...(isOpen ? {} : { maxLines: 2 }) }), T(at(d), { room: inner - 16 * letter, size: 'caption', color: isBad(d) ? c.slow : c.faint, tabular: true })] }),
            (d.state === 'waiting' || isBad(d)) && row([isBad(d) && pill(`again-${d.id}`, 'Send again', () => acts.again(d.id)), pill(`undo-${d.id}`, 'Remove', () => acts.drop(b.id, d.id))]),
          ], { alignItems: 'flex-start', ...(isNarrow && isBad(d) ? { flexWrap: 'wrap' } : {}) }),
        ], { rowGap: 'xs' })),
        ...m.unsaved.filter(x => x.sid === b.id).map(x => col([
          T(`Not saved, so not sent: ${x.why}`, { size: 'caption', color: c.slow }),
          T(x.text, { size: 'footnote', color: c.text, maxLines: 6 }),
          row([pill(`resave-${b.id}`, 'Try again', () => acts.add(b, x.text, x.isFirst)), pill(`copy-${b.id}`, 'Copy', () => acts.copy(x.text)), pill(`forget-${b.id}`, 'Remove', () => acts.keep(x.text))]),
        ], { rowGap: 'xs' })),
        // A new key after each one empties the field without touching what you are typing meanwhile.
        !isTerm && addBox(isOpen ? 2 : 1),
      ], { rowGap: 'xs' })
    }
    // Going on and restarting, where only you can say so.
    const again = (b.go?.no || m.revivals.get(b.id)?.no) && row([pill(`more-${b.id}`, b.go?.no ? 'Go on' : 'Restart', () => acts.go(b), true), T(b.go?.no ? 'Goes on where it stopped. Your answer in the session does the same.' : 'Opens it again where it left off.', { room: inner - 10 * letter, size: 'caption', color: c.faint })])
    const isMine = isAsk && wanting.every(n => n.isStuck || n.kind === 'other')
    const kitT = { ...kit, T }, told = news(kitT, m.moves, b, m.now, acts.move), extra = moreBox(kitT, m.moves, b, placed.cards.map(x => x.b.id), acts.move)
    const visit = !isSelf && m.canOpen && pill(`go-${b.id}`, isMine ? 'Answer it' : isMany && !isOpen && !isTerm ? 'Open' : 'Open session', () => acts.jump(b), isMine)
    const under = roots.has(b.id)
    /** In a terminal: everything you can do with this session, in three or four rows that stand in the same place on every card. */
    const buttons = () => col([
      laneIn(cols - 6)('Run', [toggle, handoff, archive], 18),
      laneIn(cols - 6)('Open', toolRow({ ...kitT, row: (l: any[]) => l }, m.moves, b, visit, acts.move), 18),
      engine(), crew(b),
    ], { key: `do-${b.id}` })
    // In a terminal every session keeps its whole card, however many there are: no button of one is ever folded away.
    if (isMany && !isOpen && !under && !isTerm) {
      const said = b.says?.[b.says.length - 1]
      const isTrouble = mine.some(d => d.state === 'failed' || d.isUnsure) || m.unsaved.some(x => x.sid === b.id)
      const no = b.go?.no?.why ?? m.revivals.get(b.id)?.no
      const doing = isBusy && !isAsk ? b.doing?.what : undefined
      // What it does this very moment, from its own tool calls: never a sentence it wrote a while ago.
      const acts_ = b.acts?.list ?? [], top = acts_[acts_.length - 1]
      const live = !isBusy || isAsk ? undefined
        : said?.isLive ? `▸ ${said.text.replace(/\s+/g, ' ').slice(-220)}`
        : top && top.ms === undefined ? `▸ Now: ${top.what}${b.doing ? ` · ${ticking(Math.max(0, m.now - b.doing.since))}` : ''}`
        : top ? `▸ Thinking after: ${top.what} (took ${ticking(top.ms!)})`
        : doing ? `▸ Now: ${doing}` : '▸ Thinking or writing'
      // One thing at a time, by what matters most. A question is answered on the card, one press away.
      const [latest, latestTone] =
        isTrouble ? ['A demand was not picked up. Press to see it.', c.slow]
        : isAsk ? [`${line}${wanting.length > 0 && !isDrawn ? ' · Press to answer' : ''}`, c.ask]
        : no ? [`Stands still: ${no}. Press to go on.`, c.ask]
        : mood === 'plain' && isWaiting(b) ? [aside, c.soft]
        : !isStep && line !== b.doing?.what ? [[line, isHeld ? '' : third].filter(Boolean).join(' · '), isHeld ? c.hold : c.soft]
        : live ? [live, c.text]
        : said ? [`${clock(said.at)}  ${said.text.replace(/\s+/g, ' ').slice(0, 300)}`, c.soft]
        : [b.doing?.what || third, c.soft]
      const lined = lineOf({
        id: b.id, title: b.title, kind: s.kind, mood, pct: s.pct, big, small: isAsk && wanting.length > 0 ? 'press to answer' : more || small || '',
        tone: staleFor(b, m.now) !== undefined ? c.faint : isAsk ? c.ask : isHeld ? c.hold : mood === 'done' ? c.ok : c.text,
        step: oldWords(b, m.now) ? `${oldWords(b, m.now)}. ${stepLine || where.word}` : stepLine || where.word, marks, latest: latest!, latestTone, ...(isTerm ? { ahead: aheadOf(b.steps, added.length, added.filter(x => x.isFirst).map(x => x.text)) } : {}),
        press: () => acts.toggle(b.id),
        ...(liveN => (liveN === undefined ? {} : { live: liveWords(liveN) }))(crewCount(m.crew, b, m.now, STALE)),
      }, [archive, handoff, toggle], { ui, T: N, L, c, look: m.look, columns, letter, canSvg, share })
      // A question stands in a frame of its own colour, so it is seen to belong to the line above it.
      const below = [...wanting.map(n => Box({ key: `frame-${n.id}`, flexDirection: 'column', backgroundColor: c.askCard, borderStyle: 'round', borderColor: c.askLine, paddingX: 'md', paddingY: 'sm', children: [ask(n)] })), again, addBox(), ...told, extra, ...(isTerm ? [Box({ key: `every-${b.id}`, flexDirection: 'column', paddingLeft: 2, children: everyStep() })] : [])].filter(Boolean)
      return below.length > 0 ? Box({ key: `low-${b.id}`, flexDirection: 'column', rowGap: 'xs', children: [lined, ...below] }) : lined
    }
    return Box({
      key: `box-${b.id}`,
      flexDirection: 'column', backgroundColor: isAsk ? c.askCard : isHeld ? c.holdCard : c.card, borderStyle: 'round', borderColor: isAsk ? c.askLine : isHeld ? c.holdLine : c.line, paddingX: 'md', paddingY: 'sm', rowGap: 'sm',
      children: [
        roomy(`head-${b.id}-${isOpen}`, head),
        // Opened, each mark says its step under the pointer.
        isOpen && marks.length > 0 && canSvg && Box({ key: `strip-${b.id}`, flexDirection: 'column', children: [Svg({ source: strip(marks, color, m.look, inner - 8, isDrawn ? 22 : 14, [...b.steps.filter(x => x.status !== 'skip').map(x => x.text), ...added.map(x => x.text)]), alt: `${s.done} of ${s.total + added.length} steps done`, height: isDrawn ? 22 : 14, isInteractive: true })] }),
        ...wanting.map(ask),
        // Why it stands still is said right above: what sets it going again stands here, never under a list of hundreds of steps.
        ...(isTerm ? [goldLine(), again, buttons(), addBox()] : [again]),
        ...told,
        isTerm && extra,
        ...work(),
        roomy(`kids-${b.id}-${isOpen}`, kidsUnder(s, cols), letter + 12),
        isOpen && col([T(facts, { size: 'caption', color: c.faint }), why !== '' && T(why, { size: 'caption', color: c.faint })]),
        !isTerm && Box({ flexDirection: 'row', columnGap: 'sm', children: isNarrow ? [handoff, toggle] : [archive, handoff, toggle] }),
        !isTerm && isNarrow && Box({ flexDirection: 'row', children: [archive] }),
        !isTerm && toolRow(kitT, m.moves, b, visit, acts.move),
        !isTerm && extra,
        !isTerm && crew(b),
        ...(isDrawn && isSplit && inner >= 1800 ? [Box({ key: `foot-${b.id}`, flexDirection: 'row', columnGap: 'lg', alignItems: 'flex-end', children: [engine(), demands()].map((x, i) => Box({ width: i ? '45%' : '55%', flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: [x] })) })] : isTerm ? [demands()] : [engine(), demands()]),
        isOpen && roomy(`tail-${b.id}`, col([trustBox({ T, col, c }, b, due, m.limits, m.now), spentCard({ T, c }, b), trailBox({ T, col, c }, b.id, b.trail, s.isGone)], { rowGap: 'sm' }), 2 * (letter + 10)),
        isSelf ? isOpen && row([T('You are in this session.', { room: inner - 10 * letter, size: 'caption', color: c.faint }), (isMany || under) && pill(`shut-${b.id}`, 'Close', () => acts.toggle(b.id))]) : isOpen && (isMany || under) && row([pill(`shut-${b.id}`, 'Close', () => acts.toggle(b.id))]),
      ].filter(Boolean),
    })
  }

  // ---- what it started ----
  const kidOf = (x: Seen): Kid => {
    const w = whereOf(x.b.steps), l = x.time && agree(x.time, x.b.steps, [])
    return {
      id: x.b.id, kind: 'session', name: x.b.title, model: x.b.model, since: x.b.startedAt, pct: x.pct, left: x.mood === 'work' || x.mood === 'plain' ? l?.total : undefined,
      state: x.mood === 'ask' ? 'wait' : x.mood === 'hold' ? 'stopped' : x.mood === 'done' || x.mood === 'rest' ? 'done' : 'work',
      doing: x.mood === 'ask' ? x.b.ask ?? 'It asked you something' : w.of ? `${w.word}${w.name ? `: ${w.name}` : ''}` : x.b.doing?.what,
      ...(w.of ? { done: w.done, of: w.of } : {}),
    }
  }
  function kidsUnder(s: Seen, cols: number, isBrief = false): any {
    const top = new Set(atTop(s).map(k => k.id)), kids = top.size > 0 ? s.kids.filter(k => !top.has(k.id)) : s.kids
    if (kids.length === 0) return undefined
    const by = new Map(childrenOf(s.b.id).map(x => [x.b.id, x])), key = 'k:' + s.b.id
    const isOpen = nav.find !== '' || isUnfolded(nav, key, true)
    return kidRows(s.b.id, kids, isOpen, {
      fold: () => acts.fold(key, !isOpen),
      open: k => (by.has(k.id) ? () => acts.toggle(k.id) : undefined),
      instead: k => (by.has(k.id) && nav.cards.has(k.id) ? card(by.get(k.id)!, cols - 8) : undefined),
      buttons: k => {
        const x = by.get(k.id)
        if (!x) return []
        const isRun = x.press === 'run' || x.press === 'resuming'
        return [
          { key: `arch-${k.id}`, label: `Archive ${k.name}`, text: m.archiving.has(k.id) ? 'Archiving…' : 'Archive', press: m.archiving.has(k.id) ? undefined : () => acts.archive(x.b) },
          { key: `hold-${k.id}`, label: `${isRun ? 'Resume' : 'Pause'} ${k.name}`, text: x.press === 'pausing' ? 'Pausing…' : x.press === 'resuming' ? 'Resuming…' : isRun ? 'Resume' : 'Pause', press: x.press === 'pause' ? () => acts.hold([x.b]) : x.press === 'run' ? () => acts.run([x.b]) : undefined },
        ]
      },
    }, { ui: { Box, Button, Svg, Text }, T: N, c, look: m.look, now: m.now, columns: cols, canSvg, isDrawn, letter, isBrief })
  }
  for (const s of seen) s.kids = [...childrenOf(s.b.id).map(kidOf), ...kidsOf(s.b, m.runs)]
  const share = shareOf(seen.map(s => s.b.title), columns, letter)
  const one = (s: Seen) => {
    const isLow = isMany && !isTerm && !nav.cards.has(s.b.id)
    return Box({ key: `fam-${s.b.id}`, flexDirection: 'column', rowGap: 'xs', children: [isLow ? roomy(`low-${s.b.id}`, card(s)) : card(s), isLow && roomy(`lowkids-${s.b.id}`, kidsUnder(s, columns, true), 2 * (letter + 12))].filter(Boolean) })
  }

  // ---- groups ----
  const isFound = (s: Seen) => nav.find === '' || isHit(s.b.title, nav.find) || s.kids.some(k => k.kind === 'session' && isHit(k.name, nav.find))
  const found = placed.cards.filter(isFound)
  const turn = (isOpen: boolean, color: string) => (canSvg ? Svg({ source: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12" width="12" height="12"><path d="${isOpen ? 'M2 4L6 8.4L10 4' : 'M4 2L8.4 6L4 10'}" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`, alt: '', width: mark, height: mark }) : T(isOpen ? '▾' : '▸', { color }))
  const INKS: Record<Group, string> = { ask: c.ask, work: m.look === 'dark' ? SPIRITS[0]!.b : SPIRITS[0]!.c, wait: m.look === 'dark' ? '#6FE3E1' : '#0C7C80', hold: c.hold, rest: c.soft }
  const groupBox = (g: Group) => {
    const list = found.filter(s => s.b.id !== m.self && spots.get(spotId(s))!.group === g)
    if (list.length === 0) return undefined
    const isOpen = nav.find !== '' || isUnfolded(nav, 'g:' + g, true)
    const about = isOpen ? '' : list.map(s => s.b.title).join(', ')
    return Box({ key: 'grp-' + g, flexDirection: 'column', rowGap: isDrawn ? 'xs' : 'sm', children: [
      Button({ key: `group-${g}`, label: `${GROUP_NAME[g]}, ${list.length}. ${isOpen ? 'Fold' : 'Show'}`, plain: true, onPress: () => acts.fold('g:' + g, !isOpen), children: [row([
        turn(isOpen, INKS[g]),
        Box({ flexShrink: 0, children: [L(`${GROUP_NAME[g]}  ${list.length}`, { size: 'heading', weight: 'bold', color: INKS[g], tabular: true })] }),
        about !== '' && Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T(about, { size: 'footnote', color: c.soft, wrap: 'truncate-end', ...(isDrawn ? { room: columns * 8 - 120 - breadth(`${GROUP_NAME[g]}  ${list.length}`, letter * 1.15) } : {}) })] }),
      ], { paddingY: 'xs' })] }),
      ...(isOpen ? list.map(one) : []),
    ] })
  }
  const finder = isMany && row([
    Box({ width: isWide ? '40%' : '60%', flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: [Input({ key: `find-${nav.findNo}`, label: '', placeholder: 'Find a session', submitLabel: 'Find', onInput: (text: string) => acts.find(text), onSubmit: (text: string) => acts.find(text) })] }),
    nav.find !== '' && Box({ flexShrink: 1, minWidth: 0, children: [T(`${found.length} of ${seen.length} with "${nav.find.slice(0, 24)}"`, { size: 'footnote', color: found.length ? c.text : c.ask, ...(isDrawn ? { room: 24 * letter } : {}) })] }),
    nav.find !== '' && Box({ flexShrink: 0, children: [pill('unfind', 'Show all', acts.unfind)] }),
    nav.cards.size > 1 && Box({ flexShrink: 0, children: [pill('shut-all', isNarrow ? 'Close all' : `Close all ${nav.cards.size} cards`, acts.shutAll)] }),
  ])
  /** One line that holds a whole part of the panel you rarely need. */
  const drawer = (key: string, title: string, about: string, body: () => any[], tone = c.soft) => {
    const isOpen = isUnfolded(nav, 'box:' + key, false)
    return Box({ key: 'sec-' + key, flexDirection: 'column', rowGap: 'sm', children: [
      Button({ key: `fold-${key}`, label: `${title}: ${about}. ${isOpen ? 'Fold' : 'Show'}`, plain: true, onPress: () => acts.fold('box:' + key, !isOpen), children: [row([
        turn(isOpen, c.soft), Box({ flexShrink: 0, children: [L(title, { size: 'body', weight: 'semibold', color: c.text })] }),
        Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T(about, { size: 'footnote', color: tone, wrap: 'truncate-end' })] }),
      ], { backgroundColor: c.card, borderStyle: 'round', borderColor: c.line, paddingX: 'md', paddingY: 'xs' })] }),
      ...(isOpen ? body().filter(Boolean) : []),
    ] })
  }
  const sec = (key: string, children: any[], p: Record<string, unknown> = {}) => { const l = children.filter(Boolean); return l.length > 0 && Box({ key: 'sec-' + key, flexDirection: 'column', rowGap: 'sm', ...p, children: l }) }

  // ---- bottom ----
  const names: Record<string, string> = { seven_day: 'This week', five_hour: 'These 5 hours' }
  const day = (t: number) => `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(t).getDay()]} ${clock(t)}`
  const gauges = ['seven_day', 'five_hour'].flatMap(k => m.limits.filter(l => l.kind === k)).map(l => {
    const isAnew = l.resets !== undefined && l.resets <= m.now
    const used = Math.round(l.pct)
    const age = m.now - l.at
    const note = isAnew ? `began anew at ${day(l.resets!)}; the new figure comes with the next answer`
      : [l.resets ? `resets ${l.resets - m.now < 20 * 3_600_000 ? clock(l.resets) : day(l.resets)}` : '', age > 150_000 ? `last checked ${left(age)} ago` : ''].filter(Boolean).join(', ')
    return col([
      row([T(names[l.kind]!, { size: 'caption', weight: 'semibold', color: c.text }), T(isAnew ? '' : `${used}% used, ${Math.max(0, 100 - used)}% left`, { size: 'caption', color: used >= 85 ? c.slow : c.text, tabular: true })], { justifyContent: 'space-between' }),
      canSvg && Svg({ source: gauge(isAnew ? 0 : l.pct / 100, used >= 85 ? '#F5794E' : SPIRITS[4]!.b, m.look, Math.round(isNarrow ? px - 40 : px / 2 - 40)), alt: `${used}% used` }),
      isTerm && barOf(isAnew ? 0 : l.pct / 100, used >= 85 ? '#F5794E' : SPIRITS[4]!.b, isNarrow ? columns - 8 : Math.floor(columns / 2) - 6, { Box, T: N, c }),
      note !== '' && T(note, { size: 'caption', color: c.faint, tabular: true }),
    ], { flexGrow: 1, flexShrink: 1, minWidth: 0, rowGap: 'xs' })
  })
  const r = record(m.learned)
  const proof = r
    ? `Checked against ${r.n} finished estimates: typically off by ${r.factor.toFixed(1)} times, and ${Math.round(r.held * 100)}% were done by the time shown.`
    : 'Still learning your pace. Its real accuracy shows here once some lists are finished.'

  const thousand = (n: number) => (n < 1000 ? String(Math.round(n)) : `${Math.round(n / 1000)}k`)
  const k = m.keeping.cost
  const goes = m.keeping.isOn
    ? `Sessions go on by themselves until every step is done. Your Stop, Pause, handoff or Archive ends that, and a question waits for you. ${k?.n ? `${k.n} so far. Each sent about ${thousand(k.fresh / k.n)} new tokens and read ${thousand(k.cached / k.n)} of the chat again from the cache.` : 'Each one sends a message of about 130 tokens the first time and 45 after that, and reads the chat again from the cache.'}`
    : 'Sessions stop where their reply ends, also with steps left.'

  // Updates load by themselves. This says how far one has got.
  const mods = m.beats.filter(b => b.ver !== undefined && !b.isNew && m.now - b.at <= STALE)
  const olds = mods.filter(b => b.app?.split('@')[0] !== m.version).length
  const running = `Lanterns ${m.version}${mods.length === 0 ? '' : olds === 0 ? `, in ${mods.length === 1 ? 'the one running session' : `all ${mods.length} running sessions`}` : `, in ${mods.length - olds} of ${mods.length} running sessions. The others switch by themselves, at the latest with their next message`}.`

  const l_ = m.looking
  // Why a newer version is not here, in plain words.
  const blocked = !m.isUpdating || !l_ ? ''
    : l_.isOut ? 'This copy does not stand in your skills folder, so it cannot update itself. Run the install line once.'
    : l_.state === 'trying' && l_.to && l_.to !== m.version ? `Lanterns ${l_.to} is in place. This session takes it by itself when its reply ends.`
    : l_.fails > 1 && l_.err ? `New versions cannot be read right now: ${l_.err}.`
    : m.updated?.isBack ? `${m.updated.v === '?' ? 'The newest version' : m.updated.v} was not taken: ${m.updated.why ?? 'it did not load'}. ${m.version} goes on.` : ''
  const lost = m.lost.length > 0 && Box({
    flexDirection: 'column', backgroundColor: c.askCard, borderStyle: 'round', borderColor: c.askLine, paddingX: 'md', paddingY: 'sm', rowGap: 'xs',
    children: [
      T(m.lost.length === 1 ? 'A demand was not picked up' : `${m.lost.length} demands were not picked up`, { size: 'footnote', weight: 'semibold', color: c.ask }),
      ...m.lost.map(({ id, d, isThere }) => col([
        T(d.text, { size: 'footnote', color: c.text, maxLines: 4 }),
        T(d.isUnsure ? 'It was handed over, but nothing confirms that it arrived.' : d.why ? `Because ${d.why}.` : isThere ? 'Its session is open and at rest. It goes in with your next message there.' : 'Its session is closed. It goes in by itself once that opens again.', { size: 'caption', color: c.faint }),
        row([pill(`copy-${d.id}`, 'Copy', () => acts.copy(d.text)), pill(`undo-${d.id}`, 'Remove', () => acts.drop(id, d.id))]),
      ], { rowGap: 'xs' })),
    ],
  })

  const queue = lineBox(m.line, seen.map(s => ({ b: s.b, kind: s.kind, mood: s.mood, pct: s.pct, ms: s.time?.total })), acts.line, { Box, Button, Svg: canSvg ? Svg : undefined, T: isDrawn ? (text: string, p: Record<string, unknown> = {}) => L(text, { room: columns * 8 - 80 - 11 * letter, ...p }) : N, row, col, pill, c, look: m.look, now: m.now, isNarrow })
  const meters = gauges.length > 0 && Box({ flexDirection: isNarrow ? 'column' : 'row', columnGap: 'lg', rowGap: 'sm', backgroundColor: c.card, borderStyle: 'round', borderColor: c.line, paddingX: 'md', paddingY: 'sm', children: gauges })
  const cellOf = (x: any, width: string) => x && Box({ flexGrow: 1, flexShrink: 1, width, minWidth: 0, flexDirection: 'column', children: [x] })
  // Everything for all sessions, in as few rows as there is room for: the sessions come first.
  /** Nothing to act on right now: the button keeps its place, without its colour. */
  const idleKey = (key: string, kind: 'pause' | 'run', text: string) => Button({ key, label: `${text}: nothing to do right now`, plain: true, onPress: () => {}, children: [Box({ flexDirection: 'row', justifyContent: 'center', columnGap: 'sm', backgroundColor: c.lift, borderStyle: 'round', borderColor: c.line, paddingX: 'md', children: [N(SIGN[kind]!, { color: c.faint }), N(text, { color: c.faint })] })] })
  /** In the app: a row with its name before it, as in a terminal. `isEven`: its buttons share the width. */
  const appLane = (name: string, cells: any[], isEven = false) => {
    const l = cells.filter(Boolean)
    const named = T(name, { size: 'footnote', color: c.soft, weight: 'semibold' })
    const body = Box({ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 'sm', rowGap: 'xs', ...(isNarrow ? {} : { flexGrow: 1, flexShrink: 1, minWidth: 0 }), children: isEven ? l.map(x => cellOf(x, `${Math.floor(92 / l.length)}%`)) : l })
    return l.length > 0 && (isNarrow ? col([named, body], { key: `lane-${name}`, rowGap: 'xs' }) : Box({ key: `lane-${name}`, flexDirection: 'row', alignItems: 'center', columnGap: 'sm', children: [Box({ width: LANE + 2, flexShrink: 0, children: [named] }), body] }))
  }
  const forAll = isTerm
    ? [
        laneIn(columns - 6)('Run', [holdAll ?? idleKey('pause-none', 'pause', 'Pause all'), runAll ?? idleKey('resume-none', 'run', 'Resume all')], 27),
        laneIn(columns - 6)('Hand off', [wide('handall', 'hand', m.look === 'dark' ? '#6FE3E1' : '#0C7C80'), wide('alloff', 'off', m.look === 'dark' ? '#FF9E9E' : '#B3353F')], 27),
        laneIn(columns - 6)('Tidy up', [clearing, cleaning], 27),
      ]
    : [appLane('Run', [holdAll ?? idleKey('pause-none', 'pause', 'Pause all'), runAll ?? idleKey('resume-none', 'run', 'Resume all')], true), appLane('Hand off', [wide('handall', 'hand', m.look === 'dark' ? '#6FE3E1' : '#0C7C80'), wide('alloff', 'off', m.look === 'dark' ? '#FF9E9E' : '#B3353F')], true), appLane('Tidy up', [clearing, cleaning], true)]
  const allRows = (): any[] => {
    const tools = seen.length > 0 && topRow({ ...kit, lane: isTerm ? laneIn(columns - 6) : (name, l) => appLane(name, l) }, m.moves, seen, placed.hidden, acts.move)
    const agents = seen.length > 0 && (isTerm ? crew() : m.crew && acts.crew && appLane('Sub-agents', [crew()]))
    if (isTerm) return [...forAll, engines, agents, tools]
    // Side by side where there is room: what acts on the sessions on the left, what they run on on the right.
    const isPaired = columns >= 150
    const left = col(forAll, { rowGap: 'xs', ...(isPaired ? { width: '50%', flexGrow: 1, flexShrink: 1, minWidth: 0 } : {}) }), right = col([engines, agents], { rowGap: 'xs', ...(isPaired ? { width: '50%', flexGrow: 1, flexShrink: 1, minWidth: 0 } : {}) })
    return [isPaired ? Box({ flexDirection: 'row', columnGap: 'lg', alignItems: 'flex-start', children: [left, right] }) : col([left, right], { rowGap: 'xs' }), tools]
  }
  const lineWords = m.line?.isOn ? `On: ${m.line.most === 1 ? 'one session' : `${m.line.most} sessions`} at a time, ${m.line.list.filter(p => p.state === 'wait').length} waiting` : 'Off: sessions run side by side'
  const settings = () => [
    row([
      Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T(`The panel is ${m.look}.`, { size: 'caption', color: c.faint })] }),
      Box({ flexShrink: 0, children: [pill('look', m.look === 'dark' ? 'Light' : 'Dark', acts.look)] }),
    ]),
    row([
      Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T(m.isFine ? 'Detailed steps are on: each session is asked once for a finely cut list, about 90 tokens. Each demand you add is cut into steps at the press, with no model and no wait.' : 'Detailed steps are off: sessions write their lists as they like.', { size: 'caption', color: c.faint })] }),
      Box({ flexShrink: 0, children: [pill('fine', m.isFine ? 'Turn off' : 'Turn on', acts.fine)] }),
    ]),
    row([
      Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T(goes, { size: 'caption', color: c.faint })] }),
      Box({ flexShrink: 0, children: [pill('goon', m.keeping.isOn ? 'Turn off' : 'Turn on', acts.keepOn)] }),
    ]),
    T(proof, { size: 'caption', color: c.faint }),
    row([
      Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T([running, m.isUpdating ? 'New versions install themselves.' : 'New versions do not install themselves.', m.updated && !m.updated.isBack ? `Updated to ${m.updated.v} at ${clock(m.updated.at)}.` : ''].filter(Boolean).join(' '), { size: 'caption', color: c.faint })] }),
      Box({ flexShrink: 0, children: [pill('updates', m.isUpdating ? 'Turn off' : 'Turn on', acts.updates)] }),
    ]),
    row([Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T('Copies which parts have worked on this computer, with no names or chat text.', { size: 'caption', color: c.faint })] }), Box({ flexShrink: 0, children: [pill('check', 'Copy check', acts.check)] })]),
  ]
  // ---- send to one session ----
  /** Opens its card and brings it into view, out of whatever hides it: a folded group, the search, the choice of cards. */
  const showCard = (b: Beat) => {
    const root = roots.get(b.id), top = seen.find(s => s.b.id === (root ?? b.id))
    if (top && isMany) acts.fold('g:' + spots.get(spotId(top))!.group, true)
    if (root) acts.fold('k:' + root, true)
    if (top && !isFound(top)) acts.unfind()
    if (top && !placed.cards.includes(top)) acts.move({ do: 'show', show: 'every' })
    if (!nav.cards.has(b.id)) acts.toggle(b.id)
    acts.show('box-' + b.id)
  }
  const ownCard = placed.cards.find(s => s.b.id === m.self && (!isMany || isFound(s)))
  const quick = seen.length > 0 && Box({ key: 'quick', flexDirection: 'column', backgroundColor: c.card, borderStyle: 'round', borderColor: c.line, paddingX: isTerm ? 1 : 'md', ...(isTerm ? {} : { paddingY: 'sm' }), children: [pile(showCard)] })
  // Each part has a name that stays. So a note that comes or goes moves nothing but itself, and the app keeps your place in the panel.
  return Box({
    flexDirection: 'column', backgroundColor: c.page, paddingX: isNarrow ? 'sm' : 'md', paddingY: 'md', rowGap: 'sm',
    children: [
      sec('demo', [m.isDemo && row([T('Sample data', { color: c.ask, size: 'footnote', weight: 'semibold' }), pill('leave-demo', 'Show my sessions', acts.leaveDemo)], { justifyContent: 'space-between' })]),
      sec('news', [m.news !== '' && Box({ flexDirection: 'row', columnGap: 'sm', alignItems: 'center', backgroundColor: c.lift, borderStyle: 'round', borderColor: c.line, paddingX: 'md', paddingY: 'xs', children: [Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T(`New in ${m.version}: ${m.news}`, { size: 'footnote', color: c.text })] }), Box({ flexShrink: 0, children: [pill('news', 'OK', acts.seen)] })] })]),
      sec('top', [top, isNarrow && nameRow, total, !isTerm && spentTop({ T, c }, seen.map(s => s.b), m.limits, m.now)]),
      sec('quick', [roomy('quick', quick)]),
      sec('all', [Box({ key: 'all-box', flexDirection: 'column', backgroundColor: c.card, borderStyle: 'round', borderColor: isTerm ? c.hold : c.line, ...(isTerm ? { paddingX: 1 } : { paddingX: isNarrow ? 'sm' : 'md', paddingY: 'sm', rowGap: 'xs' }), children: [isTerm ? N('For all sessions', { color: c.hold, weight: 'bold' }) : T('For all sessions', { color: c.text, size: 'footnote', weight: 'bold' }), ...allRows()].filter(Boolean) })]),
      sec('said', [roomy('said', said)]),
      sec('lost', [roomy('lost', lost)]),
      sec('race', [roomy('race', sky)]),
      sec('find', [finder]),
      seen.length === 0 && col([canSvg && Svg({ source: unlit(m.look), alt: 'An unlit lantern', width: 120, height: 120 }), T('Sessions show here by themselves while they run.', { size: 'footnote' })], { key: 'sec-empty', alignItems: 'center', rowGap: 'sm', paddingY: 'lg' }),
      // The session this panel stands in comes first, with its own steps, whatever the others do.
      sec('own', [ownCard && one(ownCard)]),
      sec('list', isMany ? GROUPS.map(groupBox) : placed.cards.filter(s => s !== ownCard).map(one), { rowGap: isMany && isDrawn ? 'xs' : 'sm' }),
      sec('day', [dayBox({ T, col, pill, c }, m.day, m.open, acts.toggle)]),
      isMany && seen.length >= 8 && Box({ key: 'sec-up', flexDirection: 'row', justifyContent: 'center', children: [pill('to-top', 'Back to the top', () => acts.show('sec-top'))] }),
      isTerm && sec('spent', [spentTop({ T, c }, seen.map(s => s.b), m.limits, m.now)]),
      sec('limits', [meters]),
      // What is set once stands under the sessions, folded into one line each.
      drawer('queue', 'Queue', lineWords, () => [queue], m.line?.isOn ? c.ok : c.soft),
      drawer('set', 'Settings', `${isNarrow ? '' : 'Light or dark, detailed steps, going on, updates. '}Lanterns ${m.version}`, settings),
      sec('broken', [m.broken.length > 0 && col([T('Not working on this computer yet', { size: 'footnote', weight: 'semibold', color: c.ask }), ...m.broken.map(x => T(x, { size: 'caption', color: c.text }))], { backgroundColor: c.askCard, borderStyle: 'round', borderColor: c.askLine, paddingX: 'md', paddingY: 'sm', rowGap: 'xs' })]),
      sec('blocked', [blocked !== '' && row([Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T(blocked, { size: 'caption', color: c.ask })] }), Box({ flexShrink: 0, children: [pill('look-now', 'Try again', acts.lookNow)] })])]),
      sec('newer', [m.newer !== '' && T(`Lanterns ${m.newer} is installed but has not loaded in this session. It does so by itself when the present reply ends.`, { size: 'caption', color: c.ask })]),
    ].filter(Boolean),
  })
}
