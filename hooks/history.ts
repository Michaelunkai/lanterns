// Reads the session files Claude Code already keeps on this computer and replays them
// through the engine, so the first estimate rests on real work and its error is measured.
import { emptyLearned, estimate, learnPlan, learnSteps, learnTurn, type Guess, type Learned, type Step } from './estimate'
import { leftOf, nextList, type Due } from './due'
import type { Act } from './beat'
import { applyTool, isPlanTool } from './plan'
import { doing } from './words'

const WAITS = new Set(['AskUserQuestion', 'ExitPlanMode'])
/** A silence longer than this inside a turn is a sleeping computer, not work. */
const GAP = 20 * 60_000
/** The longest a single call or background job is taken to have run. */
const LONG = 4 * 3_600_000

export const groupOf = (id: string) => {
  let h = 7
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0
  return h
}

/** Where a session stands, read from its own file. */
export type Standing = { steps: Step[]; first: number; ms: number; turn: number; asked: string; at: number; model?: string; acts?: { step: number; n: number; list: Act[] }; says?: { at: number; text: string }[] }

/** Takes a session file line by line, so a long one can be read in small portions. */
export function replayer(l: Learned, id: string, isLearning = true) {
  let steps: Step[] = []
  let ms = 0
  let last = 0
  let turn = 0
  let first = 0
  let asked = ''
  let guesses: Guess[] = []
  let due: Due | undefined
  let model: string | undefined
  let acts: Standing['acts']
  let says: { at: number; text: string }[] = []
  let since = 0
  let away = new Set<string>()
  const calls = new Map<string, { name: string; input: Record<string, unknown> }>()
  const close = () => {
    if (steps.length > 0 && first > 0 && steps.every(s => s.status === 'done' || s.status === 'skip')) {
      if (isLearning) l = learnPlan(learnSteps(l, steps, groupOf(id)), guesses, ms, first, steps.length)
      first = 0
      guesses = []
      due = undefined
    }
  }
  const feed = (line: string) => {
    if (!line.includes('"timestamp"')) return
    let e: any
    try {
      e = JSON.parse(line)
    } catch {
      return
    }
    const t = Date.parse(e.timestamp)
    if (e.isSidechain || !Number.isFinite(t) || (e.type !== 'user' && e.type !== 'assistant')) return
    const said = e.message?.content
    const blocks: any[] = Array.isArray(said) ? said : []
    const results = blocks.filter(b => b?.type === 'tool_result')
    const isPerson = e.type === 'user' && results.length === 0 && !e.isMeta
    const isWait = results.some(b => WAITS.has(calls.get(b.tool_use_id)?.name ?? ''))
    // A call that has no result yet is work, however long. So is a job in the background that the list waits for.
    const isBack = isPerson && away.size > 0 && /<task-notification>|background/i.test(typeof said === 'string' ? said : JSON.stringify(blocks))
    if (last > 0 && t > last && (isBack ? steps.some(s => s.status === 'now' || s.status === 'todo') : !isPerson && !isWait)) ms += Math.min(t - last, results.length > 0 || isBack ? LONG : GAP)
    if (isBack) away = new Set()
    for (const b of results) if (/running in (the )?background/i.test(JSON.stringify(b.content ?? '').slice(0, 400))) away.add(String(b.tool_use_id))
    if (e.type === 'assistant') for (const b of blocks) if (b?.type === 'text' && String(b.text ?? '').trim()) says = [...says, { at: t, text: String(b.text).trim().slice(0, 3000) }].slice(-5)
    if (isPerson) {
      if (isLearning && ms > turn) l = learnTurn(l, ms - turn, asked)
      turn = ms
      asked = (typeof said === 'string' ? said : blocks.map(b => b?.text ?? '').join(' ')).slice(0, 400)
    }
    last = Math.max(last, t)
    if (typeof e.message?.model === 'string' && e.message.model.startsWith('claude')) model = e.message.model
    for (const b of blocks) if (b?.type === 'tool_use') {
      calls.set(b.id, { name: String(b.name), input: b.input ?? {} })
      if (!isPlanTool(String(b.name))) since++
      if (isLearning || isPlanTool(String(b.name))) continue
      const step = steps.find(s => s.status === 'now')?.id ?? 0
      if (acts?.step !== step) acts = { step, n: 0, list: [] }
      acts = { step, n: acts.n + 1, list: [...acts.list, { what: doing(String(b.name), b.input ?? {}) }].slice(-12) }
    }
    for (const b of results) {
      const c = calls.get(b.tool_use_id)
      if (!c || b.is_error || !isPlanTool(c.name)) continue
      const text = Array.isArray(b.content) ? b.content.map((x: any) => x?.text ?? '').join(' ') : b.content
      const before = steps
      steps = applyTool(steps, c.name, c.input, text, ms, since)
      if (steps === before) continue
      if (steps.some(s => s.status === 'done' && before.find(x => x.id === s.id)?.status !== 'done')) since = 0
      if (first === 0 || steps.every(s => s.status === 'todo')) first = steps.length
      if (!isLearning) continue
      const g = estimate(steps, ms, l)
      due = nextList(due, before, steps, g, ms)
      if (before.length > 0 && steps.length > before.length) guesses = []
      if (g.total && g.raw) guesses.push({ at: ms, raw: g.raw, shown: { ...g.total, mid: Math.max(5000, leftOf(due, ms).total) } })
      close()
    }
  }
  return { feed, learned: () => l, standing: (): Standing => ({ steps, first: first || steps.length, ms, turn, asked, at: last, model, acts, says }) }
}

export function replayFile(l: Learned, text: string, id: string): Learned {
  const r = replayer(l, id)
  for (const line of text.split('\n')) r.feed(line)
  return r.learned()
}

/** `files` oldest first, so each one is predicted only from what came before it. */
export const replayAll = (files: { id: string; text: string }[], from: Learned = emptyLearned()) =>
  files.reduce((l, f) => replayFile(l, f.text, f.id), from)
