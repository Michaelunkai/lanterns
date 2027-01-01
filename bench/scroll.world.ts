// Ten minutes of six busy sessions, drawn as the app draws them: one opened with 150 steps, words that stream in,
// sub-agents and jobs that come and go. Nobody presses anything after the first moment.
import { World } from './world'

const WORDS = 'I read the log of the app first and then the part that draws the list, because the fault shows only there and nowhere else. The next thing is a test that holds the height, and after it the change itself. '.repeat(4)
const todos = (n: number, done: number) => Array.from({ length: n }, (_, i) => ({ content: `Step number ${i + 1} of the plan${i % 3 ? '' : ', with some more words that say what it is about'}`, status: i < done ? 'completed' : i === done ? 'in_progress' : 'pending' }))
const IDS = ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, Number(process.env.N ?? 6))

/** Calls `seen` with every drawing, `minutes` long, one about every two seconds. `opens` are pressed open at the start. */
export async function busy(cols: number, minutes: number, seen: (tree: any, at: number) => void, opens = ['a'], view: string[] = []) {
  const w = new World() as any; w.stepMs = 7000
  const panel = await w.boot('panel'); const p: Record<string, any> = {}
  for (const id of IDS) { p[id] = await w.boot(id); void p[id].say('Do the work'); await w.advance(400) }
  const done: Record<string, number> = { a: 40, b: 2, c: 0, d: 5, e: 1, f: 3 }, of: Record<string, number> = { a: 150, b: 8, c: 5, d: 30, e: 12, f: 9 }
  for (const id of IDS) await p[id].tool('TodoWrite', { todos: todos(of[id]!, done[id]!) })
  await w.advance(30_000)
  for (const id of opens) await panel.press('card-' + id)
  for (const k of view) await panel.press(k)
  await w.advance(3000)
  const start = w.now; panel.offset = process.env.DOWN ? 60 : 0
  for (let i = 0; w.now - start < minutes * 60_000; i++) {
    const id = IDS[i % IDS.length]!, s = p[id]
    s.stream = i % 4 === 3 ? '' : WORDS.slice(0, 20 + (i * 97) % 700)
    if (i % 5 === 0) s.saying = WORDS.slice((i * 13) % 100, 130 + (i * 31) % 500)
    if (i % 3 === 0) void s.tool('Bash', { command: 'bun test ./bench/' + 'x'.repeat(i % 60) + i }).catch(() => 0)
    if (i % 11 === 4) s.helper('k' + i)
    if (i % 11 === 9) for (const g of [...s.agents.values()]) { g.kill(); s.agents.delete(g.id) }
    if (i % 17 === 6) await s.shell('j' + i, 'cargo run --bin full' + i)
    if (i % 17 === 15) for (const x of IDS) p[x].bg.clear()
    if (i % 7 === 2 && done[id]! < of[id]! - 2) { done[id]!++; void s.tool('TodoWrite', { todos: todos(of[id]!, done[id]!) }) }
    await w.advance(2000)
    seen(await panel.tree(cols), w.now - start)
  }
}
