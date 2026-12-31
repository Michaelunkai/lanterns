// bun bench/locked.ts row|crash <ms per store call> [share of writes refused]
import { line, start, until, watched, works } from './row'
const [what, lag = '0', share = '0.97'] = process.argv.slice(2)
process.on('unhandledRejection', err => { if (!/Lock file/.test(String(err))) { console.log('unhandled', err); process.exit(1) } })
const same = (name: string, a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) { console.log(name, JSON.stringify(a), 'instead of', JSON.stringify(b), JSON.stringify(line(w))); process.exit(1) } }
const { w, log, over } = watched(() => 1)
const lock = () => { w.isHard = true; w.isLocked = () => Math.random() < Number(share); w.lag = Number(lag) }
/** Opening a session waits for the store as well, so the clock runs on meanwhile. */
const open = async <T>(p: Promise<T>): Promise<T> => { let is = false; void p.then(() => (is = true)); while (!is) await w.advance(100); return p }
const panel = await w.boot('panel'); await panel.press('line'); await w.advance(200)
const all = (ids: string[]) => () => ids.every(id => { const p = w.procs.get(id); return p.plan !== undefined && p.done === p.plan[0] && !p.turn })
if (what === 'row') {
  const ids = ['a', 'b', 'c', 'd'], s: any[] = []
  for (const id of ids) { const p = await w.boot(id); p.plan = [4, 1000]; works(p, 4); s.push(p) }
  await w.advance(3000); lock()
  for (const p of s) { void p.say('Do ' + p.id, 1e9, undefined, true); await w.advance(4000 + w.lag * 3) }
  same('all finished', await until(w, all(ids), 1_800_000), true)
  same('order', [...new Set(log.map(x => x.id))], ids)
  same('messages', s.map(p => p.prompts.length), [1, 2, 2, 2])
  const gaps = ids.slice(1).map((id, i) => log.find(x => x.id === id)!.at - log.filter(x => x.id === ids[i]).at(-1)!.at - w.stepMs)
  if (process.env.SHOW) console.log(gaps, w.timers.length)
  same('started soon ' + gaps, gaps.every(g => g < 6000 + w.lag * 10), true)
} else {
  await start(w, 'a', 8); await start(w, 'b', 4); await w.advance(9000); lock()
  w.procs.get('a').kill()
  const c: any = await open(w.boot('c')); c.plan = [3, 1000]; works(c, 3); void c.say('Do c', 1e9, undefined, true)
  same('all finished', await until(w, all(['a', 'b', 'c']), 1_800_000), true)
  same('opened again', w.revived, ['a'])
}
same('never more than one', over, [])
console.log('fine')
process.exit(0)
