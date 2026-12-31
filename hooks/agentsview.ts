// The control for sub-agents: "Sub-agents  - N +" and Stop agents, on every card and once on top for all sessions.
import { ALL, orderFor, wordDue, type Crew, type CrewPress } from './agents'
import type { Beat } from './beat'

const icon = (color: string, size: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}"><g fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"><path d="M12 8.5V13M12 13L5.5 16M12 13L18.5 16M12 13V16"/></g><circle cx="12" cy="5.5" r="3.2" fill="${color}"/><circle cx="5" cy="18.5" r="2.6" fill="${color}"/><circle cx="12" cy="18.8" r="2.6" fill="${color}"/><circle cx="19" cy="18.5" r="2.6" fill="${color}"/></svg>`

/** How many sub-agents of this session run now. A session that has gone runs none. */
export const runningOf = (b: Beat, isGone = false) => isGone ? 0 : b.kids?.some(k => k.kind === 'agent') || b.agents ? (b.kids ?? []).filter(k => k.kind === 'agent' && (k.state === 'work' || k.state === 'wait')).length : b.helpers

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
  const running = live > 0 ? `${live} running` : ''
  const isLate = b?.ver !== undefined && o !== undefined && wordDue({ ...o, stopAt: undefined }, { n: b.agents?.n }, b.startedAt) !== undefined
  const words = open.length > 0 && o?.stopAt !== undefined && now - o.stopAt < 600_000 ? (now - o.stopAt > 20_000 ? 'Not all have stopped yet' : 'Stopping them…')
    : set > 0 ? [running, `${set} ${set === 1 ? 'session has a number of its' : 'sessions have numbers of their'} own`].filter(Boolean).join(', ')
    : n === 0 ? running || (o?.stopAt !== undefined && now - o.stopAt < 60_000 ? 'Stopped. The work goes on without them' : 'None')
    : b ? [running, isLate ? 'it hears this at its next action' : `up to ${n} at once, a step each`].filter(Boolean).join(', ')
    : [running, `up to ${n} in each session`].filter(Boolean).join(', ')
  return { n, live, words: words[0]!.toUpperCase() + words.slice(1), isStopping: open.length > 0, isOn: n > 0 || live > 0 || set > 0 }
}

type Model = { all?: Crew; own: Map<string, Crew> }
/** `b`: the card's session, or unset for the one on top. `kit`: the building blocks and colours of view.ts. */
export function crewBar(m: Model | undefined, b: Beat | undefined, list: Beat[], press: ((b: Beat | undefined, list: Beat[], p: CrewPress) => void) | undefined, kit: any): any {
  if (!m || !press) return undefined
  const { Box, Button, Svg, L, row, c, look, now, stale, isNarrow, letter } = kit
  const s = crewSays(b, list, m.all, m.own, now, stale)
  const id = b?.id ?? ALL
  const who = b ? `of ${b.title}` : 'in every session'
  const tone = look === 'dark' ? '#C6A8FF' : '#6A3FC0', red = look === 'dark' ? '#FF9E9E' : '#B3353F'
  const key = (k: string, label: string, text: string, onPress: (() => void) | undefined, color = c.text, edge = c.line) =>
    Button({ key: `crew-${k}-${id}`, label, plain: true, onPress: onPress ?? (() => {}), children: [Box({ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', backgroundColor: c.lift, borderStyle: 'round', borderColor: edge, paddingX: 'md', paddingY: 'xs', children: [L(text, { mid: true, color: onPress ? color : c.faint, size: 'body', weight: 'bold' })] })] })
  const isOn = s.isOn
  return row([
    row([Svg && Svg({ source: icon(isOn ? tone : c.faint, letter), alt: '', width: letter, height: letter }), L(b ? 'Sub-agents' : 'Sub-agents, all sessions', { color: c.text, size: 'footnote', weight: 'semibold' })], { flexShrink: 0 }),
    row([
      key('less', `One sub-agent fewer ${who}`, '−', s.n > 0 ? () => press(b, list, { by: -1 }) : undefined),
      L(String(s.n), { color: s.n > 0 ? tone : c.soft, size: 'heading', weight: 'bold', tabular: true }),
      key('more', `One sub-agent more ${who}`, '+', () => press(b, list, { by: 1 })),
      key('five', `Five sub-agents more ${who}`, '+5', () => press(b, list, { by: 5 })),
    ], { flexShrink: 0 }),
    isOn && key('stop', `Stop all sub-agents ${who}`, 'Stop agents', () => press(b, list, { isStop: true }), red, red),
    L(s.words, { color: s.isStopping ? c.ask : c.soft, size: 'caption', tabular: true }),
  ], { key: `crew-${id}`, columnGap: 'md', rowGap: 'xs', flexWrap: 'wrap', ...(b ? {} : { backgroundColor: c.card, borderStyle: 'round', borderColor: isOn ? tone : c.line, paddingX: isNarrow ? 'sm' : 'md', paddingY: 'sm' }) })
}
