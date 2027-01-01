// How often the shared store is written, and how large it is: many sessions at work side by side, one panel open.
//   bun bench/writes.ts [sessions] [minutes]          HOOKS=<folder of another version's hooks> to compare
// Of the first two minutes nothing is counted: until then a session cannot know that no older version is about.
import { World } from './world'
const n = Number(process.argv[2] ?? 15), minutes = Number(process.argv[3] ?? 10)
process.on('unhandledRejection', () => 0)
const w = new World(), by: Record<string, { n: number; bytes: number }> = {}
let is = false, count = 0, bytes = 0
const kind = (k: string) => /^[a-z]+:/.exec(k)?.[0] ?? k
const set = w.store.set.bind(w.store), del = w.store.delete.bind(w.store)
const size = () => [...w.store].reduce((s, [k, x]) => s + k.length + JSON.stringify(x.v ?? null).length, 0)
const note = (k: string) => { if (!is) return; const x = (by[kind(k)] ??= { n: 0, bytes: 0 }), b = size(); x.n++; x.bytes += b; count++; bytes += b }
w.store.set = (k, v) => { set(k, v); note(k); return w.store }
w.store.delete = k => { note(k); return del(k) }
const names = Array.from({ length: 12 }, (_, i) => `Part ${i + 1} of the work, in a sentence of its own that says what it is for`)
const panel = await w.boot('panel')
const r = new Date(w.now + 4e8).toISOString(); let pct = 20
for (let i = 0; i < n; i++) {
  const p = await w.boot('s' + i); let k = 0
  p.limits = [{ kind: 'seven_day', percentUsed: pct, resetsAt: r }]
  p.brain = async () => { if (k++ % 6 === 0) await p.tool('TodoWrite', { todos: names.map((content, j) => ({ content, status: j < k / 6 ? 'completed' : j < k / 6 + 1 ? 'in_progress' : 'pending' })) }); if (k % 200 === 0) pct++; p.limits = [{ kind: 'seven_day', percentUsed: pct, resetsAt: r }]; p.saying = 'I am at it. ' + 'word '.repeat(60) }
  void p.say('Do it', 1e9); await w.advance(700)
}
const draw = async (ms: number) => { for (let t = 0; t < ms; t += 1000) { await w.advance(1000); await panel.tree() } }
await draw(150_000); is = true
const f0 = (w as any).beatWrites ?? 0
await draw(minutes * 60_000); is = false
console.log(`${n} sessions, ${minutes} min: ${(count / minutes).toFixed(1)} writes of the store a minute, ${(bytes / minutes / 1e6).toFixed(2)} MB a minute, store ${(size() / 1000).toFixed(0)} kB; own files: ${(((w as any).beatWrites ?? 0) - f0) / minutes} a minute`)
console.log(Object.entries(by).sort((a, b) => b[1].n - a[1].n).map(([k, x]) => `${k} ${(x.n / minutes).toFixed(1)}`).join(', '))
process.exit(0)
