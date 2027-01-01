// A living session's card never leaves the panel: twelve at work for half an hour, while records get lost, the app's
// list comes short, the store refuses or is slow, the folder gives no list, files are read half written and the mod
// reloads. No card may be missing from two drawings in a row. One that is archived still leaves within seconds.
import { expect, test } from 'bun:test'
import { World } from './world'

const IDS = Array.from({ length: 12 }, (_, i) => 's' + i)
const file = (id: string) => `/c/lanterns/beats/s-${id}.json`

test('twelve busy sessions, thirty minutes of trouble: no card is ever gone for longer than one drawing', async () => {
  const w = new World() as any; w.stepMs = 4000; w.toolMs = 50_000; w.isHard = true
  const meet = w.meet.bind(w)
  let seed = 7; const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  const panel = await w.boot('panel')
  for (const id of IDS) { const p = await w.boot(id); void p.say('Do ' + id, 1e9) }
  await w.advance(2000)
  for (const id of IDS) await w.procs.get(id).tool('TodoWrite', { todos: [{ content: 'Build it', status: 'in_progress' }, { content: 'Test it', status: 'pending' }] })
  await w.advance(20_000)
  // The folder that gives no list this once.
  let isNoList = false
  w.beats[Symbol.iterator] = function* () { if (isNoList) throw new Error('fs.list failed: EBUSY'); yield* Map.prototype.entries.call(this) }
  const calm = () => { w.page = 500; w.lag = 0; w.fsLag = 0; w.isMute = false; w.listMs = 0; w.askMs = 0; w.meet = meet; isNoList = false }
  const trouble: [string, () => unknown][] = [
    ['lost files', () => { for (let i = 0; i < 4; i++) w.beats.delete(file(IDS[pick(12)]!)) }],
    ['lost records', () => { for (let i = 0; i < 3; i++) { const id = IDS[pick(12)]!; w.beats.delete(file(id)); w.store.delete('s:' + id) } }],
    ['short list', () => { w.page = 3 }],
    ['short list, slow answers', () => { w.page = 2; w.askMs = 3000 }],
    ['no list from the app', () => { w.isMute = true }],
    ['refused store', () => { w.meet = async () => { throw new Error('Lock file is already being held') } }],
    ['slow store', () => { w.lag = 2500 }],
    ['no list from the folder', () => { isNoList = true }],
    ['half written files', () => { for (const id of IDS) w.beats.set(file(id), { v: '{"at":1,"va', m: w.now + 0.5 }) }],
    ['old copies only', () => { isNoList = true; for (const id of IDS) w.beats.delete(file(id)) }],
    ['reloads', () => Promise.all([panel, ...IDS.slice(0, 3).map(id => w.procs.get(id))].map(p => void p.update(w.dirOf(p.id))))],
    ['slow disk', () => { w.fsLag = 700 }],
  ]
  const gone = new Map<string, number>(), worst: string[] = []
  const end = w.now + 30 * 60_000
  let n = 0, what = 'calm'
  while (w.now < end) {
    if (n % 60 === 0) { calm(); what = 'calm' }
    if (n % 60 === 5) { const t = trouble[(n / 60 | 0) % trouble.length]!; what = t[0]; void t[1]() }
    await w.advance(2000); n++
    const text = async (p: any) => { const seen = new Set<string>(); const walk = (x: any) => { const k = String(x?.props?.key ?? ''); if (k.startsWith('card-')) seen.add(k.slice(5)); for (const c of x?.children ?? []) walk(c) }; walk(await p.tree()); return seen }
    const seen = await text(panel)
    for (const id of IDS) {
      const miss = seen.has(id) ? 0 : (gone.get(id) ?? 0) + 1
      gone.set(id, miss)
      if (miss === 2) worst.push(`${id} at drawing ${n}: ${what}`)
    }
  }
  expect(worst).toEqual([])
  calm(); await w.advance(60_000)
  // Archived in the app, with its process closed or still there for a moment: gone within seconds, the rest stay.
  void w.archive('s1'); w.procs.get('s2').isArchived = true
  await w.advance(12_000)
  expect(await panel.has('card-s1')).toBe(false)
  expect(await panel.has('card-s2')).toBe(false)
  expect(await panel.has('card-s3')).toBe(true)
  await w.advance(120_000)
  expect(await panel.has('card-s1')).toBe(false)
  expect(await panel.has('card-s2')).toBe(false)
}, 180_000)
