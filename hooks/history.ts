// Reads the session files Claude Code already keeps on this computer and replays them
// through the engine, so the first estimate rests on real work and its error is measured.
import { emptyLearned, estimate, learnPlan, learnSteps, learnTurn, type Guess, type Learned, type Step } from './estimate'
import { applyTool, isPlanTool } from './plan'

const WAITS = new Set(['AskUserQuestion', 'ExitPlanMode'])
/** A silence longer than this inside a turn is a sleeping computer, not work. */
const GAP = 20 * 60_000

export const groupOf = (id: string) => {
  let h = 7
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0
  return h
}

export function replayFile(l: Learned, text: string, id: string): Learned {
  let steps: Step[] = []
  let ms = 0
  let last = 0
  let turn = 0
  let first = 0
  let guesses: Guess[] = []
  const calls = new Map<string, { name: string; input: Record<string, unknown> }>()
  const close = () => {
    if (steps.length > 0 && first > 0 && steps.every(s => s.status === 'done' || s.status === 'skip')) {
      l = learnPlan(learnSteps(l, steps, groupOf(id)), guesses, ms, first, steps.length)
      first = 0
      guesses = []
    }
  }
  for (const line of text.split('\n')) {
    if (!line.includes('"timestamp"')) continue
    let e: any
    try {
      e = JSON.parse(line)
    } catch {
      continue
    }
    const t = Date.parse(e.timestamp)
    if (e.isSidechain || !Number.isFinite(t) || (e.type !== 'user' && e.type !== 'assistant')) continue
    const blocks: any[] = Array.isArray(e.message?.content) ? e.message.content : []
    const results = blocks.filter(b => b?.type === 'tool_result')
    const isPerson = e.type === 'user' && results.length === 0 && !e.isMeta
    const isWait = results.some(b => WAITS.has(calls.get(b.tool_use_id)?.name ?? ''))
    if (last > 0 && t > last && !isPerson && !isWait) ms += Math.min(t - last, GAP)
    if (isPerson) {
      if (ms > turn) l = learnTurn(l, ms - turn)
      turn = ms
    }
    last = Math.max(last, t)
    for (const b of blocks) if (b?.type === 'tool_use') calls.set(b.id, { name: String(b.name), input: b.input ?? {} })
    for (const b of results) {
      const c = calls.get(b.tool_use_id)
      if (!c || b.is_error || !isPlanTool(c.name)) continue
      const text = Array.isArray(b.content) ? b.content.map((x: any) => x?.text ?? '').join(' ') : b.content
      const before = steps
      steps = applyTool(steps, c.name, c.input, text, ms)
      if (steps === before) continue
      if (first === 0 || steps.every(s => s.status === 'todo')) first = steps.length
      const g = estimate(steps, ms, l)
      if (g.total && g.raw) guesses.push({ at: ms, raw: g.raw, shown: g.total })
      close()
    }
  }
  return l
}

/** `files` oldest first, so each one is predicted only from what came before it. */
export const replayAll = (files: { id: string; text: string }[], from: Learned = emptyLearned()) =>
  files.reduce((l, f) => replayFile(l, f.text, f.id), from)
