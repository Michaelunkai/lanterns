// Turns task-list tool calls into one list of steps, timed in *active* milliseconds
// (the session's own working clock, which stops while it waits for you).
import type { Step } from './estimate'

const S: Record<string, Step['status']> = {
  pending: 'todo', in_progress: 'now', completed: 'done', cancelled: 'skip', deleted: 'skip',
}
const st = (v: unknown): Step['status'] => S[String(v)] ?? 'todo'
const TIME = /\s*[([]\s*(?:~|about |ca\.? )?\s*(\d+(?:\.\d+)?)\s*(s|sec|m|min|mins|minutes?|h|hours?)\s*[)\]]\s*$/i
const clean = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim().replace(TIME, '').slice(0, 220)
/** The session's own guess at a step, written at its end like (~3 min). It is read here and left out of the text. */
const guessIn = (v: unknown): { h?: number } => {
  const m = TIME.exec(String(v ?? '').replace(/\s+/g, ' ').trim())
  const ms = m ? Number(m[1]) * ({ s: 1000, m: 60_000, h: 3_600_000 } as Record<string, number>)[m[2]![0]!.toLowerCase()]! : 0
  return ms >= 1000 && ms <= 86_400_000 ? { h: ms } : {}
}

const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Moves a step to a new status, stamping when it began and ended. */
function move(s: Step, to: Step['status'], at: number): Step {
  if (s.status === to) return s
  if (to === 'now') return { ...s, status: to, a: s.a ?? at, b: undefined }
  if (to === 'done') return { ...s, status: to, b: at }
  // Put back among the open ones: it begins anew when it is next taken up, or the hours in between would count as its own.
  if (to === 'todo') return { ...s, status: to, a: undefined, b: undefined }
  return { ...s, status: to }
}

/**
 * Times for steps that have just been ticked. Together, or one right after another with nothing done
 * in between, means the work was over before: one stretch of time covered them all, and they share it.
 * Taken as measured, such ticks would say that steps take seconds. `acts`: what was done since the last tick.
 */
export function ticked(before: Step[], after: Step[], at: number, acts?: number): Step[] {
  const was = new Map(before.map(s => [s.id, s.status]))
  const fresh = after.filter(s => s.status === 'done' && was.get(s.id) !== 'done')
  if (fresh.length === 0) return after
  const past = after.filter(s => s.status === 'done' && !fresh.includes(s) && s.b !== undefined)
  const last = past.reduce<Step | undefined>((m, s) => (!m || s.b! > m.b! ? s : m), undefined)
  const mates = acts === 0 && last && at - last.b! < 60_000 ? past.filter(s => s === last || (s.g !== undefined && s.g === last.g)) : []
  const all = [...mates, ...fresh]
  // One that went straight from "to do" to "done" began where the last one ended.
  const start = (s: Step) => s.a ?? last?.b ?? at
  if (all.length === 1) return after.map(s => (s === fresh[0] ? { ...s, a: start(s), b: at, ...(s.a === undefined ? { isBatch: true } : {}) } : s))
  const from = Math.min(...all.map(start))
  const each = Math.max(0, at - from) / all.length
  const g = mates.length > 0 ? last!.g ?? last!.id : fresh[0]!.id
  const order = after.filter(s => all.includes(s))
  return after.map(s => { const i = order.indexOf(s); return i < 0 ? s : { ...s, a: from + each * i, b: from + each * (i + 1), isBatch: true, g } })
}

function replaceAll(old: Step[], raw: unknown, at: number): Step[] {
  if (!Array.isArray(raw)) return old
  const pool = [...old]
  const items = raw.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
  let n = old.reduce((m, s) => Math.max(m, s.id), 0)
  const next = items.map((x): Step => {
    const raw_ = x.content ?? x.text ?? x.step ?? x.title
    const text = clean(raw_)
    const i = pool.findIndex(s => norm(s.text) === norm(text))
    const kept = i >= 0 ? pool.splice(i, 1)[0]! : undefined
    const base: Step = { ...(kept ? { ...kept, text } : { id: ++n, text, status: 'todo' as const }), ...guessIn(raw_) }
    return move(base, st(x.status), at)
  })
  return next.filter(s => s.text !== '')
}

/** Applies one tool call. Returns the same array when the call was not about the list. */
export function applyTool(steps: Step[], tool: string, args: Record<string, unknown>, result: unknown, at: number, acts?: number): Step[] {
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
    next = [...(open ? steps.filter(s => s.id !== id) : []), { id, text, status: 'todo', ...guessIn(args.subject ?? args.description) }]
  } else if (tool === 'TaskUpdate') {
    const id = Number(args.taskId ?? args.id)
    next = steps.map(s =>
      s.id !== id ? s : move(typeof args.subject === 'string' ? { ...s, text: clean(args.subject), ...guessIn(args.subject) } : s, args.status === undefined ? s.status : st(args.status), at),
    )
  } else return steps
  return ticked(steps, next, at, acts)
}

export const isPlanTool = (t: string) =>
  t === 'TodoWrite' || t === 'TaskCreate' || t === 'TaskUpdate' || t.endsWith('__update_plan') || t.endsWith('__wrap_up')

/**
 * A step list kept as a file, for a session without a task-list tool: one line per step,
 * `- [ ]` to do, `- [~]` under way, `- [x]` done, `- [-]` dropped. Other lines are left out.
 */
export function fileItems(text: string): { content: string; status: string }[] | undefined {
  const out: { content: string; status: string }[] = []
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(?:[-*+]|\d+[.)])\s*\[([ xX~>\/-])\]\s+(\S.*)$/.exec(line)
    if (!m) continue
    const c = m[1]!
    out.push({ content: m[2]!.trim(), status: c === ' ' ? 'pending' : c === 'x' || c === 'X' ? 'completed' : c === '-' ? 'cancelled' : 'in_progress' })
  }
  if (out.length === 0) return undefined
  // One step is under way while any is left, as in every list.
  if (!out.some(x => x.status === 'in_progress')) { const first = out.find(x => x.status === 'pending'); if (first) first.status = 'in_progress' }
  return out.slice(0, 1000)
}
/**
 * The demands a prompt names itself, as numbered or bulleted lines: a first list that is there the
 * moment the prompt arrives, at no cost. Fewer than two such lines is no list.
 */
export function wordSteps(text: string): Step[] {
  const out: Step[] = []
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s{0,6}(?:\d{1,3}[.):]?|[-*\u2022])\s+(\S.{3,})$/.exec(line)
    if (!m) continue
    const t = clean(m[1])
    if (t !== '' && !out.some(s => norm(s.text) === norm(t))) out.push({ id: out.length + 1, text: t, status: 'todo', isGuess: true })
    if (out.length >= 60) break
  }
  if (out.length < 2) return []
  out[0] = { ...out[0]!, status: 'now' }
  return out
}
