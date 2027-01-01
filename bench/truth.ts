// The figure on a card against the truth, on the step lists in real session files. Each list is shown
// through the same calls the panel makes, with only what was known before it began, and read at its
// start and at a quarter, half and three quarters. Prints numbers alone, no names and no text.
// bun bench/truth.ts ~/.claude/projects
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { emptyLearned, estimate, learnPlan, learnSteps, type Guess, type Learned, type Step } from '../hooks/estimate'
import { floored, leftOf, nextList, type Due } from '../hooks/due'
import { even, forgetShown, truthOf } from '../hooks/even'
import { pastReader } from '../hooks/past'
import { fileItems, isPlanTool } from '../hooks/plan'

/** One step list as it went: every change, on the working clock, and when on the wall it began and ended. */
export type List = { from: number; to: number; shots: { ms: number; steps: Step[] }[] }
const open = (s: Step) => s.status === 'now' || s.status === 'todo'

export function listsOf(lines: string[], id: string): List[] {
  const out: List[] = []
  let cur: List | undefined
  let wall = 0
  const end = () => {
    const last = cur?.shots.at(-1)
    if (cur && last && !last.steps.some(open) && last.steps.length >= 3 && last.ms - cur.shots[0]!.ms >= 60_000) out.push(cur)
    cur = undefined
  }
  const r = pastReader(emptyLearned(), id, (steps, ms) => {
    const old = cur?.shots.at(-1)?.steps
    if (old && (!old.some(open) || !steps.some(s => old.some(x => x.id === s.id)))) end()
    if (!cur) { if (!steps.some(open)) return; cur = { from: wall, to: wall, shots: [] } }
    cur.shots.push({ ms, steps: steps.map(s => ({ ...s })) })
    cur.to = wall
  })
  // A list kept as a file is the session's list, as the panel takes it: each writing of it is fed in as a list call.
  const files = new Map<string, string>()
  let n = 0
  for (let x of lines) {
    const m = /"timestamp":"([^"]+)"/.exec(x)
    if (m) wall = Date.parse(m[1]!) || wall
    let items: ReturnType<typeof fileItems>
    let stamp = ''
    if (x.includes('"tool_use"') && (files.size > 0 || /lanterns(\\\\|\/)+steps/.test(x))) {
      try {
        const e = JSON.parse(x)
        for (const b of e.type === 'assistant' && !e.isSidechain ? e.message.content : []) {
          if (b.type !== 'tool_use') continue
          const path = String(b.input?.file_path ?? '').replace(/\\/g, '/')
          if (/lanterns\/steps\/[^/]+\.md$/.test(path) && (b.name === 'Write' || b.name === 'Edit')) {
            const had = files.get(path) ?? ''
            const now = b.name === 'Write' ? String(b.input.content) : b.input.replace_all ? had.split(b.input.old_string).join(b.input.new_string) : had.replace(b.input.old_string, () => b.input.new_string)
            files.set(path, now)
            items = fileItems(now) ?? items
            stamp = e.timestamp
          } else if (files.size > 0 && isPlanTool(b.name)) { b.name = 'Summary'; x = JSON.stringify(e) }
        }
      } catch {}
    }
    r.feed(x)
    if (items) {
      const id_ = 'file' + ++n
      r.feed(JSON.stringify({ type: 'assistant', timestamp: stamp, message: { content: [{ type: 'tool_use', id: id_, name: 'TodoWrite', input: { todos: items } }] } }))
      r.feed(JSON.stringify({ type: 'user', timestamp: stamp, message: { content: [{ type: 'tool_result', tool_use_id: id_, content: '' }] } }))
    }
  }
  r.learned()
  end()
  return out
}

export function read(root: string): List[] {
  const out: List[] = []
  const seen = new Set<string>()
  for (const f of readdirSync(root, { recursive: true }).map(String)) {
    if (!f.endsWith('.jsonl') || f.includes('subagents') || statSync(`${root}/${f}`).size >= 40_000_000) continue
    for (const l of listsOf(readFileSync(`${root}/${f}`, 'utf8').split('\n'), f)) {
      // A copy of a session carries the same lists again: they count once.
      const k = l.from + ':' + l.to
      if (!seen.has(k)) { seen.add(k); out.push(l) }
    }
  }
  return out.sort((a, b) => a.from - b.from)
}

export const AT = [0, 0.25, 0.5, 0.75]
export type Row = { nth: number; at: number; shown: number; real: number }
/** What the panel would have shown of one list, drawn every `step` ms. */
export function drawn(list: List, l: Learned, step = 5000): { t: number; total: number; due: Due; steps: Step[] }[] {
  forgetShown()
  const truth = truthOf(l.steps.slice(-120))
  const out: ReturnType<typeof drawn> = []
  let due: Due | undefined
  let old: Step[] = []
  const end = list.shots.at(-1)!.ms
  let i = 0
  const marks = AT.map(f => list.shots[0]!.ms + f * (end - list.shots[0]!.ms))
  for (let t = list.shots[0]!.ms; t < end;) {
    for (; i < list.shots.length && list.shots[i]!.ms <= t; i++) {
      due = nextList(due, old, list.shots[i]!.steps, estimate(list.shots[i]!.steps, list.shots[i]!.ms, l), list.shots[i]!.ms)
      old = list.shots[i]!.steps
    }
    const d = even('x', floored(due!, old, t, truth), t, old.filter(open).length)
    out.push({ t, total: leftOf(d, t).total, due: d, steps: old })
    t = Math.min(t + step, list.shots[i]?.ms ?? end, marks.find(m => m > t) ?? end)
  }
  return out
}

/** Every list in turn, learning from those that were over before it began. */
export function walk(lists: List[]): Row[] {
  const rows: Row[] = []
  let l: Learned = emptyLearned()
  const waiting: { list: List; nth: number; guesses: Guess[] }[] = []
  lists.forEach((list, nth) => {
    for (const w of [...waiting].filter(w => w.list.to <= list.from).sort((a, b) => a.list.to - b.list.to)) {
      const last = w.list.shots.at(-1)!
      l = learnPlan(learnSteps(l, last.steps.filter(s => s.status === 'done'), w.nth + 1, last.steps), w.guesses, last.ms, w.list.shots[0]!.steps.length, last.steps.length)
      waiting.splice(waiting.indexOf(w), 1)
    }
    const a = list.shots[0]!.ms
    const end = list.shots.at(-1)!.ms
    const seen = drawn(list, l)
    for (const at of AT) {
      const t = a + at * (end - a)
      const s = seen.findLast(x => x.t <= t + 1)!
      rows.push({ nth, at, shown: Math.max(1000, s.total), real: end - t })
    }
    const guesses = list.shots.filter(s => s.ms < end).flatMap(s => {
      const g = estimate(s.steps, s.ms, l)
      return g.total && g.raw ? [{ at: s.ms, raw: g.raw, shown: g.total }] : []
    })
    waiting.push({ list, nth, guesses })
  })
  return rows
}

const mid = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1]!
export function figures(rows: Row[]) {
  return AT.map(at => {
    const r = rows.filter(x => x.at === at)
    const off = r.map(x => Math.abs(Math.log(x.shown / x.real))).sort((a, b) => a - b)
    return { at, n: r.length, middle: mid(r.map(x => x.shown / x.real)), miss: Math.exp(mid(off)), worst: Math.exp(off[Math.floor(off.length * 0.9)]!), sum: r.reduce((s, x) => s + x.shown, 0) / r.reduce((s, x) => s + x.real, 0) }
  })
}
export const table = (name: string, rows: Row[]) => {
  console.log(name)
  for (const f of figures(rows)) console.log(`  at ${f.at.toFixed(2)}  lists ${f.n}  shown/real ${f.middle.toFixed(2)}  miss x${f.miss.toFixed(2)}  9 in 10 within x${f.worst.toFixed(1)}  sum ${f.sum.toFixed(2)}`)
}

if (import.meta.main) {
  const lists = read(process.argv[2]!.replace(/\\/g, '/'))
  const rows = walk(lists)
  const cut = Math.floor(lists.length * 0.6)
  const steps = lists.flatMap(l => l.shots.at(-1)!.steps)
  console.log(`${lists.length} lists, ${steps.length} steps, ${steps.filter(s => s.h).length} with a guess of their own`)
  table('all lists', rows)
  table('lists 40% to 60%', rows.filter(r => r.nth >= lists.length * 0.4 && r.nth < cut))
  table('last 40% (not used to tune)', rows.filter(r => r.nth >= cut))
  table('last 40%, lists of 8 steps or more', rows.filter(r => r.nth >= cut && lists[r.nth]!.shots.at(-1)!.steps.length >= 8))
}
