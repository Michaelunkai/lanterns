// The panel as plain data, at a fixed time, for comparing two versions of the source: bun bench/drawn.ts > before.txt
import { createHash } from 'node:crypto'
import { demoBeats, demoLearned } from '../hooks/demo'
import { newNav } from '../hooks/nav'
import { emptyLearned } from '../hooks/estimate'
import { easel } from '../hooks/relay'
import { draw } from '../hooks/view'
import { newMoves, movesNow } from '../hooks/moverun'

export const NOW = 1_798_770_000_000
export function model(n: number, over: Record<string, unknown> = {}): any {
  const beats = demoBeats(NOW, NOW - 60_000, new Set(['demo-3'])).slice(0, n)
  return {
    now: NOW, beats, orders: new Map(), asks: new Map(), armed: '', learned: demoLearned?.() ?? emptyLearned(), limits: [{ kind: 'five_hour', pct: 38, resets: NOW + 7_500_000, at: NOW - 4000 }, { kind: 'seven_day', pct: 26, resets: NOW + 260_000_000, at: NOW - 4000 }],
    needs: new Map(), sent: new Set(), picks: new Map(), archiving: new Set(), idle: 3, demands: new Map(), unsaved: [], version: '1.0.0', newer: '', isUpdating: true, news: '', broken: [], lost: [], choices: () => [], levels: () => [], isFine: true, look: 'dark', open: '', self: 'demo-1', isDemo: false, canOpen: true,
    keeping: { isOn: true }, revivals: new Map(), nav: newNav(), runs: [], crew: { own: new Map() }, moves: movesNow(newMoves(), beats, NOW), ...over,
  }
}
const acts = new Proxy({}, { get: () => () => undefined }) as any
if (import.meta.main) for (const look of ['dark', 'light']) for (const n of [0, 1, 3, 5]) for (const place of ['dock', 'widget']) for (const cols of [40, 60, 92, 160, 200]) {
  const nav = newNav()
  if (n === 3) nav.cards.add('demo-1')
  const json = JSON.stringify(draw(easel().ui, model(n, { look, nav }), cols, place, acts))
  console.log(look, n, place, cols, json.length, createHash('sha1').update(json).digest('hex'))
}
