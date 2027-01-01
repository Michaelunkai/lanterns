// Learns from the session files Claude Code keeps on this computer: how long your replies and your
// steps really took. A reply begins with a message of yours and ends when the session has answered.
// What the app itself puts between them, such as a summary, a command's output or a note, is neither.
import { estimate, isMeasured, learnPlan, learnSteps, learnTurn, type Guess, type Learned, type Step } from './estimate'
import { leftOf, nextList, type Due } from './due'
import { groupOf } from './history'
import { askedOf, learnTalk } from './talks'
import { applyTool, isPlanTool } from './plan'

const WAITS = new Set(['AskUserQuestion', 'ExitPlanMode'])
/** A silence longer than this inside a reply is a sleeping computer, not work. */
const GAP = 20 * 60_000
/** The longest a single call or background job is taken to have run. */
const LONG = 4 * 3_600_000

/** What a message in a session file is. `prompt`: your own words, or a command you typed. `none`: put there by the app. */
export function voiceOf(text: string, hasPicture = false): { is: 'prompt' | 'stop' | 'back' | 'none'; text: string } {
  const pure = text.replace(/<system-reminder>[\s\S]*?(<\/system-reminder>|$)/g, ' ').trim()
  if (/<task-notification>/i.test(pure)) return { is: 'back', text: '' }
  if (/^\[Request interrupted/.test(pure)) return { is: 'stop', text: '' }
  if ((pure === '' && !hasPicture) || /^(This session is being continued|<local-command|Caveat:|<command-name>)/.test(pure)) return { is: 'none', text: '' }
  return { is: 'prompt', text: pure }
}

/** Takes a session file line by line, so a long one can be read in small portions. */
/** `saw`: told every step list as it changes, with the working clock. */
export function pastReader(l: Learned, id: string, saw?: (steps: Step[], ms: number) => void) {
  let steps: Step[] = []
  let ms = 0
  let last = 0
  let first = 0
  let since = 0
  let guesses: Guess[] = []
  let due: Due | undefined
  let talk: { ms: number; text: string } | undefined
  let nth = 0
  let lastTalk: number | undefined
  let isMidway = false
  let isScript = false
  let known = new Set<number>()
  let away = new Set<string>()
  const calls = new Map<string, { name: string; input: Record<string, unknown> }>()
  const group = groupOf(id)
  const had = new Set(l.steps.map(x => x.y + ':' + x.k))
  let isNews = false
  const learn = () => {
    const fresh = steps.filter(s => s.status === 'done' && !known.has(s.id))
    fresh.forEach(s => known.add(s.id))
    if (fresh.length === 0) return
    const next = learnSteps(l, fresh, group, steps)
    if (next === l) return
    // The same goes for its steps, to the millisecond.
    const news = next.steps.slice(-fresh.filter(isMeasured).length).filter(x => !had.has(x.y + ':' + x.k))
    if (news.length === 0) return
    news.forEach(x => had.add(x.y + ':' + x.k))
    isNews = true
    l = { ...l, steps: [...l.steps, ...news].slice(-500) }
  }
  /** The list is over: all of it was ticked, or the reply ended with nothing but its last step open. */
  const close = (isWhole: boolean) => {
    learn()
    if (isWhole && isNews && guesses.length > 0) l = learnPlan(l, guesses, ms, first, steps.length)
    steps = []
    known = new Set()
    guesses = []
    due = undefined
    first = 0
    isNews = false
  }
  const answered = (isStopped: boolean) => {
    if (talk && !isStopped) {
      // A copy of a session carries the same replies again: they count once.
      const next = learnTalk(l, ms - talk.ms, askedOf(talk.text, nth === 1, lastTalk))
      if (next !== l) l = learnTurn(next, ms - talk.ms, talk.text)
      lastTalk = ms - talk.ms
    }
    talk = undefined
    const open = steps.filter(s => s.status === 'now' || s.status === 'todo').length
    if (steps.length > 0 && !isStopped && open <= 1) {
      steps = steps.map(s => (s.status === 'now' ? { ...s, status: 'done' as const, b: ms } : s))
      saw?.(steps, ms)
      close(true)
    } else learn()
    guesses = []
  }
  const feed = (line: string) => {
    if (isScript || !line.includes('"timestamp"')) return
    let e: any
    try {
      e = JSON.parse(line)
    } catch {
      return
    }
    // Runs started by a script are not talks with you.
    if (typeof e.entrypoint === 'string' && e.entrypoint.startsWith('sdk-')) isScript = true
    const t = Date.parse(e.timestamp)
    if (isScript || e.isSidechain || !Number.isFinite(t) || (e.type !== 'user' && e.type !== 'assistant')) return
    const said = e.message?.content
    const blocks: any[] = Array.isArray(said) ? said : []
    const results = blocks.filter(b => b?.type === 'tool_result')
    const isPerson = e.type === 'user' && results.length === 0 && !e.isMeta
    const voice = isPerson ? voiceOf(typeof said === 'string' ? said : blocks.map(b => b?.text ?? '').join(' '), blocks.some(b => b?.type === 'image')) : undefined
    const isWait = results.some(b => WAITS.has(calls.get(b.tool_use_id)?.name ?? ''))
    const isBack = voice?.is === 'back' && (away.size > 0 || steps.length > 0)
    if (last > 0 && t > last && (isBack || (isPerson ? isMidway && voice?.is !== 'stop' && ![...calls.values()].some(c => WAITS.has(c.name)) : !isWait))) ms += Math.min(t - last, results.length > 0 || isBack ? LONG : GAP)
    if (isBack) away = new Set()
    last = Math.max(last, t)
    if (voice?.is === 'stop') answered(true)
    // What you write while it works joins the reply under way.
    if (voice?.is === 'prompt' && !(talk && isMidway)) {
      answered(false)
      nth++
      talk = { ms, text: voice.text.slice(0, 2000) }
    }
    if (voice?.is === 'stop' || voice?.is === 'prompt') isMidway = false
    if (e.type === 'assistant' && blocks.length > 0) isMidway = blocks.at(-1)?.type === 'tool_use'
    for (const b of blocks) if (b?.type === 'tool_use') {
      calls.set(b.id, { name: String(b.name), input: b.input ?? {} })
      if (!isPlanTool(String(b.name))) since++
    }
    for (const b of results) {
      if (/running in (the )?background/i.test(JSON.stringify(b.content ?? '').slice(0, 400))) away.add(String(b.tool_use_id))
      const c = calls.get(b.tool_use_id)
      calls.delete(b.tool_use_id)
      if (!c || b.is_error || !isPlanTool(c.name)) continue
      const text = Array.isArray(b.content) ? b.content.map((x: any) => x?.text ?? '').join(' ') : b.content
      const before = steps
      const next = applyTool(steps, c.name, c.input, text, ms, since)
      if (next === before) continue
      // A list that shares no step with the one before is a new one.
      if (before.length > 0 && !next.some(s => before.some(x => x.id === s.id))) close(false)
      const old = steps
      steps = next
      saw?.(steps, ms)
      if (steps.some(s => s.status === 'done' && old.find(x => x.id === s.id)?.status !== 'done')) since = 0
      if (first === 0) first = steps.length
      learn()
      const g = estimate(steps, ms, l)
      due = nextList(due, old, steps, g, ms)
      if (old.length > 0 && steps.length > old.length) guesses = []
      if (g.total && g.raw) guesses.push({ at: ms, raw: g.raw, shown: { ...g.total, mid: Math.max(5000, leftOf(due, ms).total) } })
      if (steps.length > 0 && steps.every(s => s.status === 'done' || s.status === 'skip')) close(true)
    }
  }
  /** The file is at its end: a reply that had been given is over. */
  const learned = () => {
    if (!isMidway) answered(false)
    return l
  }
  return { feed, learned }
}
