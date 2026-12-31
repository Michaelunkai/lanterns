// The queue at the top of the panel: how many run at once, who runs, and who comes next.
import type { Line, LinePress, Place } from './line'

const nth = (n: number) => (n === 1 ? 'next' : `${n}${n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : n % 10 === 1 && n % 100 !== 11 ? 'st' : 'th'} in line`)
/** What a waiting card says of itself. */
export const waitWords = (spot: number) => (spot > 0 ? `In the queue, ${nth(spot)}. It starts by itself and uses nothing until then.` : 'In the queue. It starts by itself and uses nothing until then.')

const MOST = 12
/** `kit`: the building blocks and colours of view.ts. */
export function lineBox(l: Line | undefined, press: (p: LinePress) => void, kit: any) {
  const { Box, T, row, col, pill, c, isNarrow } = kit
  const most = l?.most ?? 1
  const list = l?.isOn ? l.list : []
  const n = (s: Place['state']) => list.filter(p => p.state === s).length
  const grow = (x: any) => Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [x] })
  const fixed = (children: any[]) => Box({ flexShrink: 0, flexDirection: 'row', columnGap: 'xs', alignItems: 'center', children })
  const words = !l?.isOn
    ? `Off. Turned on, ${most === 1 ? 'one session runs' : `${most} sessions run`} at a time; the others wait and use nothing.`
    : [`${n('run') + n('stop')} running`, `${n('wait')} waiting`, n('away') ? `${n('away')} set aside` : '', l.isTrial ? 'test sessions only' : ''].filter(Boolean).join(', ')
  const waits = list.filter(p => p.state === 'wait')
  const says = (p: Place) => (p.state === 'run' ? 'running' : p.state === 'stop' ? 'stopping' : p.state === 'away' ? (p.no ?? 'paused') : nth(waits.indexOf(p) + 1))
  return col([
    row([
      grow(col([T(`Queue: ${most} at a time`, { color: c.text, size: 'footnote', weight: 'semibold', tabular: true }), T(words, { size: 'caption', color: c.faint, tabular: true })], { rowGap: 'xs' })),
      fixed([
        pill('line-less', '−', () => press({ do: 'less' })), pill('line-more', '+', () => press({ do: 'more' })),
        pill('line', l?.isOn ? 'Turn off' : 'Turn on', () => press({ do: l?.isOn ? 'off' : 'on' })),
      ]),
    ]),
    ...list.slice(0, MOST).map((p, i) => row([
      grow(T(`${i + 1}. ${p.title}: ${says(p)}`, { size: 'footnote', color: p.state === 'run' ? c.text : c.soft, wrap: 'truncate' })),
      p.state === 'wait' && waits.length > 1 && fixed([
        waits[0] !== p && !isNarrow && pill(`line-first-${p.id}`, 'First', () => press({ do: 'first', id: p.id })),
        waits[0] !== p && pill(`line-up-${p.id}`, '↑', () => press({ do: 'up', id: p.id })),
        waits.at(-1) !== p && pill(`line-down-${p.id}`, '↓', () => press({ do: 'down', id: p.id })),
      ].filter(Boolean)),
    ].filter(Boolean))),
    list.length > MOST && T(`and ${list.length - MOST} more`, { size: 'caption', color: c.faint }),
  ].filter(Boolean), { rowGap: 'xs', backgroundColor: c.card, borderStyle: 'round', borderColor: c.line, paddingX: 'md', paddingY: 'sm' })
}
