// Turns task-list tool calls into one list of steps, timed in *active* milliseconds
// (the session's own working clock, which stops while it waits for you).
import type { Step } from './estimate'

const S: Record<string, Step['status']> = {
  pending: 'todo', in_progress: 'now', completed: 'done', cancelled: 'skip', deleted: 'skip',
}
const st = (v: unknown): Step['status'] => S[String(v)] ?? 'todo'
const clean = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 160)

const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Moves a step to a new status, stamping when it began and ended. */
function move(s: Step, to: Step['status'], at: number): Step {
  if (s.status === to) return s
  if (to === 'now') return { ...s, status: to, a: s.a ?? at, b: undefined }
  if (to === 'done') return { ...s, status: to, b: at }
  return { ...s, status: to }
}

/**
 * Steps ticked off together: one block of time covered them all, so it is shared
 * out evenly and none of them is used to learn from.
 */
function shareBatch(before: Step[], after: Step[], at: number): Step[] {
  const was = new Map(before.map(s => [s.id, s.status]))
  const fresh = after.filter(s => s.status === 'done' && was.get(s.id) !== 'done')
  if (fresh.length < 2) {
    // A step that went straight from "to do" to "done" has no start of its own.
    return after.map(s => (s.status === 'done' && s.a === undefined ? { ...s, a: s.b ?? at, isBatch: true } : s))
  }
  const from = Math.min(...fresh.map(s => s.a ?? at))
  const each = Math.max(0, at - from) / fresh.length
  let i = 0
  return after.map(s => (fresh.includes(s) ? { ...s, a: from + each * i, b: from + each * ++i, isBatch: true } : s))
}

function replaceAll(old: Step[], raw: unknown, at: number): Step[] {
  if (!Array.isArray(raw)) return old
  const pool = [...old]
  const items = raw.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
  let n = old.reduce((m, s) => Math.max(m, s.id), 0)
  const next = items.map((x): Step => {
    const text = clean(x.content ?? x.text ?? x.step ?? x.title)
    const i = pool.findIndex(s => norm(s.text) === norm(text))
    const kept = i >= 0 ? pool.splice(i, 1)[0]! : undefined
    const base: Step = kept ? { ...kept, text } : { id: ++n, text, status: 'todo' }
    return move(base, st(x.status), at)
  })
  return next.filter(s => s.text !== '')
}

/** Applies one tool call. Returns the same array when the call was not about the list. */
export function applyTool(steps: Step[], tool: string, args: Record<string, unknown>, result: unknown, at: number): Step[] {
  let next = steps
  if (tool.endsWith('__update_plan')) {
    if (Array.isArray(args.items)) next = replaceAll(steps, args.items, at)
    else {
      next = [...steps]
      if (args.advance === true) {
        const c = next.findIndex(s => s.status === 'now')
        if (c >= 0) next[c] = move(next[c]!, 'done', at)
        const t = next.findIndex((s, i) => i > c && s.status === 'todo')
        if (t >= 0) next[t] = move(next[t]!, 'now', at)
      }
      if (Array.isArray(args.done)) for (const k of args.done) if (typeof k === 'number' && next[k - 1]) next[k - 1] = move(next[k - 1]!, 'done', at)
      if (typeof args.start === 'number' && next[args.start - 1]) next[args.start - 1] = move(next[args.start - 1]!, 'now', at)
    }
  } else if (tool === 'TodoWrite') next = replaceAll(steps, args.todos, at)
  else if (tool.endsWith('__wrap_up')) next = steps.map(s => (s.status === 'now' ? move(s, 'done', at) : s))
  else if (tool === 'TaskCreate') {
    const text = clean(args.subject ?? args.description)
    if (text === '') return steps
    const given = Number((result as { task?: { id?: unknown } } | undefined)?.task?.id)
    const m = /#(\d+)/.exec(typeof result === 'string' ? result : JSON.stringify(result ?? ''))
    const id = Number.isFinite(given) ? given : m ? Number(m[1]) : steps.reduce((x, s) => Math.max(x, s.id), 0) + 1
    // A list whose every step is over is finished work: a new task starts a new list.
    const open = steps.some(s => s.status === 'todo' || s.status === 'now')
    next = [...(open ? steps.filter(s => s.id !== id) : []), { id, text, status: 'todo' }]
  } else if (tool === 'TaskUpdate') {
    const id = Number(args.taskId ?? args.id)
    next = steps.map(s =>
      s.id !== id ? s : move(typeof args.subject === 'string' ? { ...s, text: clean(args.subject) } : s, args.status === undefined ? s.status : st(args.status), at),
    )
  } else return steps
  return shareBatch(steps, next, at)
}

export const isPlanTool = (t: string) =>
  t === 'TodoWrite' || t === 'TaskCreate' || t === 'TaskUpdate' || t.endsWith('__update_plan') || t.endsWith('__wrap_up')
