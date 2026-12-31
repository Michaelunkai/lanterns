// What the panel shows. Takes plain data, returns a tree; every press is handed in.
import type { Beat } from './beat'
import { estimate, estimateTail, estimateTurn, kindOf, lastOf, wordsOf, record, type Estimate, type Learned, type Range } from './estimate'
import { figure, gauge, glyph, horizon, segments, SPIRITS, unlit, type Look, type Mood } from './figures'
import type { Ask, Order } from './pause'
import { isApp } from './roster'
import { about, clock, modelName, range, span, ticking } from './words'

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
  look: Look
  open: string
  self: string
  isDemo: boolean
  canOpen: boolean
}
export type Acts = {
  toggle: (id: string) => void
  jump: (b: { lid?: string; title: string }) => void
  say: (b: Beat, text: string) => void
  look: () => void
  leaveDemo: () => void
  hold: (list: Beat[]) => void
  run: (list: Beat[]) => void
  handoff: (b: Beat) => void
  all: (cmd: string) => unknown
}

const INK = {
  dark: { page: '#10121C', card: '#1A1D2B', lift: '#232739', line: '#2C3147', text: '#F3F4FB', soft: '#B4BAD2', faint: '#8A91AE', ask: '#FFC24D', askCard: '#2C2417', askLine: '#6B5222', ok: '#5BDDA2', slow: '#FF9E78', hold: '#AAB5FF', holdCard: '#1B1F3A', holdLine: '#3A4380' },
  light: { page: '#F4F5FA', card: '#FFFFFF', lift: '#ECEEF6', line: '#DCDFEB', text: '#1B1E2C', soft: '#4C5269', faint: '#676D85', ask: '#8A5300', askCard: '#FFF5DF', askLine: '#F0CD85', ok: '#0E7A4B', slow: '#B4441B', hold: '#3F4DB8', holdCard: '#EEF0FF', holdLine: '#C3CAF7' },
}
/** A spirit's colour, readable as text on a light card too. */
const tint = (k: number, look: Look) => (look === 'dark' ? SPIRITS[k]!.b : SPIRITS[k]!.c)

export const STALE = 75_000
const QUIET = 4 * 60_000
export const working = (b: Beat, now: number) => b.ms + (b.since === undefined ? 0 : Math.max(0, now - b.since))

type Seen = { b: Beat; mood: Mood; est: Estimate; press: Press; kind: number; pct: number; done: number; total: number; isGone: boolean }

/** What the left button of a card does now: pause it, resume it, or wait for one of those. Every card has one. */
export type Press = 'pause' | 'run' | 'pausing' | 'resuming'
export function pressOf(b: Beat, now: number, order: Order | undefined): Press {
  const isGone = now - b.at > STALE
  // Fresh orders show at once; the session's own word decides after that.
  if (order?.want === 'run' && (b.hold || b.isCut) && now - order.at < 20_000) return 'resuming'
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
  if (b.state === 'rest') return { mood: b.jobs?.length || b.helpers > 0 ? 'plain' : 'rest', isGone }
  return { mood: now - b.moved > QUIET ? 'quiet' : 'work', isGone }
}

const cache = new Map<string, { key: string; est: Estimate }>()
/** The estimate moves with the working clock; five seconds is finer than anything shown. */
function estOf(b: Beat, now: number, l: Learned): Estimate {
  const t = working(b, now)
  const key = [Math.floor((b.jobs ? now - b.moved : t) / 5000), b.state, b.isMid, b.steps.map(s => s.id + s.status[0]! + s.text.length + (s.b ?? '')).join(), l.steps.length, l.scores.length, l.turns.length, b.turn, b.jobs?.length].join('|')
  const hit = cache.get(b.id)
  if (hit?.key === key) return hit.est
  const hasOpen = b.steps.some(s => s.status === 'now' || s.status === 'todo')
  const lastEnd = Math.max(0, ...b.steps.map(s => s.b ?? 0))
  // Every session that runs gets a number. What little is behind it shows in `isRough`.
  const est: Estimate =
    hasOpen ? estimate(b.steps, t, l)
    : b.state === 'rest' && b.jobs?.length ? { ...estimateTurn(Math.max(0, now - b.moved), l, { k: kindOf(b.jobs[0]!), w: wordsOf(b.jobs[0]!) }), isRough: true }
    : b.state === 'ask' && !b.isMid ? { ...estimateTail(0, 0), basis: 'none', total: undefined }
    : b.steps.length > 0 ? estimateTail(Math.max(0, t - lastEnd), b.steps.length)
    : estimateTurn(t - b.turn, l, b.asked)
  cache.set(b.id, { key, est })
  return est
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

const ORDER: Record<Mood, number> = { ask: 0, work: 1, quiet: 1, plain: 2, hold: 2, rest: 3, done: 4 }

export function draw(ui: any, m: Model, columns: number, placement: string, acts: Acts): any {
  const { Box, Text, Button, Svg, Input } = ui
  const c = INK[m.look]
  const canSvg = typeof Svg === 'function'
  const px = Math.max(260, Math.min(1100, Math.round(columns * 8)))
  const isNarrow = columns < 44
  const T = (text: string, p: Record<string, unknown> = {}) => Text({ color: c.soft, ...p, children: [text] })
  const row = (children: any[], p: Record<string, unknown> = {}) => Box({ flexDirection: 'row', columnGap: 'sm', alignItems: 'center', ...p, children: children.filter(Boolean) })
  const col = (children: any[], p: Record<string, unknown> = {}) => Box({ flexDirection: 'column', ...p, children: children.filter(Boolean) })
  const pill = (key: string, label: string, onPress: () => void, isMain = false) =>
    Button({
      key, label, plain: true, onPress,
      children: [Box({ backgroundColor: isMain ? c.ask : c.lift, borderStyle: 'round', borderColor: isMain ? c.ask : c.line, paddingX: 'md', paddingY: 'xs', children: [Text({ color: isMain ? (m.look === 'dark' ? '#2B1A00' : '#FFFFFF') : c.text, size: 'footnote', weight: 'medium', children: [label] })] })],
    })

  const kinds = assign(m.beats)
  const seen: Seen[] = m.beats.map(b => {
    const { mood, isGone } = moodOf(b, m.now)
    const est = estOf(b, m.now, m.learned)
    const live = b.steps.filter(s => s.status !== 'skip')
    const done = live.filter(s => s.status === 'done').length
    const now = live.find(s => s.status === 'now')
    const left = now ? est.steps[now.id]?.mid : undefined
    const spent = now ? Math.max(0, working(b, m.now) - (now.a ?? 0)) : 0
    const part = left === undefined ? 0 : spent / (spent + left)
    return { b, mood, isGone, est, press: pressOf(b, m.now, m.orders.get(b.id)), kind: kinds.get(b.id)!, done, total: live.length, pct: live.length ? (done + part * (now ? 1 : 0)) / live.length : 0 }
  })
  seen.sort((x, y) => ORDER[x.mood] - ORDER[y.mood] || (x.est.total?.mid ?? 9e9) - (y.est.total?.mid ?? 9e9) || y.b.moved - x.b.moved)

  const busy = seen.filter(s => s.mood === 'work' || s.mood === 'quiet' || s.mood === 'ask')
  const timed = busy.filter(s => s.est.total)
  const all = lastOf(timed.map(s => s.est.total!))
  const asks = seen.filter(s => s.mood === 'ask').length
  const works = busy.length - asks
  const helds = seen.filter(s => s.mood === 'hold').length
  const canHold = seen.filter(s => s.press === 'pause').map(s => s.b)
  const canRun = seen.filter(s => s.press === 'run').map(s => s.b)

  // ---- the small form of a minimized pane ----
  if (placement === 'widget') {
    return Box({
      flexDirection: 'column', backgroundColor: c.page, padding: 'sm', rowGap: 'xs',
      children: [
        row(seen.slice(0, 5).map(s => (canSvg ? Svg({ source: figure(s.kind, s.mood, s.pct, m.look, 34), alt: s.b.title, width: 34, height: 34 }) : T('●', { color: tint(s.kind, m.look) }))), { columnGap: 'xs' }),
        T(asks ? `${asks} ${asks === 1 ? 'needs' : 'need'} you` : all ? `All done in ${range(all)}` : works ? `${works} working` : 'All quiet', { color: asks ? c.ask : c.text, size: 'footnote', weight: 'semibold' }),
      ],
    })
  }

  // ---- top ----
  const headline =
    all && timed.length === busy.length ? `${isNarrow ? 'Done' : 'All done'} around ${clock(m.now + all.mid)}`
    : all ? `${timed.length} of ${busy.length} done around ${clock(m.now + all.mid)}`
    : busy.length ? `${busy.length} ${busy.length === 1 ? 'session' : 'sessions'} at work`
    : helds ? `${helds} ${helds === 1 ? 'session' : 'sessions'} paused`
    : seen.length ? 'Only background work' : 'Nothing is running'
  const sub = all
    ? `between ${clock(m.now + all.lo)} and ${clock(m.now + all.hi)}${asks ? ', once you answer' : ''}`
    : busy.length ? 'Waiting for you'
    : helds ? 'Nothing runs until you press Resume' : seen.length ? 'No session is on a reply right now' : 'A session shows here while it works, waits for you or is paused'
  const chip = (text: string, color: string) => row([T('●', { color, size: 'caption' }), T(text, { color: c.soft, size: 'footnote' })], { columnGap: 'xs' })
  const top = row(
    [
      col([
        T(headline, { color: c.text, size: 'title', weight: 'bold', tabular: true }),
        T(sub, { size: 'footnote', tabular: true }),
        row([asks > 0 && chip(`${asks} ${asks === 1 ? 'needs' : 'need'} you`, '#FFB224'), works > 0 && chip(`${works} working`, SPIRITS[0]!.b), helds > 0 && chip(`${helds} paused`, '#8C9BFF')], { columnGap: 'md', flexWrap: 'wrap', marginTop: 'xs' }),
      ], { flexGrow: 1, flexShrink: 1 }),
      pill('look', m.look === 'dark' ? 'Light' : 'Dark', acts.look),
    ],
    { alignItems: 'flex-start' },
  )

  // ---- one button for all ----
  const big = (key: string, kind: 'pause' | 'run', label: string, onPress: () => void) => {
    const ink = kind === 'run' ? '#06331F' : '#10164A'
    return Button({
      key, label, plain: true, onPress,
      children: [Box({ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', columnGap: 'sm', backgroundColor: kind === 'run' ? '#4FDDA0' : '#A3B0FF', borderStyle: 'round', borderColor: kind === 'run' ? '#7CF0BE' : '#C3CCFF', paddingX: 'lg', paddingY: 'sm', children: [canSvg && Svg({ source: glyph(kind, ink), alt: '', width: 14, height: 14 }), Text({ color: ink, size: 'body', weight: 'bold', children: [label] })].filter(Boolean) })],
    })
  }
  const allButton = canHold.length > 0
    ? big('all', 'pause', canHold.length > 1 ? `Pause all ${canHold.length} sessions` : 'Pause all', () => acts.hold(canHold))
    : canRun.length > 0 ? big('all', 'run', canRun.length > 1 ? `Resume all ${canRun.length} sessions` : 'Resume all', () => acts.run(canRun)) : undefined

  // Your own commands for every session. The first press only arms them.
  const wide = (cmd: string, kind: 'hand' | 'off', color: string) => {
    const isArmed = m.armed === cmd
    const ink = isArmed ? '#2B1A00' : color
    return Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: [Button({
      key: 'all-' + cmd, label: isArmed ? `Press again to run your /${cmd} command` : `${cmd}: runs your /${cmd} command`, plain: true, onPress: () => acts.all(cmd),
      children: [Box({ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', columnGap: 'sm', backgroundColor: isArmed ? '#FFC24D' : c.lift, borderStyle: 'round', borderColor: isArmed ? '#FFD98C' : c.line, paddingX: 'md', paddingY: 'xs', children: [canSvg && Svg({ source: glyph(kind, ink), alt: '', width: 12, height: 12 }), Text({ color: isArmed ? ink : c.text, size: 'footnote', weight: 'semibold', wrap: 'truncate-end', children: [isArmed ? (isNarrow ? 'Press again' : `Press again: ${cmd}`) : cmd] })].filter(Boolean) })],
    })] })
  }
  const commands = Box({ flexDirection: 'row', columnGap: 'sm', children: [wide('handall', 'hand', m.look === 'dark' ? '#6FE3E1' : '#0C7C80'), wide('alloff', 'off', m.look === 'dark' ? '#FF9E9E' : '#B3353F')] })
  const said = m.note && T(m.note.text, { size: 'footnote', color: m.note.isBad ? c.slow : c.soft })

  // ---- the horizon ----
  let sky: any
  if (canSvg && timed.length > 1 && !isNarrow) {
    const top_ = Math.max(...timed.map(s => s.est.total!.hi)) / 60_000
    const marks = [2, 5, 10, 15, 30, 60, 120, 240, 480, 960].filter(t => t <= top_ * 0.92).slice(-4)
    const lanes = timed.map(s => ({ kind: s.kind, mood: s.mood, lo: Math.round(s.est.total!.lo / 60_000), mid: Math.round(s.est.total!.mid / 60_000), hi: Math.round(s.est.total!.hi / 60_000), label: s.b.title }))
    sky = Box({
      flexDirection: 'column', backgroundColor: c.card, borderStyle: 'round', borderColor: c.line, paddingX: 'md', paddingY: 'sm', rowGap: 'xs',
      children: [
        T('Who finishes when', { size: 'footnote', weight: 'medium', color: c.soft }),
        Svg({ source: horizon(lanes, marks.map(t => ({ at: t, text: t < 60 ? `${t} min` : `${t / 60} h` })), top_, m.look, px - 40), alt: timed.map(s => `${s.b.title}: ${range(s.est.total!)} left`).join('. ') }),
      ],
    })
  }

  // ---- one session ----
  const card = (s: Seen) => {
    const { b, mood, est } = s
    const isAsk = mood === 'ask'
    const isOpen = m.open === b.id
    const now = b.steps.find(x => x.status === 'now')
    const color = isAsk ? '#FFB224' : mood === 'hold' ? '#8C9BFF' : mood === 'done' ? '#3FCF8E' : SPIRITS[s.kind]!.b
    const left = est.total
    const isBusy = mood === 'work' || mood === 'quiet' || isAsk
    const isHeld = mood === 'hold'
    const hand = b.handoff
    const unheard = m.asks.get(b.id)
    const isAsked = unheard !== undefined && !unheard.isTaken && !hand
    const big = hand?.state === 'done' && !isHeld ? 'Handed off' : s.press === 'pausing' ? 'Pausing…' : s.press === 'resuming' ? 'Resuming…' : isHeld ? 'Paused' : mood === 'done' ? 'Done' : left ? about(left.mid) : isAsk ? 'Needs you' : 'Stopped'
    const small =
      isHeld ? (left ? `${about(left.mid)} left` : '')
      : mood === 'done' ? `took ${span(working(b, m.now))}`
      : left ? range(left)
      : isBusy ? `${ticking(working(b, m.now) - b.turn)} so far` : ''
    const askedFor = m.now - (m.orders.get(b.id)?.at ?? m.now)
    const line =
      isAsked ? (m.now - unheard.at > 15_000 ? 'It does not answer, so /handoff did not run.' : 'Asking it to hand off')
      : hand?.state === 'waiting' ? 'Ending the reply, then /handoff'
      : hand?.state === 'running' ? '/handoff is running'
      : hand?.state === 'missing' ? 'There is no /handoff command here, so nothing was sent.'
      : hand?.state === 'failed' ? '/handoff did not run. Open it and type /handoff.'
      : hand?.state === 'done' && !isHeld ? (s.total > s.done ? `Handed off with ${s.total - s.done} steps left` : 'Handed off')
      : s.press === 'pausing' && !isHeld ? (askedFor > 15_000 ? 'It does not answer. Open it and press Stop.' : 'Asking it to stop')
      : isAsk ? (b.ask ?? 'Waiting for your answer')
      : mood === 'plain' ? `In the background: ${b.jobs?.[0] ?? `${b.helpers} ${b.helpers === 1 ? 'helper' : 'helpers'}`}`
      : isBusy && b.ver === undefined && b.steps.length === 0 ? 'Its steps show here once the panel has loaded in it'
      : isHeld && s.press === 'pausing' ? (b.hold?.stuck ? `Still stopping: ${b.hold.stuck}` : 'Stopping its work and helpers')
      : now ? `${isHeld ? 'Stopped at step' : 'Step'} ${s.done + 1} of ${s.total}: ${now.text}`
      : isHeld ? 'Nothing runs until you resume'
      : mood === 'done' ? (s.total ? `All ${s.total} steps finished` : 'Finished its reply')
      : s.total > s.done ? (s.isGone ? `Closed with ${s.total - s.done} steps left` : `Stopped with ${s.total - s.done} steps left`)
      : b.doing?.what ?? (isBusy ? 'Thinking' : 'Waiting for your next message')
    const nowLeft = now ? est.steps[now.id] : undefined
    const third =
      isHeld && hand?.state === 'done' ? 'Handed off, still paused'
      : isHeld ? (b.hold!.stuck ? 'Open it and press Stop if this stays' : [b.hold!.jobs.length ? `ended ${b.hold!.jobs.length} background ${b.hold!.jobs.length === 1 ? 'job' : 'jobs'}` : '', b.hold!.held ? `${b.hold!.held} waiting for you to resume` : ''].filter(Boolean).join(' · '))
      : b.isCut ? 'Cut off in the middle. Resume picks it up.'
      : mood === 'quiet' ? `No sign of life for ${ticking(m.now - b.moved)}`
      : isBusy && now ? [nowLeft ? (est.isLong ? 'this step runs longer than usual' : `this step ${about(nowLeft.mid)} more`) : `${ticking(working(b, m.now) - (now.a ?? 0))} on this step`, b.doing && !isAsk ? b.doing.what : ''].filter(Boolean).join(' · ')
      : isBusy && est.basis === 'tail' ? 'Every step is ticked; finishing the reply'
      : isBusy && b.steps.length === 0 && left ? 'No step list, so this is for the whole reply'
      : ''
    const marks = b.steps.filter(x => x.status !== 'skip').map(x => x.status as 'done' | 'now' | 'todo')
    const part = nowLeft ? (working(b, m.now) - (now!.a ?? 0)) / (working(b, m.now) - (now!.a ?? 0) + nowLeft.mid) : 0.1
    const brief = (ms: number) => (ms < 45_000 ? '<1m' : ms < 90 * 60_000 ? `${Math.round(ms / 60_000)}m` : `${(ms / 3_600_000).toFixed(1)}h`)
    const times = b.steps.filter(x => x.status !== 'skip').map(x => (x.status === 'done' ? (x.a !== undefined && x.b !== undefined ? brief(x.b - x.a) : '') : est.steps[x.id] ? `~${brief(est.steps[x.id]!.mid)}` : ''))
    const size = isNarrow ? 52 : 76

    const head = Button({
      key: `card-${b.id}`,
      label: `${b.title}: ${big}. ${isOpen ? 'Hide' : 'Show'} its steps`,
      plain: true,
      onPress: () => acts.toggle(b.id),
      children: [
        col([
          row([
            canSvg ? Svg({ source: figure(s.kind, mood, s.pct, m.look, size), alt: `${SPIRITS[s.kind]!.name}, ${Math.round(s.pct * 100)}% done`, width: size, height: size }) : T('◉', { color }),
            col([
              T(b.title, { color: c.text, size: 'body', weight: 'semibold', ...(isNarrow ? { maxLines: 2 } : { wrap: 'truncate-end' }) }),
              T(line, { color: isAsk ? c.ask : c.soft, size: 'footnote', maxLines: 2 }),
              third !== '' && T(third, { color: mood === 'quiet' || (est.isLong && !isAsk) ? c.slow : c.faint, size: 'caption', wrap: 'truncate-end', tabular: true }),
            ], { flexGrow: 1, flexShrink: 1, minWidth: 0, rowGap: 0 }),
            col([
              T(big, { color: isAsk ? c.ask : isHeld ? c.hold : mood === 'done' ? c.ok : mood === 'rest' ? c.faint : m.look === 'dark' ? c.text : c.text, size: isNarrow ? 'body' : 'heading', weight: 'bold', tabular: true, wrap: 'truncate-end' }),
              est.isRough && left && !isHeld && T('first guess', { size: 'caption', color: c.slow, wrap: 'truncate-end' }),
              small !== '' && T(small, { size: 'caption', color: c.faint, tabular: true, wrap: 'truncate-end' }),
            ], { alignItems: 'flex-end', flexShrink: 0 }),
          ], { columnGap: 'md' }),
          marks.length > 0 && canSvg && Svg({ source: segments(marks, part, color, m.look, px - 40, times), alt: `${s.done} of ${s.total} steps done` }),
          marks.length > 0 && !canSvg && T(`${'━'.repeat(s.done)}${'─'.repeat(s.total - s.done)} ${s.done}/${s.total}`, { color }),
        ], { rowGap: 'sm' }),
      ],
    })

    // Both buttons, on every card, in every state and at every width. While one is being carried out it says so.
    const action = (key: string, label: string, kind: 'pause' | 'run' | 'hand', text: string, press: (() => void) | undefined) => {
      const isRun = kind === 'run' && press !== undefined
      const ink = press === undefined ? c.faint : isRun ? (m.look === 'dark' ? '#06331F' : '#FFFFFF') : c.text
      const mark = press === undefined ? c.faint : isRun ? ink : kind === 'hand' ? (m.look === 'dark' ? '#6FE3E1' : '#0C7C80') : m.look === 'dark' ? '#AAB5FF' : '#3F4DB8'
      return Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: [Button({
        key, label, plain: true, onPress: press ?? (() => {}),
        children: [Box({ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', columnGap: 'sm', backgroundColor: isRun ? (m.look === 'dark' ? '#4FDDA0' : '#0E7A4B') : c.lift, borderStyle: 'round', borderColor: isRun ? (m.look === 'dark' ? '#7CF0BE' : '#0E7A4B') : c.line, paddingX: 'md', paddingY: 'xs', children: [canSvg && Svg({ source: glyph(kind, mark), alt: '', width: 12, height: 12 }), Text({ color: ink, size: 'footnote', weight: 'semibold', wrap: 'truncate-end', children: [text] })].filter(Boolean) })],
      })] })
    }
    const isHanding = isAsked ? m.now - unheard!.at <= 15_000 : hand?.state === 'waiting' || hand?.state === 'running'
    const toggle =
      s.press === 'pausing' ? action(`hold-${b.id}`, `Pausing ${b.title}`, 'pause', 'Pausing…', undefined)
      : s.press === 'resuming' ? action(`hold-${b.id}`, `Resuming ${b.title}`, 'run', 'Resuming…', undefined)
      : s.press === 'run' ? action(`hold-${b.id}`, `Resume ${b.title}`, 'run', 'Resume', () => acts.run([b]))
      : action(`hold-${b.id}`, `Pause ${b.title}`, 'pause', 'Pause', () => acts.hold([b]))
    const handoff = isHanding ? action(`hand-${b.id}`, `Handing off ${b.title}`, 'hand', 'Handing off…', undefined) : action(`hand-${b.id}`, `handoff ${b.title}`, 'hand', 'handoff', () => acts.handoff(b))

    const list = () => {
      const t = working(b, m.now)
      const mark = { done: '✓', now: '●', todo: '○', skip: '–' }
      const next = b.steps.filter(x => x.status === 'todo')
      const shown = isOpen ? b.steps : next.slice(0, 3)
      const more = isOpen ? [] : next.slice(3)
      return [...shown.map(x => {
        const e = est.steps[x.id]
        const time =
          x.status === 'done' ? (x.a !== undefined && x.b !== undefined ? `${x.isBatch ? '~' : ''}${span(x.b - x.a)}` : '')
          : x.status === 'now' ? (e ? `${about(e.mid)} left` : ticking(t - (x.a ?? t)))
          : x.status === 'todo' && e ? about(e.mid) : ''
        return row([
          T(mark[x.status], { color: x.status === 'done' ? c.ok : x.status === 'now' ? tint(s.kind, m.look) : c.faint, size: 'footnote' }),
          Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T(x.text, { color: x.status === 'now' ? c.text : x.status === 'done' ? c.faint : c.soft, size: 'footnote', weight: x.status === 'now' ? 'semibold' : 'regular', maxLines: 2 })] }),
          Box({ flexShrink: 0, children: [T(time, { color: x.status === 'now' ? c.text : c.faint, size: 'footnote', tabular: true })] }),
        ], { key: `s-${x.id}` } as any)
      }), more.length > 0 && T(`and ${more.length} more, ${about(more.reduce((sum, x) => sum + (est.steps[x.id]?.mid ?? 0), 0))}`, { size: 'caption', color: c.faint })]
    }
    const why =
      est.basis === 'session' ? `From ${est.finished} finished ${est.finished === 1 ? 'step' : 'steps'} here and ${est.history} from before.`
      : est.basis === 'history' ? `From ${est.history} steps in past sessions. It sharpens as steps finish here.`
      : est.basis === 'turns' ? `No step list, so this goes by ${est.history} past replies.`
      : est.basis === 'guess' ? 'A first guess from a common length for such work. It turns into your own pace as steps and replies finish.' : ''
    const facts = [b.folder, modelName(b.model), b.ctx !== undefined ? `context ${Math.round(b.ctx)}% full` : '', b.helpers > 0 ? `${b.helpers} ${b.helpers === 1 ? 'helper' : 'helpers'} running` : ''].filter(Boolean).join(' · ')
    const isSelf = b.id === m.self
    return Box({
      key: `box-${b.id}`,
      flexDirection: 'column', backgroundColor: isAsk ? c.askCard : isHeld ? c.holdCard : c.card, borderStyle: 'round', borderColor: isAsk ? c.askLine : isHeld ? c.holdLine : c.line, paddingX: 'md', paddingY: 'sm', rowGap: 'sm',
      children: [
        head,
        (isOpen ? b.steps.length > 0 : s.total > s.done && b.steps.some(x => x.status === 'todo')) && col(list(), { rowGap: 'xs', paddingTop: 'xs' }),
        isOpen && col([T(facts, { size: 'caption', color: c.faint }), why !== '' && T(why, { size: 'caption', color: c.faint })]),
        Box({ flexDirection: 'row', columnGap: 'sm', children: [handoff, toggle] }),
        isSelf ? isOpen && T('You are in this session.', { size: 'caption', color: c.faint }) : (isOpen || isAsk) && m.canOpen && row([pill(`go-${b.id}`, isAsk ? 'Answer it' : 'Open session', () => acts.jump(b), isAsk)]),
        isOpen && !isSelf && !s.isGone && b.lid !== undefined && Input({ key: `say-${b.id}`, label: 'Message', placeholder: 'Write to this session and press Enter', value: '', submitLabel: 'Send', onSubmit: (text: string) => acts.say(b, text) }),
      ].filter(Boolean),
    })
  }

  // ---- bottom ----
  const limits = [...m.beats].filter(b => b.limits?.length).sort((x, y) => y.at - x.at)[0]?.limits ?? []
  const names: Record<string, string> = { five_hour: '5 hours', seven_day: 'Week' }
  const gauges = limits.filter(l => names[l.kind]).map(l =>
    col([
      row([T(names[l.kind]!, { size: 'caption' }), T(`${Math.round(l.pct)}% used`, { size: 'caption', color: l.pct >= 85 ? c.slow : c.faint, tabular: true })], { justifyContent: 'space-between' }),
      canSvg && Svg({ source: gauge(l.pct / 100, l.pct >= 85 ? '#F5794E' : SPIRITS[4]!.b, m.look, Math.round(px / 2 - 40)), alt: `${Math.round(l.pct)}% used` }),
    ], { flexGrow: 1, rowGap: 'xs' }))
  const r = record(m.learned)
  const proof = r
    ? `Checked against ${r.n} finished estimates: typically off by ${r.factor.toFixed(1)} times, and the range held ${Math.round(r.held * 100)}% of the time.`
    : 'Still learning your pace, so ranges are wide. Its real accuracy shows here once some lists are finished.'

  return Box({
    flexDirection: 'column', backgroundColor: c.page, paddingX: isNarrow ? 'sm' : 'md', paddingY: 'md', rowGap: 'sm',
    children: [
      m.isDemo && row([T('Sample data', { color: c.ask, size: 'footnote', weight: 'semibold' }), pill('leave-demo', 'Show my sessions', acts.leaveDemo)], { justifyContent: 'space-between' }),
      top,
      allButton,
      commands,
      said,
      sky,
      seen.length === 0 && col([canSvg && Svg({ source: unlit(m.look), alt: 'An unlit lantern', width: 120, height: 120 }), T('Sessions show here by themselves while they run.', { size: 'footnote' })], { alignItems: 'center', rowGap: 'sm', paddingY: 'lg' }),
      ...seen.map(card),
      gauges.length > 0 && Box({ flexDirection: 'row', columnGap: 'lg', backgroundColor: c.card, borderStyle: 'round', borderColor: c.line, paddingX: 'md', paddingY: 'sm', children: gauges }),
      T(proof, { size: 'caption', color: c.faint }),
    ].filter(Boolean),
  })
}
export type { Range }
