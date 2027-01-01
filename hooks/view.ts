// What the panel shows. Takes plain data, returns a tree; every press is handed in.
import { reading, working, type Beat } from './beat'
import { isOpenDemand, type Demand } from './demand'
import { leftOf, type Due, type Left } from './due'
import { record, type Learned } from './estimate'
import { figure, gauge, glyph, segments, SPIRITS, unlit, type Look, type Mood } from './figures'
import type { Line, LinePress } from './line'
import { lineBox, waitWords } from './lineview'
import { sumLine } from './ledger'
import { percentOf } from './percent'
import { race } from './race'
import { cardRoom, cardText } from './cardtext'
import { byPlace, lineOf, MANY } from './rows'
/** From this many steps on, an opened card folds the ones already done into one line. */
const FOLD = 30
/** The panel's own polls of the app, which a session still on older panel code records as its actions. */
const OWN_POLL = /^Using ccd session mgmt: (get session|list sessions)$/
import { dial, exactName } from './dial'
import { isSame, levelName, modelLabel, type Choice } from './models'
import type { Ask, Order } from './pause'
import type { Need, Reply } from './needs'
import { STALE } from './roster'
import { oldWords, staleFor, trustBox } from './trust'
import { spentCard, spentTop } from './spent'
import { trailBox } from './trail'
import { dayBox, type Done } from './daylog'
import { brief, clock, left, span, ticking } from './words'

export type Model = {
  now: number
  beats: Beat[]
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
  unsaved: { sid: string; text: string; why: string }[]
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
  isDemo: boolean
  canOpen: boolean
  /** Sessions go on by themselves until their steps are done, and what that has cost so far. */
  keeping: { isOn: boolean; cost?: { n: number; fresh: number; cached: number } }
  /** The queue: how many run at once, who runs and who waits. */
  line?: Line
  /** What became of bringing back sessions that had closed. */
  revivals: Map<string, { n: number; no?: string }>
}
export type Acts = {
  toggle: (id: string) => void
  jump: (b: { lid?: string; title: string }) => void
  add: (b: Beat, text: string) => void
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
  all: (cmd: string) => unknown
}

const INK = {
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
  if (now) of.set(String(now.id), total - shown * M)
  return { total: total === 0 ? Math.min(time.total, 40_000) : total, now: total - shown * M, of }
}

type Seen = { b: Beat; mood: Mood; due?: Due; time?: Left; press: Press; kind: number; pct: number; done: number; total: number; isGone: boolean }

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
  if (b.state === 'rest') return { mood: b.jobs?.length || b.helpers > 0 ? 'plain' : 'rest', isGone }
  // Silence is no fault: a long command or a long thought says nothing for a while.
  return { mood: 'work', isGone }
}

/** Gives each session its own spirit, and never the same one twice while there are enough. */
export function assign(beats: Beat[]): Map<string, number> {
  const out = new Map<string, number>()
  const used = new Set<number>()
  for (const b of [...beats].sort((x, y) => x.startedAt - y.startedAt || (x.id < y.id ? -1 : 1))) {
    let k = [...b.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % SPIRITS.length
    if (used.size >= SPIRITS.length) used.clear()
    while (used.has(k)) k = (k + 1) % SPIRITS.length
    used.add(k)
    out.set(b.id, k)
  }
  return out
}

const ORDER: Record<Mood, number> = { ask: 0, work: 1, plain: 2, hold: 2, rest: 3, done: 4 }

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
  const px = Math.max(260, Math.min(2000, Math.round(columns * 8)))
  const isNarrow = columns < 44
  // A wide panel shows two cards side by side, in larger letters, instead of long empty rows.
  const isWide = columns >= 92
  const cardPx = isWide ? Math.floor(px / 2) - 6 : px
  // Every text is drawn large: the smallest on a wide panel is a heading, on a narrow one the body size.
  // On a very wide panel every text is drawn at the app's largest size; what matters less is told apart by colour and weight.
  const isHuge = columns >= 150
  const UP: Record<string, string> = isHuge ? { caption: 'title', footnote: 'title', body: 'title', heading: 'title', title: 'title' } : isWide ? { caption: 'heading', footnote: 'heading', body: 'title', heading: 'title', title: 'title' } : { caption: 'body', footnote: 'body', body: 'heading', heading: 'title', title: 'title' }
  const PRESS = isWide ? 'title' : 'heading'
  const N = (text: string, { room: _, ...p }: Record<string, unknown> = {}) => Text({ color: c.soft, ...p, size: UP[String(p.size ?? 'footnote')], children: [text] })
  const { L, breadthOf, isDrawn, size: letter } = cardText({ Svg: canSvg ? Svg : undefined, T: N, c, columns })
  // On a very wide panel no text is left at the app's own size. A text that shares its line leaves room for a button.
  const T = (text: string, p: Record<string, unknown> = {}) => (isDrawn ? L(text, { room: columns * 8 - 80 - 11 * letter, ...p }) : N(text, p))
  const press_ = (text: string, color: string, weight: string) => (isDrawn ? L(text, { color, weight, mid: true }) : Text({ color, size: PRESS, weight, wrap: 'truncate-end', children: [text] }))
  const mark = isDrawn ? Math.round(letter * 0.85) : 15
    const row = (children: any[], p: Record<string, unknown> = {}) => Box({ flexDirection: 'row', columnGap: 'sm', alignItems: 'center', ...p, children: children.filter(Boolean) })
  const col = (children: any[], p: Record<string, unknown> = {}) => Box({ flexDirection: 'column', ...p, children: children.filter(Boolean) })
  const pill = (key: string, label: string, onPress: () => void, isMain = false) =>
    Button({
      key, label, plain: true, onPress,
      children: [Box({ flexDirection: 'row', justifyContent: 'center', backgroundColor: isMain ? c.ask : c.lift, borderStyle: 'round', borderColor: isMain ? c.ask : c.line, paddingX: 'md', paddingY: 'xs', children: [press_(label, isMain ? (m.look === 'dark' ? '#2B1A00' : '#FFFFFF') : c.text, isMain ? 'bold' : 'medium')] })],
    })

  const kinds = assign(m.beats)
  const seen: Seen[] = m.beats.map(b => {
    const { mood, isGone } = moodOf(b, m.now)
    const due = mood === 'done' || mood === 'rest' ? undefined : b.due
    const time = due && leftOf(due, reading(b, m.now))
    const live = b.steps.filter(s => s.status !== 'skip')
    const done = live.filter(s => s.status === 'done').length
    const now = live.find(s => s.status === 'now')
    const ahead = now ? time?.steps[now.id] : undefined
    const spent = now ? Math.max(0, working(b, m.now) - (now.a ?? 0)) : 0
    const part = ahead === undefined ? 0 : Math.min(0.97, spent / Math.max(1, spent + ahead))
    return { b, mood, isGone, due, time, press: pressOf(b, m.now, m.orders.get(b.id)), kind: kinds.get(b.id)!, done, total: live.length, pct: percentOf(b, due, time, m.now) ?? (live.length ? (done + part * (now ? 1 : 0)) / live.length : 0) }
  })
  // One fixed order, by when each began: cards that changed places as their minutes moved made the panel jump under the pointer.
  seen.sort((x, y) => x.b.startedAt - y.b.startedAt || (x.b.id < y.b.id ? -1 : 1))

  const busy = seen.filter(s => s.mood === 'work' || s.mood === 'ask')
  // Only a clock that runs has a finish time: one that waits for you or is paused stands still.
  const timed = seen.filter(s => s.time && (s.mood === 'work' || s.mood === 'plain'))
  const last = timed.length ? Math.max(...timed.map(s => (s.time!.total <= 0 ? 0 : agree(s.time!, s.b.steps, []).total))) : undefined
  // One whose present step outlasts its time stands still at the least that is left.
  const isLeast = timed.some(s => s.time!.isHeld)
  const asks = seen.filter(s => s.mood === 'ask').length
  const works = busy.length - asks
  // One the queue holds is not paused by you: Resume all leaves it in the row, Pause all takes it along.
  const isLined = (b: Beat) => b.hold?.by === 'line' && m.line?.isOn === true
  const spot = (b: Beat) => (m.line?.list ?? []).filter(p => p.state === 'wait').findIndex(p => p.id === b.id) + 1
  const helds = seen.filter(s => s.mood === 'hold' && !isLined(s.b)).length
  const canHold = seen.filter(s => (s.press === 'pause' && !s.b.isNew) || (s.press === 'run' && isLined(s.b))).map(s => s.b)
  const canRun = seen.filter(s => s.press === 'run' && !isLined(s.b)).map(s => s.b)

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
    last !== undefined ? (last <= 0 ? 'Finishing now' : `${isNarrow ? 'Done' : 'All done'} ${isLeast ? 'after' : 'around'} ${clock(m.now + last)}`)
    : asks ? 'Waiting for you'
    : busy.length ? `${busy.length} ${busy.length === 1 ? 'session' : 'sessions'} at work`
    : helds ? `${helds} ${helds === 1 ? 'session' : 'sessions'} paused`
    : seen.length ? 'Only background work' : 'Nothing is running'
  const sub = last !== undefined
    ? [last > 0 ? `${isLeast ? 'at least' : 'in'} ${left(last)}` : 'the last words', asks ? `${asks} more after you answer` : '', helds ? `${helds} paused` : ''].filter(Boolean).join(', ')
    : asks ? (askLeft > 0 ? `${left(askLeft)} of work left once you answer` : 'It goes on once you answer')
    : busy.length ? 'Timing it now'
    : helds ? 'Nothing runs until you press Resume' : seen.length ? 'No session is on a reply right now' : 'A session shows here while it works, waits for you or is paused'
  const chip = (text: string, color: string) => row([T('●', { color, size: 'caption' }), T(text, { color: c.soft, size: 'footnote' })], { columnGap: 'xs' })
  const top = row(
    [
      // With room for it, all of this stands in one line, and the sessions begin higher up.
      (isDrawn ? row : col)([
        T(headline, { color: c.text, size: 'heading', weight: 'bold', tabular: true }),
        T(sub, { size: 'footnote', tabular: true }),
        row([asks > 0 && chip(`${asks} ${asks === 1 ? 'needs' : 'need'} you`, '#FFB224'), works > 0 && chip(`${works} working`, SPIRITS[0]!.b), helds > 0 && chip(`${helds} paused`, '#8C9BFF')], { columnGap: 'md', ...(isDrawn ? {} : { flexWrap: 'wrap', marginTop: 'xs' }) }),
      ], { flexGrow: 1, flexShrink: 1, ...(isDrawn ? { columnGap: 'lg' } : {}) }),
      Box({ flexShrink: 0, children: [pill('look', m.look === 'dark' ? 'Light' : 'Dark', acts.look)] }),
    ],
    { alignItems: 'flex-start' },
  )

  // ---- one button for all ----
  const big = (key: string, kind: 'pause' | 'run', label: string, onPress: () => void) => {
    const ink = kind === 'run' ? '#06331F' : '#10164A'
    return Button({
      key, label, plain: true, onPress,
      children: [Box({ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', columnGap: 'sm', backgroundColor: kind === 'run' ? '#4FDDA0' : '#A3B0FF', borderStyle: 'round', borderColor: kind === 'run' ? '#7CF0BE' : '#C3CCFF', paddingX: 'lg', paddingY: 'sm', children: [canSvg && Svg({ source: glyph(kind, ink), alt: '', width: isDrawn ? letter : 18, height: isDrawn ? letter : 18 }), L(label, { mid: true, color: ink, size: 'body', weight: 'bold' })].filter(Boolean) })],
    })
  }
  // Both stand there whenever each has something to act on: one running session is enough for Pause all, one paused for Resume all.
  const holdAll = canHold.length > 0 ? big('all', 'pause', canHold.length > 1 ? `Pause all ${canHold.length} sessions` : 'Pause all', () => acts.hold(canHold)) : undefined
  const runAll = canRun.length > 0 ? big(holdAll ? 'resume-all' : 'all', 'run', canRun.length > 1 ? `Resume all ${canRun.length} sessions` : 'Resume all', () => acts.run(canRun)) : undefined
  const half = (x: any) => Box({ flexGrow: 1, flexShrink: 1, width: '50%', minWidth: 0, flexDirection: 'column', children: [x] })
  const allButton = holdAll && runAll ? Box({ flexDirection: isNarrow ? 'column' : 'row', columnGap: 'sm', rowGap: 'sm', children: isNarrow ? [holdAll, runAll] : [half(holdAll), half(runAll)] }) : holdAll ?? runAll

  const wideBox = (key: string, label: string, text: string, press: (() => void) | undefined) =>
    Button({ key, label, plain: true, onPress: press ?? (() => {}), children: [
      Box({ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', columnGap: 'sm', backgroundColor: c.lift, borderStyle: 'round', borderColor: c.line, paddingX: 'md', paddingY: isDrawn ? 'sm' : 'xs', children: [canSvg && Svg({ source: glyph('box', press ? (m.look === 'dark' ? '#FFB08A' : '#A8481C') : c.faint), alt: '', width: mark, height: mark }), press_(text, press ? c.text : c.faint, 'semibold')].filter(Boolean) }),
    ] })

  // Your own commands for every session. The first press only arms them.
  const wide = (cmd: string, kind: 'hand' | 'off', color: string) => {
    const isArmed = m.armed === cmd
    const ink = isArmed ? '#2B1A00' : color
    return Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: [Button({
      key: 'all-' + cmd, label: isArmed ? `Your /${cmd} command is running` : `${cmd}: runs your /${cmd} command`, plain: true, onPress: () => acts.all(cmd),
      children: [Box({ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', columnGap: 'sm', backgroundColor: isArmed ? '#FFC24D' : c.lift, borderStyle: 'round', borderColor: isArmed ? '#FFD98C' : c.line, paddingX: 'md', paddingY: isDrawn ? 'sm' : 'xs', children: [canSvg && Svg({ source: glyph(kind, ink), alt: '', width: mark, height: mark }), press_(isArmed ? (isNarrow ? 'Running' : `${cmd}: running`) : cmd, isArmed ? ink : c.text, 'semibold')].filter(Boolean) })],
    })] })
  }
  const commands = Box({ flexDirection: 'row', columnGap: 'sm', children: [wide('handall', 'hand', m.look === 'dark' ? '#6FE3E1' : '#0C7C80'), wide('alloff', 'off', m.look === 'dark' ? '#FF9E9E' : '#B3353F')] })
  // ---- model and effort ----
  const pick = (key: string, label: string, options: { value: string; label: string }[], value: string, onSelect: (v: string) => void) => dial(ui, pill, key, label, { options, value }, onSelect, t => T(t, { size: 'caption', color: c.text }))
  const alive = seen.map(s => s.b)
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
    return pick('all-' + what, what === 'model' ? 'Model' : 'Effort', c.options, c.value, v => { if (v !== '') acts.change(alive, what, v, true) })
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
    col([allPick('model'), allPick('effort')], { rowGap: 'xs' }),
    T(changed() ?? 'For all sessions. A new model rereads each whole chat once, which uses more of your limits.', { room: Math.floor(columns * 8 / 3) - 48, size: 'caption', color: c.faint }),
  ], { rowGap: 'xs' })
  const said = (m.note || m.undo) && row([
    Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T(m.note?.text ?? (m.undo!.n === 1 ? `Archived "${m.undo!.title}"` : `Archived ${m.undo!.n} sessions`), { size: 'footnote', color: m.note?.isBad ? c.slow : c.soft })] }),
    m.undo && Box({ flexShrink: 0, children: [pill('undo', 'Undo', acts.undo)] }),
  ])
  // Every session in which nothing runs, gone in one press. The figure is what it would take now.
  const cleaning = wideBox('clean', 'Clean finished: hide every finished step on every card and number the rest from one', 'Clean finished', acts.clean)
  const clearing = m.sweeping
    ? wideBox('sweep', 'Archiving', `Archiving ${m.sweeping.done}${m.sweeping.of > 0 ? ` of ${m.sweeping.of}` : ''}…`, undefined)
    : wideBox('sweep', 'Archive every session that is not running', m.idle > 0 ? (isNarrow ? `Archive ${m.idle} not running` : `Archive ${m.idle} ${m.idle === 1 ? 'session that is' : 'sessions that are'} not running`) : 'Archive all not running', acts.sweep)

  // Added demands as rows of their own.
  const addedOf = (b: Beat, due: Seen['due'], time: Seen['time']) => {
    // What you added stands among the steps from the first moment: planned, or as the one step it is so far.
    return (m.demands.get(b.id) ?? []).filter(d => isOpenDemand(d) && !due?.took?.includes(d.id)).flatMap(d => {
      const a = time?.adds[d.id]
      return d.steps ? d.steps.map((x, i) => ({ key: `a-${d.id}-${i}`, text: x.text, ms: a?.steps[i] ?? x.ms })) : [{ key: `a-${d.id}`, text: d.text.trim().replace(/\s+/g, ' ').slice(0, 300), ms: a?.ms ?? d.ms }]
    })
  }

  // Many sessions stand in lines that keep their place, instead of the chart and the cards.
  const isMany = seen.length >= MANY
  if (isMany) seen.sort(byPlace(x => ORDER[x]))

  // ---- who finishes when ----
  const sky = isMany ? undefined : race(seen.flatMap(s => (s.time ? [{ id: s.b.id, title: s.b.title, kind: s.kind, mood: s.mood, pct: s.pct, time: s.time, shown: agree(s.time, s.b.steps, addedOf(s.b, s.due, s.time)).total, done: s.done, total: s.total + Object.values(s.time.adds).reduce((n, a) => n + Math.max(1, a.steps.length), 0) }] : [])), { Box, Svg: canSvg ? Svg : undefined, T: N, c, look: m.look, columns, now: m.now })

  // ---- one session ----
  const card = (s: Seen) => {
    const { b, mood, due, time } = s
    // Of many, the open one has the whole width; of a few, two stand side by side.
    const inner = isMany ? columns * 8 - 72 : cardRoom(columns), stepRoom = inner - 16 - 11 * letter
    const T = (text: string, p: Record<string, unknown> = {}) => (isDrawn ? L(text, { room: inner - 24, ...p }) : N(text, p))
    const isAsk = mood === 'ask'
    // Opened, and opened with the steps already done unfolded (a long list keeps them folded at first).
    const isAll = m.open === b.id + '|all'
    const isOpen = m.open === b.id || isAll
    const openKey = isAll ? b.id + '|shut' : b.id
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
      : `done at ${clock(m.now + time.total)}`)
    // Only added work moves the finish back, and then this says so.
    const plus = due?.plus && t - due.plus.at < 300_000 && t >= due.plus.at ? due.plus : undefined
    const more = plus && `+${Math.max(1, Math.round(plus.ms / 60_000))} min, ${plus.why === 'message' ? 'new request' : plus.why === 'long' ? 'it runs longer than planned' : plus.why === 'job' ? 'background job' : `${plus.n ? `${plus.n} ${plus.n === 1 ? 'step' : 'steps'} ${plus.why === 'plan' ? 'planned' : 'added'}` : 'new work'}`}`
    const askedFor = m.now - (m.orders.get(b.id)?.at ?? m.now)
    const aside = `In the background: ${b.jobs?.[0] ?? `${b.helpers} ${b.helpers === 1 ? 'helper' : 'helpers'}`}`
    const line =
      isAsked ? (m.now - unheard.at > 15_000 ? 'It does not answer, so /handoff did not run.' : 'Asking it to hand off')
      : hand?.state === 'waiting' ? 'Ending the reply, then /handoff'
      : hand?.state === 'running' ? '/handoff is running'
      : hand?.state === 'missing' ? 'There is no /handoff command here, so nothing was sent.'
      : hand?.state === 'failed' ? '/handoff did not run. Open it and type /handoff.'
      : hand?.state === 'done' && !isHeld ? sumLine(hand.sum) ?? (s.total > s.done ? `Handed off with ${s.total - s.done} steps left` : 'Handed off')
      : s.press === 'pausing' && !isHeld ? (askedFor > 15_000 ? 'It does not answer. Open it and press Stop.' : 'Asking it to stop')
      : isAsk ? (b.ask ?? 'Waiting for your answer')
      : b.next && b.state === 'rest' ? (b.next.at - m.now < 10_000 ? `${b.next.why}${now ? ` with step ${s.done + 1} of ${s.total}: ${now.text}` : ''}` : `${b.next.why}, at ${clock(b.next.at)}`)
      : mood === 'plain' && !now ? aside
      : isBusy && b.ver === undefined && b.steps.length === 0 ? 'Its steps show here once the panel has loaded in it'
      : isHeld && s.press === 'pausing' ? (b.hold?.stuck ? `Still stopping: ${b.hold.stuck}` : 'Stopping its work and helpers')
      : now ? `${isHeld ? 'Stopped at step' : 'Step'} ${s.done + 1} of ${s.total + added.length}: ${now.text}`
      : isHeld ? (isLined(b) ? waitWords(spot(b)) : 'Nothing runs until you resume')
      : mood === 'done' ? (s.total ? `All ${s.total} steps finished` : 'Finished its reply')
      : s.total > s.done ? (s.isGone ? `Closed with ${s.total - s.done} steps left` : `Stopped with ${s.total - s.done} steps left`)
      : b.doing?.what ?? (isBusy ? 'Thinking' : 'Waiting for your next message')
    const nowLeft = now && time?.steps[now.id] !== undefined ? whole!.now : undefined
    const third =
      m.unresumed?.get(b.id) ? m.unresumed.get(b.id)!
      : isHeld && hand?.state === 'done' ? 'Handed off, still paused'
      : isLined(b) ? (now ? waitWords(spot(b)) : '')
      : isHeld ? (b.hold!.stuck ? 'Open it and press Stop if this stays' : [b.hold!.jobs.length ? `ended ${b.hold!.jobs.length} background ${b.hold!.jobs.length === 1 ? 'job' : 'jobs'}, named to it again on Resume` : '', b.hold!.aside ? `set aside ${b.hold!.aside} automatic messages` : '', b.hold!.held ? `${b.hold!.held} waiting for you to resume` : ''].filter(Boolean).join(' · '))
      : m.revivals.get(b.id)?.no ? `${m.revivals.get(b.id)!.no}.`
      : b.isCut ? (m.keeping.isOn && b.go ? 'Cut off in the middle. It is opened again by itself.' : 'Cut off in the middle. Resume picks it up.')
      : b.next && b.state === 'rest' ? `${s.total - s.done} of ${s.total} steps left`
      : mood === 'plain' && now ? `${aside}. It goes on by itself when that ends.`
      : isBusy && now ? [time && nowLeft !== undefined ? (time.isStepOver ? `${ticking(working(b, m.now) - (now.a ?? 0))} on this step so far` : `${ticking(working(b, m.now) - (now.a ?? 0))} on this step, ${nowLeft < 60_000 ? '' : 'about '}${left(nowLeft)} more`) : `${ticking(working(b, m.now) - (now.a ?? 0))} on this step`, b.doing && !isAsk ? b.doing.what : ''].filter(Boolean).join(' · ')
      : isBusy && b.steps.length > 0 && added.length === 0 && !b.steps.some(x => x.status === 'todo') ? 'Every step is ticked; finishing the reply'
      : isBusy && b.steps.length === 0 && added.length === 0 && time ? 'No step list, so this is for the whole reply'
      : ''
    const marks = [...b.steps.filter(x => x.status !== 'skip').map(x => x.status as 'done' | 'now' | 'todo'), ...added.map(() => 'todo' as const)]
    const gone = now ? working(b, m.now) - (now.a ?? 0) : 0
    const part = nowLeft !== undefined ? gone / Math.max(1, gone + nowLeft) : 0.1
    const times = b.steps.filter(x => x.status !== 'skip').map(x => (x.status === 'done' ? (x.a !== undefined && x.b !== undefined ? brief(Math.round((x.b - x.a) / 60_000) * 60_000) : '') : x.status === 'now' && time?.isStepOver ? brief(gone) : time?.steps[x.id] !== undefined ? brief(minutes(x.id, 0)) : '')).concat(added.map(x => brief(minutes(x.key, x.ms))))
    const size = isDrawn ? letter * 4 : isNarrow ? 52 : 76

    const cell = [
              L(big, { end: true, color: staleFor(b, m.now) !== undefined ? c.faint : isAsk ? c.ask : isHeld ? c.hold : mood === 'done' ? c.ok : mood === 'rest' ? c.faint : m.look === 'dark' ? c.text : c.text, size: isNarrow ? 'body' : 'heading', weight: 'bold', tabular: true, wrap: 'truncate-end' }),
              small !== '' && L(small, { end: true, size: 'caption', color: c.faint, tabular: true, wrap: 'truncate-end' }),
              more ? L(more, { end: true, size: 'caption', color: c.ask, tabular: true, wrap: 'truncate-end' }) : due?.isRough && time && !isHeld && !isOver && L('first guess', { end: true, size: 'caption', color: c.slow, wrap: 'truncate-end' }),
              more && due?.isRough && time && !isHeld && !isOver && L('first guess', { end: true, size: 'caption', color: c.slow, wrap: 'truncate-end' }),
            ]

    const beside = Math.max(200, inner - size - 32 - Math.max(breadthOf([big], { size: 'heading' }), breadthOf([small, more || 'first guess'])))
    const head = Button({
      key: `card-${b.id}`,
      label: `${b.title}: ${big}. ${isOpen ? 'Hide' : 'Show'} its steps`,
      plain: true,
      onPress: () => acts.toggle(openKey),
      children: [
        col([
          row([
            canSvg ? Svg({ source: figure(s.kind, mood, s.pct, m.look, size), alt: `${SPIRITS[s.kind]!.name}, ${Math.round(s.pct * 100)}% done`, width: size, height: size }) : T('◉', { color }),
            col([
              L(b.title, { room: beside, color: c.text, size: 'body', weight: 'semibold', ...(isNarrow ? { maxLines: 2 } : { wrap: 'truncate-end' }) }),
              // A narrow panel has no room for a third column, so the time stands under the title.
              isNarrow && row(cell, { columnGap: 'sm', flexWrap: 'wrap' }),
              L(line, { room: beside, color: isAsk ? c.ask : c.soft, size: 'footnote', maxLines: 2 }),
              third !== '' && L(third, { room: beside, color: c.soft, size: 'caption', maxLines: 2, tabular: true }),
            ], { flexGrow: 1, flexShrink: 1, minWidth: 0, rowGap: 0 }),
            !isNarrow && col(cell, { alignItems: 'flex-end', flexShrink: 0 }),
          ], { columnGap: 'md' }),
          marks.length > 0 && canSvg && Svg({ source: segments(marks, part, color, m.look, (isMany ? px : cardPx) - 40, times), alt: `${s.done} of ${s.total + added.length} steps done` }),
          marks.length > 0 && !canSvg && T(`${'━'.repeat(s.done)}${'─'.repeat(s.total + added.length - s.done)} ${s.done}/${s.total + added.length}`, { color }),
        ], { rowGap: 'sm' }),
      ],
    })

    // Both buttons, on every card, in every state and at every width. While one is being carried out it says so.
    const action = (key: string, label: string, kind: 'pause' | 'run' | 'hand' | 'box', text: string, press: (() => void) | undefined) => {
      const isRun = kind === 'run' && press !== undefined
      const ink = press === undefined ? c.faint : isRun ? (m.look === 'dark' ? '#06331F' : '#FFFFFF') : c.text
      const tone = press === undefined ? c.faint : isRun ? ink : kind === 'hand' ? (m.look === 'dark' ? '#6FE3E1' : '#0C7C80') : kind === 'box' ? (m.look === 'dark' ? '#FFB08A' : '#A8481C') : m.look === 'dark' ? '#AAB5FF' : '#3F4DB8'
      return Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: [Button({
        key, label, plain: true, onPress: press ?? (() => {}),
        children: [Box({ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', columnGap: 'sm', backgroundColor: isRun ? (m.look === 'dark' ? '#4FDDA0' : '#0E7A4B') : c.lift, borderStyle: 'round', borderColor: isRun ? (m.look === 'dark' ? '#7CF0BE' : '#0E7A4B') : c.line, paddingX: 'md', paddingY: 'xs', children: [canSvg && Svg({ source: glyph(kind, tone), alt: '', width: mark, height: mark }), press_(text, ink, 'semibold')].filter(Boolean) })],
      })] })
    }
    const isHanding = isAsked ? m.now - unheard!.at <= 15_000 : hand?.state === 'waiting' || hand?.state === 'running'
    const toggle =
      s.press === 'pausing' ? action(`hold-${b.id}`, `Pausing ${b.title}`, 'pause', 'Pausing…', undefined)
      : s.press === 'resuming' ? action(`hold-${b.id}`, `Resuming ${b.title}`, 'run', 'Resuming…', undefined)
      : s.press === 'run' && isLined(b) ? action(`hold-${b.id}`, `Put ${b.title} first in the queue`, 'run', 'Next', () => acts.line({ do: 'first', id: b.id }))
      : s.press === 'run' ? action(`hold-${b.id}`, `Resume ${b.title}`, 'run', 'Resume', () => acts.run([b]))
      : action(`hold-${b.id}`, `Pause ${b.title}`, 'pause', 'Pause', () => acts.hold([b]))
    const handoff = isHanding ? action(`hand-${b.id}`, `Handing off ${b.title}`, 'hand', 'Handing off…', undefined) : action(`hand-${b.id}`, `handoff ${b.title}`, 'hand', 'handoff', () => acts.handoff(b))

    // One press archives it, whatever its state. It stands apart from Pause, with handoff in between.
    const archive = m.archiving.has(b.id) ? action(`arch-${b.id}`, `Archiving ${b.title}`, 'box', 'Archiving…', undefined) : action(`arch-${b.id}`, `Archive ${b.title}`, 'box', 'Archive', () => acts.archive(b))
    const list = () => {
      const w = working(b, m.now)
      const mark = { done: '✓', now: '●', todo: '○', skip: '–' }
      const next = b.steps.filter(x => x.status === 'todo')
      // Opened, a card folds nothing away: every step, in its own full words.
      // A long list opens with the steps already done folded into one line, so the step under way stands at the top;
      // one press unfolds them. Nothing else is ever left out of an opened card.
      const past = b.steps.filter(x => x.status === 'done')
      const isFolded = isOpen && !isAll && b.steps.length > FOLD && past.length > 3
      const shown = !isOpen ? next.slice(0, 3) : isFolded ? b.steps.filter(x => x.status !== 'done' || past.indexOf(x) >= past.length - 2) : b.steps
      const rest = isOpen ? [] : next.slice(3)
      let n = isFolded ? past.length - 2 : 0
      const live = b.steps.filter(x => x.status !== 'skip')
      const at0 = live.findIndex(x => x.status === 'now')
      const counts = isOpen && live.length > 0 && row([
        Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [L(`${at0 >= 0 ? `Step ${past.length + 1} of ${live.length}` : `${live.length} ${live.length === 1 ? 'step' : 'steps'}`} · ${past.length} done · ${at0 >= 0 ? '1 under way · ' : ''}${next.length} to do`, { room: inner - 16 * letter, size: 'footnote', weight: 'semibold', color: c.text })] }),
        (isFolded || (isAll && b.steps.length > FOLD)) && pill(`fold-${b.id}`, isFolded ? `Show the ${past.length - 2} done before` : 'Fold the done ones', () => acts.toggle(b.id + '|all')),
      ], { key: `count-${b.id}`, alignItems: 'center' } as any)
      const acted = (x: Beat['steps'][number]) => {
        const a = b.acts
        if (!isOpen || x.status !== 'now' || !a || a.step !== x.id || a.n === 0) return []
        return [col([
          L(`Done in this step so far: ${a.n} ${a.n === 1 ? 'action' : 'actions'}${a.n > a.list.length ? `, the last ${a.list.length} here` : ''}. These are actions, not planned steps.`, { room: inner - 24, size: 'caption', color: c.faint }),
          ...a.list.map(y => row([Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [L(`· ${y.what}${y.isNo ? ' (did not work)' : ''}`, { room: inner - 32 - 5 * letter, size: 'caption', color: y.isNo ? c.slow : c.soft, maxLines: 2 })] }), Box({ flexShrink: 0, children: [L(y.ms === undefined ? 'now' : ticking(y.ms), { end: true, size: 'caption', color: c.faint, tabular: true })] })])),
        ], { paddingX: 'md', rowGap: 0 })]
      }
      return [counts, isFolded && L(`✓ ${past.length - 2} steps done before these. They are folded.`, { room: inner, size: 'caption', color: c.faint }), ...shown.flatMap(x => {
        const e = time?.steps[x.id] === undefined ? undefined : minutes(x.id, 0)
        if (x.status !== 'skip') n++
        const at =
          x.status === 'done' ? (x.a !== undefined && x.b !== undefined ? `${x.isBatch && x.b - x.a >= 45_000 ? 'about ' : ''}${span(x.b - x.a)}` : '')
          : x.status === 'skip' ? 'dropped'
          : e === undefined ? (x.status === 'now' ? ticking(w - (x.a ?? w)) : '')
          : x.status === 'now' ? (time!.isStepOver ? `${ticking(w - (x.a ?? w))} so far` : `${left(e)} left`) : left(e)
        return [row([
          Box({ flexShrink: 0, children: [L(isOpen && x.status !== 'skip' ? `${mark[x.status]} ${n}` : mark[x.status], { color: x.status === 'done' ? c.ok : x.status === 'now' ? tint(s.kind, m.look) : c.faint, size: 'footnote', tabular: true })] }),
          Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [L(x.text, { room: stepRoom, color: x.status === 'now' ? c.text : x.status === 'done' || x.status === 'skip' ? c.faint : c.soft, size: 'footnote', weight: x.status === 'now' ? 'semibold' : 'regular', ...(isOpen ? {} : { maxLines: 2 }) })] }),
          Box({ flexShrink: 0, children: [L(at, { end: true, color: x.status === 'now' ? c.text : c.faint, size: 'footnote', tabular: true })] }),
        ], { key: `s-${x.id}`, alignItems: 'flex-start' } as any), ...acted(x)]
      }), rest.length > 0 && L(`and ${rest.length} more, ${left(rest.reduce((n, x) => n + (time?.steps[x.id] === undefined ? 0 : minutes(x.id, 0)), 0))}. Press the card for every step.`, { room: inner, size: 'caption', color: c.faint }),
      ...(isOpen ? added : added.slice(0, 6)).map(x => row([
        Box({ flexShrink: 0, children: [L('+', { size: 'footnote', weight: 'bold', color: c.ask })] }),
        Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [L(x.text, { room: stepRoom, size: 'footnote', color: c.text, ...(isOpen ? {} : { maxLines: 2 }) })] }),
        Box({ flexShrink: 0, children: [L(left(minutes(x.key, x.ms)), { end: true, color: c.faint, size: 'footnote', tabular: true })] }),
      ], { key: x.key, alignItems: 'flex-start' } as any)),
      !isOpen && added.length > 6 && L(`and ${added.length - 6} more added. Press the card for every step.`, { room: inner, size: 'caption', color: c.faint }),
      isOpen && time && next.length > 0 && !time.isOver && L('The running step also holds the time kept for steps that run long and for the closing words.', { room: inner, size: 'caption', color: c.faint })]
    }
    // What the session itself wrote last, newest first, in its own words and as plain text.
    const words = () => {
      const l = [...(b.says ?? [])].reverse()
      if (l.length === 0) return undefined
      return col(l.map((x, i) => row([
        Box({ flexShrink: 0, children: [L(clock(x.at), { size: 'caption', color: c.faint, tabular: true })] }),
        Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [L(isOpen ? x.text : x.text.replace(/\s+/g, ' ').slice(0, 400), { room: inner - 32 - 4 * letter, size: 'caption', color: i === 0 ? c.text : c.soft, ...(isOpen ? {} : { maxLines: i === 0 ? 2 : 1 }) })] }),
      ], { key: `say-${b.id}-${x.at}-${i}`, alignItems: 'flex-start' } as any)), { rowGap: 'xs', backgroundColor: c.lift, borderStyle: 'round', borderColor: c.line, paddingX: 'md', paddingY: 'sm' })
    }
    const why = !due ? '' :
      due.basis === 'session' ? `Timed from ${due.finished} finished ${due.finished === 1 ? 'step' : 'steps'} here and ${due.history} from before.`
      : due.basis === 'history' ? `Timed from ${due.history} steps in past sessions.`
      : due.basis === 'turns' ? `No step list, so this goes by ${due.history} past replies.`
      : due.basis === 'guess' ? 'A first guess from a common length for such work. Your own pace takes over as steps and replies finish.' : ''
    const facts = [b.folder, b.ctx !== undefined ? `context ${Math.round(b.ctx)}% full` : '', (b.waited ?? 0) >= 60_000 ? `waited ${left(b.waited!)} on its own commands` : '', b.helpers > 0 ? `${b.helpers} ${b.helpers === 1 ? 'helper' : 'helpers'} running` : ''].filter(Boolean).join(' · ')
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
        canPick && Box({ flexDirection: 'column', rowGap: 'xs', children: [
          pick(`model-${b.id}`, 'Model', mc.options, mc.value, v => { if (v !== '') acts.change([b], 'model', v, false) }),
          pick(`effort-${b.id}`, 'Effort', ec.options, ec.value, v => { if (v !== '') acts.change([b], 'effort', v, false) }),
        ] }),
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
            typed('nowhy', 'Or deny, and say what to do instead', 'Deny', text => send({ act: 'deny', text })),
          ]
          : n.kind === 'plan' ? [
            row([pill(`yes-${n.id}`, 'Approve the plan', () => send({ act: 'allow' }), true), pill(`no-${n.id}`, 'Keep planning', () => send({ act: 'deny' }))]),
            typed('nowhy', 'Or say what to change', 'Send', text => send({ act: 'deny', text })),
          ]
          : n.kind === 'question' ? [
            ...list.flatMap((q, i) => [
              T(q.isMany ? `${q.q} (pick any number)` : q.q, { size: 'footnote', color: c.text }),
              ...q.options.map((o, k) => wide(`opt-${n.id}-${i}-${k}`, o.label, o.note, (has[q.q] ?? []).includes(o.label), () => (isOne ? send({ act: 'answers', answers: { [q.q]: o.label } }) : acts.pick(n, q.q, o.label, q.isMany)))),
              isOne ? typed('own', 'Or answer in your own words', 'Answer', text => send({ act: 'answers', answers: { [q.q]: text } }))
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
          row([pill(`resave-${b.id}`, 'Try again', () => acts.add(b, x.text)), pill(`copy-${b.id}`, 'Copy', () => acts.copy(x.text)), pill(`forget-${b.id}`, 'Remove', () => acts.keep(x.text))]),
        ], { rowGap: 'xs' })),
        // A new key after each one empties the field without touching what you are typing meanwhile.
        col([Input({ key: `add-${b.id}-${mine.length ? mine[mine.length - 1]!.id : 0}`, label: '+', placeholder: 'Add a demand', submitLabel: 'Add', ...(isOpen ? { rows: 2 } : {}), onSubmit: (text: string) => acts.add(b, text) })], { alignItems: 'stretch' }),
      ], { rowGap: 'xs' })
    }
    // Going on and restarting, where only you can say so.
    const again = (b.go?.no || m.revivals.get(b.id)?.no) && row([pill(`more-${b.id}`, b.go?.no ? 'Go on' : 'Restart', () => acts.go(b), true), T(b.go?.no ? 'Goes on where it stopped. Your answer in the session does the same.' : 'Opens it again where it left off.', { room: inner - 10 * letter, size: 'caption', color: c.faint })])
    const isMine = isAsk && wanting.every(n => n.isStuck || n.kind === 'other')
    const visit = !isSelf && m.canOpen && pill(`go-${b.id}`, isMine ? 'Answer it' : 'Open session', () => acts.jump(b), isMine)
    if (isMany && !isOpen) {
      const said = b.says?.[b.says.length - 1]
      const isTrouble = mine.some(d => d.state === 'failed' || d.isUnsure) || m.unsaved.some(x => x.sid === b.id)
      const doing = isBusy && !isAsk ? b.doing?.what : undefined
      // What it does this very moment, from its own tool calls: never a sentence it wrote a while ago.
      const acts_ = b.acts?.list ?? [], top = acts_[acts_.length - 1]
      const live = !isBusy || isAsk ? undefined
        : said?.isLive ? `▸ ${said.text.replace(/\s+/g, ' ').slice(-220)}`
        : top && top.ms === undefined ? `▸ Now: ${top.what}${b.doing ? ` · ${ticking(Math.max(0, m.now - b.doing.since))}` : ''}`
        : top ? `▸ Thinking after: ${top.what} (took ${ticking(top.ms!)})`
        : doing ? `▸ Now: ${doing}` : '▸ Thinking or writing'
      const stuck = (b.acts?.n ?? 0) >= 40 && now ? `Step list behind: ${b.acts!.n} actions under this step. ` : ''
      const before = live && acts_.length > 1 ? `${stuck}Before: ${acts_.slice(-4, -1).reverse().map(y => y.what).join(' · ')}` : undefined
      return lineOf({
        live, before,
        id: b.id, title: b.title, kind: s.kind, mood, pct: s.pct, big, small: small || more || '',
        tone: staleFor(b, m.now) !== undefined ? c.faint : isAsk ? c.ask : isHeld ? c.hold : mood === 'done' ? c.ok : c.text,
        step: oldWords(b, m.now) ? `${oldWords(b, m.now)}. ${line}` : line, latest: said ? `${clock(said.at)}  ${said.text.replace(/\s+/g, ' ').slice(0, 300)}` : third,
        press: () => acts.toggle(openKey),
      }, [archive, handoff, toggle], isMine && visit, [...wanting.map(ask), again, isTrouble && demands()], { ui, T: N, L, c, look: m.look, columns, letter, canSvg })
    }
    return Box({
      key: `box-${b.id}`,
      flexDirection: 'column', backgroundColor: isAsk ? c.askCard : isHeld ? c.holdCard : c.card, borderStyle: 'round', borderColor: isAsk ? c.askLine : isHeld ? c.holdLine : c.line, paddingX: 'md', paddingY: 'sm', rowGap: 'sm',
      children: [
        head,
        ...wanting.map(ask),
        // Opened on a wide card, the steps stand beside what the session writes; on a narrow one, under it.
        ...(isOpen && inner >= 96 * letter && b.steps.length > 0 && (b.says?.length ?? 0) > 0
          ? [Box({ key: `two-${b.id}`, flexDirection: 'row', columnGap: 'md', alignItems: 'flex-start', children: [
              Box({ width: '58%', flexGrow: 3, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: [col(list(), { rowGap: 'xs' })] }),
              Box({ width: '42%', flexGrow: 2, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: [words()] }),
            ] })]
          : [words(), (added.length > 0 || (isOpen ? b.steps.length > 0 : s.total > s.done && b.steps.some(x => x.status === 'todo'))) && col(list(), { rowGap: 'xs', paddingTop: 'xs' })]),
        isOpen && col([T(facts, { size: 'caption', color: c.faint }), why !== '' && T(why, { size: 'caption', color: c.faint })]),
        Box({ flexDirection: 'row', columnGap: 'sm', children: isNarrow ? [handoff, toggle] : [archive, handoff, toggle] }),
        isNarrow && Box({ flexDirection: 'row', children: [archive] }),
        engine(),
        demands(),
        again,
        isOpen && trustBox({ T, col, c }, b, due, m.limits, m.now),
        isOpen && spentCard({ T, c }, b),
        isOpen && trailBox({ T, col, c }, b.id, b.trail, s.isGone),
        isSelf ? isOpen && T('You are in this session.', { size: 'caption', color: c.faint }) : (isOpen || isAsk) && visit && row([visit, isMany && pill(`shut-${b.id}`, 'Close', () => acts.toggle(openKey))]),
      ].filter(Boolean),
    })
  }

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
      canSvg && Svg({ source: gauge(isAnew ? 0 : l.pct / 100, used >= 85 ? '#F5794E' : SPIRITS[4]!.b, m.look, Math.round(isDrawn ? columns * 8 / 3 - 60 : isNarrow ? px - 40 : px / 2 - 40)), alt: `${used}% used` }),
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

  const part = Math.floor((columns * 8 - 40) / 3) - 32
  const third = (x: any) => x && Box({ flexGrow: 1, flexShrink: 1, width: '33%', minWidth: 0, flexDirection: 'column', children: [x] })
  const queue = lineBox(m.line, seen.map(s => ({ b: s.b, kind: s.kind, mood: s.mood, pct: s.pct, ms: s.time?.total })), acts.line, { Box, Button, Svg: canSvg ? Svg : undefined, T: isDrawn ? (text: string, p: Record<string, unknown> = {}) => L(text, { room: part - 11 * letter, ...p }) : N, row, col, pill, c, look: m.look, now: m.now, isNarrow })
  const meters = gauges.length > 0 && Box({ flexDirection: isNarrow || isDrawn ? 'column' : 'row', columnGap: 'lg', rowGap: 'sm', backgroundColor: c.card, borderStyle: 'round', borderColor: c.line, paddingX: 'md', paddingY: 'sm', children: gauges })
  return Box({
    flexDirection: 'column', backgroundColor: c.page, paddingX: isNarrow ? 'sm' : 'md', paddingY: 'md', rowGap: 'sm',
    children: [
      m.isDemo && row([T('Sample data', { color: c.ask, size: 'footnote', weight: 'semibold' }), pill('leave-demo', 'Show my sessions', acts.leaveDemo)], { justifyContent: 'space-between' }),
      m.news !== '' && Box({ flexDirection: 'row', columnGap: 'sm', alignItems: 'center', backgroundColor: c.lift, borderStyle: 'round', borderColor: c.line, paddingX: 'md', paddingY: 'xs', children: [Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T(`New in ${m.version}: ${m.news}`, { size: 'footnote', color: c.text })] }), Box({ flexShrink: 0, children: [pill('news', 'OK', acts.seen)] })] }),
      top,
      spentTop({ T, c }, seen.map(s => s.b), m.limits, m.now),
      ...(isDrawn ? [Box({ flexDirection: 'row', columnGap: 'sm', children: [allButton && Box({ flexGrow: 3, flexShrink: 1, width: '40%', minWidth: 0, flexDirection: 'column', children: [allButton] }), Box({ flexGrow: 2, flexShrink: 1, width: '25%', minWidth: 0, flexDirection: 'column', children: [commands] }), Box({ flexGrow: 2, flexShrink: 1, width: '30%', minWidth: 0, flexDirection: 'column', children: [Box({ flexDirection: 'row', columnGap: 'sm', children: [Box({ flexGrow: 1, flexShrink: 1, width: '50%', minWidth: 0, flexDirection: 'column', children: [clearing] }), Box({ flexGrow: 1, flexShrink: 1, width: '50%', minWidth: 0, flexDirection: 'column', children: [cleaning] })] })] })].filter(Boolean) })] : [meters, allButton, commands, clearing, cleaning]),
      said,
      lost,
      sky,
      seen.length === 0 && col([canSvg && Svg({ source: unlit(m.look), alt: 'An unlit lantern', width: 120, height: 120 }), T('Sessions show here by themselves while they run.', { size: 'footnote' })], { alignItems: 'center', rowGap: 'sm', paddingY: 'lg' }),
      ...(isWide && !isMany && seen.length > 1 ? [Box({ flexDirection: 'row', columnGap: 'md', alignItems: 'flex-start', children: [0, 1].map(k => Box({ key: `side-${k}`, width: '50%', flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', rowGap: 'sm', children: seen.filter((_, i) => i % 2 === k).map(card) })) })] : seen.map(card)),
      dayBox({ T, col, pill, c }, m.day, m.open, acts.toggle),
      // What is set once stands under the sessions: side by side where there is room.
      ...(isDrawn ? [Box({ flexDirection: 'row', columnGap: 'sm', alignItems: 'flex-start', children: [third(meters), third(queue), third(engines)].filter(Boolean) })] : [queue, engines]),
      row([
        Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T(m.isFine ? 'Detailed steps are on: each session is asked once for a finely cut list, about 90 tokens. Each demand you add is cut into steps at the press, with no model and no wait.' : 'Detailed steps are off: sessions write their lists as they like.', { size: 'caption', color: c.faint })] }),
        Box({ flexShrink: 0, children: [pill('fine', m.isFine ? 'Turn off' : 'Turn on', acts.fine)] }),
      ]),
      row([
        Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T(goes, { size: 'caption', color: c.faint })] }),
        Box({ flexShrink: 0, children: [pill('goon', m.keeping.isOn ? 'Turn off' : 'Turn on', acts.keepOn)] }),
      ]),
      T(proof, { size: 'caption', color: c.faint }),
      ...(m.broken.length > 0 ? [col([T('Not working on this computer yet', { size: 'footnote', weight: 'semibold', color: c.ask }), ...m.broken.map(x => T(x, { size: 'caption', color: c.text }))], { backgroundColor: c.askCard, borderStyle: 'round', borderColor: c.askLine, paddingX: 'md', paddingY: 'sm', rowGap: 'xs' })] : []),
      row([
        Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T([running, m.isUpdating ? 'New versions install themselves.' : 'New versions do not install themselves.', m.updated && !m.updated.isBack && m.updated.v === m.version ? `Updated to ${m.updated.v} at ${clock(m.updated.at)}.` : ''].filter(Boolean).join(' '), { size: 'caption', color: c.faint })] }),
        Box({ flexShrink: 0, children: [pill('updates', m.isUpdating ? 'Turn off' : 'Turn on', acts.updates)] }),
      ]),
      blocked !== '' && row([Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T(blocked, { size: 'caption', color: c.ask })] }), Box({ flexShrink: 0, children: [pill('look-now', 'Try again', acts.lookNow)] })]),
      row([Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T('Copies which parts have worked on this computer, with no names or chat text.', { size: 'caption', color: c.faint })] }), Box({ flexShrink: 0, children: [pill('check', 'Copy check', acts.check)] })]),
      m.newer !== '' && T(`Lanterns ${m.newer} is installed but has not loaded in this session. It does so by itself when the present reply ends.`, { size: 'caption', color: c.ask }),
    ].filter(Boolean),
  })
}
