// Who is on the panel. The owner's rule: a session that no longer runs is never shown, whatever its record says.
import { expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import type { Beat } from '../hooks/beat'
import { isDead, isUnder, roster, STALE, type Row, type World } from '../hooks/roster'
import { counted, decide, fresh, goText, waitsForYou, MOST } from '../hooks/going'

const now = 1_800_000_000_000
const beat = (id: string, over: Partial<Beat> = {}): Beat => ({ v: 1, ver: 3, id, title: id, folder: '', state: 'rest', at: now, moved: now, startedAt: now - 60_000, ms: 0, turn: 0, steps: [], first: 0, helpers: 0, ...over })
const hold = { at: now - 3_000_000, isStopped: true, isMidway: true, jobs: [], held: 0 } as NonNullable<Beat['hold']>
const row = (lid: string, over: Partial<Row> = {}): Row => ({ lid, title: lid, label: lid, cwd: '', state: 'idle', isRunning: false, at: now, ...over })
const world = (beats: Beat[], rows: Row[] | undefined, over: Partial<World> = {}): World => ({ now, self: 'me', beats, rows, idle: new Map(), busy: new Map(), verdicts: new Map(), orders: new Map(), holds: new Map(), ...over })
const shown = (w: World) => roster(w).show.map(b => b.id)
const old = now - 2_400_000

test('paused, process alive: it stays', () => {
  expect(shown(world([beat('a', { state: 'hold', hold })], []))).toEqual(['a'])
  expect(shown(world([beat('a', { state: 'hold', hold, lid: 'local_a' })], [row('local_a')]))).toEqual(['a'])
})
test('paused, process gone, the app still has the session: it stays, for Resume', () => {
  expect(shown(world([beat('a', { state: 'hold', hold, lid: 'local_a', at: old })], [row('local_a')]))).toEqual(['a'])
})
test('paused, process gone, no session in the app: gone, with or without an answer from the app', () => {
  const dead = beat('a', { state: 'hold', hold, at: old, isMid: true })
  expect(shown(world([dead], []))).toEqual([])
  expect(shown(world([dead], undefined))).toEqual([])
  expect(shown(world([dead], [row('local_other', { isRunning: true, state: 'working' })]))).toEqual(['app:local_other'])
  expect(isDead(dead, now, 'me')).toBe(true)
  expect(isDead({ ...dead, lid: 'local_a' }, now, 'me')).toBe(false)
  expect(isDead({ ...dead, at: now - STALE }, now, 'me')).toBe(false)
  expect(isDead(dead, now, 'a')).toBe(false)
})
test('paused, process gone, the app says archived or does not know it: gone', () => {
  const b = beat('a', { state: 'hold', hold, lid: 'local_a', at: old })
  expect(shown(world([b], [], { verdicts: new Map([['local_a', 'gone']]) }))).toEqual([])
  expect(shown(world([b], []))).toEqual([])
  expect(roster(world([b], [])).ask).toEqual(['local_a'])
})
test('finished, closed, cut long ago, at work long ago: none is shown', () => {
  const list = [
    beat('done', { state: 'done' }), beat('rest', { state: 'rest' }), beat('rest-old', { state: 'rest', at: old }),
    beat('work-old', { state: 'work', isMid: true, at: old }), beat('cut-old', { isCut: true, at: old, lid: 'local_c', steps: [{ id: 1, text: 'a', status: 'done' }] }), beat('cut-archived', { isCut: true, at: old, lid: 'local_gone' }),
    beat('ask-old', { state: 'ask', at: old }), beat('handed', { state: 'rest', handoff: { at: now, state: 'done' } }),
  ]
  expect(shown(world(list, [row('local_c')]))).toEqual([])
  expect(shown(world(list, undefined))).toEqual([])
})
test('cut in the middle of work with its session open: shown for its Resume; a day later, or with every step done, it is gone', () => {
  const b = beat('c', { isCut: true, lid: 'local_c', at: now - 120_000, moved: now - 120_000 })
  expect(shown(world([b], [row('local_c')]))).toEqual(['c'])
  expect(shown(world([{ ...b, at: now - 25 * 3_600_000 }], [row('local_c')]))).toEqual([])
  expect(shown(world([{ ...b, steps: [{ id: 1, text: 'a', status: 'done' }] }], [row('local_c')]))).toEqual([])
  expect(shown(world([{ ...b, steps: [{ id: 1, text: 'a', status: 'done' }, { id: 2, text: 'b', status: 'todo' }] }], [row('local_c')]))).toEqual(['c'])
})
test('at work and alive: shown; the app says a session without the mod works: shown once', () => {
  expect(shown(world([beat('w', { state: 'work', lid: 'local_w' })], [row('local_w', { isRunning: true, state: 'working' }), row('local_x', { isRunning: true, state: 'working' }), row('local_idle')]))).toEqual(['w', 'app:local_x'])
})
test('a run started inside a living session has no card; with that session gone it counts for itself', () => {
  const parent = beat('p', { state: 'work', lid: 'local_p' })
  const child = beat('c', { state: 'work', under: 'p' })
  expect(shown(world([parent, child], [row('local_p', { isRunning: true, state: 'working' })]))).toEqual(['p'])
  expect(isUnder(child, [parent, child], now)).toBe(true)
  expect(isUnder(child, [{ ...parent, at: old }, child], now)).toBe(false)
  expect(shown(world([{ ...parent, at: old, state: 'rest' }, child], []))).toEqual(['c'])
})
test("the owner's store of 2026-12-31: four dead paused records, and not one card for them", () => {
  const file = 'F:/study/lanterns-team/fixtures/store-dead-cards-2026-12-31.json'
  if (!existsSync(file)) return
  const o = JSON.parse(readFileSync(file, 'utf8')) as Record<string, any>
  const beats = Object.keys(o).filter(k => k.startsWith('s:')).map(k => o[k] as Beat).filter(b => b.v === 1)
  const at = Math.max(...beats.map(b => b.at)) + 1000
  const held = beats.filter(b => b.hold)
  expect(held.length).toBe(4)
  const orders = new Map(Object.keys(o).filter(k => k.startsWith('p:')).map(k => [k.slice(2), o[k]]))
  const self = beats.find(b => at - b.at < 5000)!.id
  for (const rows of [undefined, [] as Row[]]) {
    const out = roster({ now: at, self, beats, rows, idle: new Map(), busy: new Map(), verdicts: new Map(), orders, holds: new Map() }).show
    expect(out.filter(b => b.hold).map(b => b.title)).toEqual([])
    expect(out.map(b => b.id)).toEqual([self])
  }
  expect(held.every(b => isDead(b, at, self))).toBe(true)
})

// ---- going on ----

test('words that leave it to you are heard, also the ones of the blocked session of 2026-12-31', () => {
  for (const t of [
    'Start format, glib and Lanterns now? Send `/handall` yourself, or run it in the desktop app if Remote Control is refused again.',
    'Same block: plugin-opened turn, 0 of 3 sessions started, steps 4 to 8 open.\n\nWaiting on Michael: start format, glib and Lanterns now? Reply "yes".',
    'No change: steps 4 to 8 blocked until Michael sends a message.\n\nMichael, start format, glib and Lanterns now? Reply "yes".',
    'Still blocked, nothing changed: 0 of 3 sessions started.',
    'Blocked: this needs a new message from you.',
  ]) expect([t, waitsForYou(t) !== undefined]).toEqual([t, true])
  for (const t of ['The build is no longer blocked. Next comes the scanner.', 'I unblocked the port and go on.', 'Three of nine parts are done.']) expect([t, waitsForYou(t)]).toEqual([t, undefined])
})
test('a go that does nothing is sent twice at most; one that works on a long step gets six', () => {
  const steps = [{ id: 1, text: 'a', status: 'now' as const }, { id: 2, text: 'b', status: 'todo' as const }]
  const b = { id: 's', steps, state: 'rest' as const }
  const run = (acts: number) => {
    let g = { ...fresh(), done: 0, open: 2 }
    let n = 0
    for (; n < 20; n++) {
      g = { ...counted({ ...g, isOn: n > 0 }, steps, acts), end: { at: 0, why: 'answer' as const } }
      if (decide(b, g, { isOn: true, isAwaited: false, limits: [] }, 10_000).do !== 'go') break
    }
    return n
  }
  expect(MOST).toBe(2)
  expect(run(0)).toBe(2)
  expect(run(3)).toBe(6)
})

test('a job runs in the background and other steps are open: sent on once to work on them, never in circles', () => {
  const steps = [{ id: 1, text: 'run the long test', status: 'now' as const }, { id: 2, text: 'write the docs', status: 'todo' as const }]
  const b = { id: 's', steps, state: 'rest' as const }
  const facts = { isOn: true, isAwaited: true, limits: [] }
  const g = { ...fresh(), done: 0, open: 2, end: { at: 0, why: 'answer' as const } }
  const first = decide(b, g, facts, 10_000)
  expect(first.do === 'go' && first.isAside).toBe(true)
  expect(goText(b, g, true)).toContain('do not wait')
  // It was sent on and answered that everything needs the job: it waits, and is left alone.
  expect(decide(b, { ...g, aside: 1 }, facts, 10_000).do).toBe('none')
  // A finished step, and the next wait is new.
  expect(counted({ ...g, aside: 1, isOn: true }, [{ ...steps[0]!, status: 'done' as const }, { ...steps[1]!, status: 'now' as const }, { id: 3, text: 'c', status: 'todo' as const }], 2).aside).toBeUndefined()
  // Only the step that waits is open: nothing to do meanwhile.
  expect(decide({ ...b, steps: [steps[0]!] }, { ...g, open: 1 }, facts, 10_000).do).toBe('none')
  // A question is the user's, job or not. Going on switched off: nothing.
  expect(decide({ ...b, state: 'ask' as const }, g, facts, 10_000).do).toBe('none')
  expect(decide(b, g, { ...facts, isOn: false }, 10_000).do).toBe('none')
  // The job ended and nobody told it: it goes on.
  expect(decide(b, { ...g, aside: 1, end: { at: 0, why: 'answer' as const, lost: ['bun test'] } }, facts, 10_000).do).toBe('go')
})

// The release check (release/check-live.sh runs this file): whatever a record says of itself, one with no sign of
// life and no session in the app is never drawn.
test('release check: no record without a sign of life and without an app session is ever drawn', () => {
  const step = [{ id: 1, text: 'a', status: 'todo' as const }]
  const says: Partial<Beat>[] = [{}, { state: 'work', isMid: true }, { state: 'ask' }, { state: 'done' }, { state: 'hold', hold }, { state: 'hold', hold: { ...hold, by: 'line' } }, { isCut: true, steps: step }, { jobs: ['npm run dev'], helpers: 2 }, { handoff: { at: old, state: 'waiting' } }, { handoff: { at: old, state: 'failed' }, moved: now }, { wakes: 1, next: { at: now, why: 'x' } }]
  const drawn: string[] = []
  says.forEach((over, i) => {
    // No id in the app at all, or one that the app's own list does not have.
    for (const lid of [undefined, 'local_gone']) for (const rows of [[], ...(lid ? [] : [undefined])]) {
      const b = beat('x', { ...over, at: old, ...(lid ? { lid } : {}) })
      const w = world([b], rows, { wants: new Set(['x']), stuck: new Set(['x']), orders: new Map([['x', { want: 'pause', at: old } as any]]) })
      if (shown(w).length > 0) drawn.push(`${i} ${lid} ${rows ? 'list' : 'no list'}: ${shown(w)}`)
    }
  })
  expect(drawn).toEqual([])
})
