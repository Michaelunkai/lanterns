// The control for sub-agents: "Sub-agents  - N +" and Stop agents, on every card and once on top for all sessions.
import { LANE } from './term'
import { ALL, orderFor, wordDue, type Crew, type CrewPress } from './agents'
import type { Beat } from './beat'
import { distinct, engineWords, isRunning, type Kid } from './kids'
import { ticking } from './words'

const icon = (color: string, size: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}"><g fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"><path d="M12 8.5V13M12 13L5.5 16M12 13L18.5 16M12 13V16"/></g><circle cx="12" cy="5.5" r="3.2" fill="${color}"/><circle cx="5" cy="18.5" r="2.6" fill="${color}"/><circle cx="12" cy="18.8" r="2.6" fill="${color}"/><circle cx="19" cy="18.5" r="2.6" fill="${color}"/></svg>`

/** How many sub-agents of this session run now. A session that has gone runs none. */
export const runningOf = (b: Beat, isGone = false) => isGone ? 0 : b.kids?.some(k => k.kind === 'agent') || b.agents ? (b.kids ?? []).filter(k => k.kind === 'agent' && (k.state === 'work' || k.state === 'wait')).length : b.helpers

/** The red of what runs right now. Nothing else on the panel has it. */
export const LIVE_RED = { dark: '#FF5A5A', light: '#C4202E' }
/** "3 running now", and 0 as well: the figure is always there while sub-agents are in use. */
export const liveWords = (n: number) => `${n} running now`
/** The sub-agents at work in this session, in the order they began: as many as the figure says. */
export const atWork = (b: Beat, kids: Kid[], isGone = false): Kid[] => (runningOf(b, isGone) > 0 ? distinct(kids.filter(isRunning)) : [])
/** What one is doing this moment. Before its first word is heard, only that it is at work. */
export const doingOf = (k: Kid) => (k.doing && k.doing !== k.name ? k.doing : k.state === 'wait' ? 'Waiting' : 'Working')

/** The number and the few words beside it. */
export function crewSays(b: Beat | undefined, list: Beat[], all: Crew | undefined, own: Map<string, Crew>, now: number, stale: number) {
  const isGone = (x: Beat) => now - x.at > stale
  const o = b ? orderFor(own.get(b.id), all) : all
  const n = o?.n ?? 0
  const live = b ? runningOf(b, isGone(b)) : list.reduce((s, x) => s + runningOf(x, isGone(x)), 0)
  // Those that have not carried out your last Stop yet.
  const open = (b ? [b] : list).filter(x => { const y = orderFor(own.get(x.id), all); return x.agents !== undefined && !isGone(x) && y?.stopAt !== undefined && y.stopAt > Math.max(x.agents.stopped ?? 0, x.startedAt) })
  // A number set on a card alone counts on top too: Stop agents there ends those as well.
  const set = b ? 0 : list.filter(x => !isGone(x) && (orderFor(own.get(x.id), all)?.n ?? 0) !== n).length
  const isLate = b?.ver !== undefined && o !== undefined && wordDue({ ...o, stopAt: undefined }, { n: b.agents?.n }, b.startedAt) !== undefined
  const words = open.length > 0 && o?.stopAt !== undefined && now - o.stopAt < 600_000 ? (now - o.stopAt > 20_000 ? 'Not all have stopped yet' : 'Stopping them…')
    : set > 0 ? `${set} ${set === 1 ? 'session has a number of its' : 'sessions have numbers of their'} own`
    : n === 0 ? (live > 0 ? '' : o?.stopAt !== undefined && now - o.stopAt < 60_000 ? 'Stopped. The work goes on without them' : 'None')
    : b ? (isLate ? 'it hears this at its next action' : `up to ${n} at once, a step each`)
    : `up to ${n} in each session`
  return { n, live, words: words.slice(0, 1).toUpperCase() + words.slice(1), isStopping: open.length > 0, isOn: n > 0 || live > 0 || set > 0 }
}

type Model = { all?: Crew; own: Map<string, Crew> }
/** `b`: the card's session, or unset for the one on top. `kit`: the building blocks and colours of view.ts. */
export function crewBar(m: Model | undefined, b: Beat | undefined, list: Beat[], press: ((b: Beat | undefined, list: Beat[], p: CrewPress) => void) | undefined, kit: any, kids: Kid[] = []): any {
  if (!m || !press) return undefined
  const { Box, Button, Svg, L, row, c, look, now, stale, isNarrow, letter, isTerm, isLane, T, lane } = kit
  const s = crewSays(b, list, m.all, m.own, now, stale)
  const id = b?.id ?? ALL
  const who = b ? `of ${b.title}` : 'in every session'
  const tone = look === 'dark' ? '#C6A8FF' : '#6A3FC0', red = look === 'dark' ? '#FF9E9E' : '#B3353F'
  const key = (k: string, label: string, text: string, onPress: (() => void) | undefined, color = c.text, edge = c.line) =>
    Button({ key: `crew-${k}-${id}`, label, plain: true, onPress: onPress ?? (() => {}), children: [Box({ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', backgroundColor: c.lift, borderStyle: 'round', borderColor: edge, paddingX: 'md', paddingY: 'xs', children: [L(text, { mid: true, color: onPress ? color : c.faint, size: 'body', weight: 'bold' })] })] })
  const isOn = s.isOn
  const hot = LIVE_RED[look as 'dark' | 'light']
  // In a terminal: in the same columns as every other button, the number in one of them.
  const inMiddle = (text: string, color: string) => Box({ flexDirection: 'row', justifyContent: 'center', flexGrow: 1, children: [T(text, { color, weight: 'bold' })] })
  const grid = () => Box({ key: `crew-${id}`, flexDirection: 'column', children: [
    lane('Sub-agents', [
      key('less', `One sub-agent fewer ${who}`, isTerm ? 'One less' : '−  One less', () => press(b, list, { by: s.n > 0 ? -1 : 0 }), s.n > 0 ? c.text : c.faint),
      inMiddle(s.n > 0 ? `${s.n} at once` : 'None', s.n > 0 ? tone : c.soft),
      key('more', `One sub-agent more ${who}`, isTerm ? 'One more' : '+  One more', () => press(b, list, { by: 1 })),
      key('five', `Five sub-agents more ${who}`, isTerm ? 'Five more' : '»  Five more', () => press(b, list, { by: 5 })),
    ], 4),
    isOn && lane('', [key('stop', `Stop all sub-agents ${who}`, 'Stop agents', () => press(b, list, { isStop: true }), red, red), Box({ key: `crew-live-${id}`, paddingLeft: isTerm ? 1 : 'xs', children: [T(`● ${liveWords(s.live)}`, { color: hot, weight: 'bold' })] })], 2),
    s.words !== '' && s.words !== 'None' && (!isTerm || !isOn || s.isStopping) && Box({ ...(isTerm ? { paddingLeft: LANE } : {}), children: [T(s.words, { color: s.isStopping ? c.ask : c.soft })] }),
  ].filter(Boolean) })
  const bar = lane ? grid() : row([
    isTerm ? Box({ width: LANE, flexShrink: 0, children: [T('Sub-agents', { color: c.soft })] }) : isLane ? undefined : row([Svg && Svg({ source: icon(isOn ? tone : c.faint, letter), alt: '', width: letter, height: letter }), L(b ? 'Sub-agents' : 'Sub-agents, all sessions', { color: c.text, size: 'footnote', weight: 'semibold' })], { flexShrink: 0 }),
    row([
      key('less', `One sub-agent fewer ${who}`, '−', () => press(b, list, { by: s.n > 0 ? -1 : 0 }), s.n > 0 ? c.text : c.faint),
      L(String(s.n), { color: s.n > 0 ? tone : c.soft, size: 'heading', weight: 'bold', tabular: true }),
      key('more', `One sub-agent more ${who}`, '+', () => press(b, list, { by: 1 })),
      key('five', `Five sub-agents more ${who}`, '+5', () => press(b, list, { by: 5 })),
    ], { flexShrink: 0 }),
    isOn && key('stop', `Stop all sub-agents ${who}`, 'Stop agents', () => press(b, list, { isStop: true }), red, red),
    isOn && Box({ key: `crew-live-${id}`, flexShrink: 0, children: [L(`● ${liveWords(s.live)}`, { color: hot, size: 'footnote', weight: 'bold', tabular: true })] }),
    // In a terminal the number and the red count say it already.
    s.words !== '' && (!isTerm || !isOn || s.isStopping) && L(s.words, { color: s.isStopping ? c.ask : c.soft, size: 'caption', tabular: true }),
  ], { key: `crew-${id}`, columnGap: isTerm ? 1 : 'md', rowGap: 'xs', flexWrap: 'wrap', ...(b || isTerm || isLane ? {} : { backgroundColor: c.card, borderStyle: 'round', borderColor: isOn ? tone : c.line, paddingX: isNarrow ? 'sm' : 'md', paddingY: 'sm' }) })
  if (!isTerm || kids.length === 0) return bar
  // In a terminal the list of steps can be hundreds of rows long: what each sub-agent does stands above it, right here.
  const cut = (text: string, p: Record<string, unknown>) => Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [T(text, { wrap: 'truncate-end', ...p })] })
  const fixed = (text: string, p: Record<string, unknown>) => Box({ flexShrink: 0, children: [T(text, p)] })
  const line = (children: any[]) => Box({ flexDirection: 'row', columnGap: 1, children: children.filter(Boolean) })
  const rows = kids.map((k, i) => {
    const isLast = i === kids.length - 1, on = engineWords(k)
    return Box({ key: `kid-${k.id}`, flexDirection: 'column', children: [
      line([fixed(isLast ? '└─' : '├─', { color: c.faint }), fixed('●', { color: hot }), cut(k.name, { color: c.text, weight: 'bold' }), k.of ? fixed(`${k.done ?? 0} of ${k.of}`, { color: c.soft }) : undefined, k.since !== undefined && fixed(ticking(Math.max(0, now - k.since)), { color: hot })]),
      line([fixed(isLast ? '    ' : '│   ', { color: c.faint }), cut(doingOf(k), { color: k.state === 'wait' ? c.ask : c.soft }), on !== '' && fixed(on, { color: c.faint })]),
    ] })
  })
  return Box({ key: `crewed-${id}`, flexDirection: 'column', children: [bar, ...rows] })
}
/** The figure alone, for a session drawn as a single line. Unset while it uses no sub-agents. */
export function crewCount(m: Model | undefined, b: Beat, now: number, stale: number): number | undefined {
  if (!m) return undefined
  const live = runningOf(b, now - b.at > stale)
  return live > 0 || (now - b.at <= stale && (orderFor(m.own.get(b.id), m.all)?.n ?? 0) > 0) ? live : undefined
}
