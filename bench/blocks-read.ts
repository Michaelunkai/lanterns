// The reading for bench/blocks.ts, apart from the disk so that it can be tried on made-up lines.
import { WAITS } from '../hooks/speed'
export type Ev = { id: string; kind: string; what: string; ms: number; session: string }
export type Row = { kind: string; what: string; n: number; min: number; sessions: number }
export const GAP_CAP = 30 * 60_000

const SHELL = /^(Bash|PowerShell|mcp__fastsh__)/
const HOOK = /hook (error|blocked)|blocked by (a )?hook|PreToolUse:\w+ hook|GUARD\b|^ALLOFF -/i
const family = (tool: string) => (tool.startsWith('mcp__') ? 'mcp ' + (tool.split('__')[1] ?? '').replace(/^[0-9a-f]{8}-.*/, 'connector') : tool)
/** The hook's own file or mark, never its words. */
export const owner = (s: string) =>
  s.match(/([\w-]+)[\\/]hooks[\\/]([\w-]+\.(?:mjs|js|py|sh|ps1))/)?.slice(1).join('/') ?? s.match(/\b([\w-]+\.(?:mjs|py|sh|ps1))\b/)?.[1]
  ?? (/NO-HANDOFF/.test(s) ? 'no-handoff-guard.mjs' : /plan-guard|PLAN GUARD|step list/i.test(s) ? 'plan-guard.mjs' : /req-guard|REQ GUARD/i.test(s) ? 'req-guard.mjs' : /token.optimizer|python-launcher/i.test(s) ? 'token-optimizer plugin' : /^ALLOFF/.test(s) ? 'alloff/hook.mjs' : /session-start-profiler|CLAUDE_PLUGIN_ROOT/.test(s) ? 'a plugin' : /^command hook/.test(s) ? 'unnamed command hook' : 'other hook')

const textOf = (c: unknown): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((x: any) => x?.text ?? '').join(' ') : '')

/** One transcript's events since `since`. */
export function count(lines: string[], session: string, since: number): Ev[] {
  const out: Ev[] = [], calls = new Map<string, { tool: string; input: any; at: number }>(), tasks = new Map<string, boolean>()
  let planOpen = 0, last = 0, ended: { at: number; open: number; id: string } | undefined, blocked: { at: number; ev: Ev } | undefined
  const add = (id: string, kind: string, what: string, ms: number) => { const ev = { id, kind, what, ms: Math.max(0, ms), session }; out.push(ev); return ev }
  const open = () => planOpen + [...tasks.values()].filter(Boolean).length
  for (const line of lines) {
    if (!line) continue
    let o: any
    try { o = JSON.parse(line) } catch { continue }
    const at = Date.parse(o.timestamp ?? '')
    if (!at) continue
    const now = at >= since, m = o.message, a = o.attachment, id = o.uuid ?? `${session}:${at}`
    if (ended && (o.type === 'user' || o.type === 'assistant')) {
      if (now && ended.open > 0) add(ended.id, 'reply ended with steps open', o.type === 'user' && typeof m?.content === 'string' && !o.isMeta ? 'until the next prompt' : 'until it went on by itself', Math.min(GAP_CAP, at - ended.at))
      ended = undefined
    }
    if (o.type === 'assistant' && Array.isArray(m?.content)) {
      for (const c of m.content) {
        if (c.type !== 'tool_use') continue
        calls.set(c.id, { tool: c.name, input: c.input ?? {}, at })
        const plan = c.input?.items ?? c.input?.plan ?? c.input?.todos
        if (/update_plan|TodoWrite/.test(c.name) && Array.isArray(plan)) planOpen = plan.filter((s: any) => s.status !== 'completed' && s.status !== 'done').length
        if (c.name === 'TaskUpdate') tasks.set(String(c.input?.taskId), !/completed|deleted/.test(c.input?.status ?? 'open'))
      }
      if (m.stop_reason === 'end_turn') {
        ended = { at, open: open(), id: 'end:' + id }
        if (blocked) { blocked.ev.ms = Math.min(GAP_CAP, at - blocked.at); blocked = undefined }
      }
    } else if (o.type === 'user' && Array.isArray(m?.content)) {
      for (const c of m.content) {
        if (c.type !== 'tool_result') continue
        const call = calls.get(c.tool_use_id)
        if (!call) continue
        calls.delete(c.tool_use_id)
        // Calls sent together run one after another: each stretch of time is counted once.
        const text = textOf(c.content), ms = at - Math.max(call.at, last), tool = call.tool, cmd = JSON.stringify(call.input.command ?? call.input.cmds ?? call.input.jobs ?? '')
        last = at
        const made = tool === 'TaskCreate' ? text.match(/Task #(\w+)/)?.[1] : undefined
        if (made) tasks.set(made, true)
        if (!now) continue
        const key = c.tool_use_id as string, raw = String(call.input.command ?? '')
        if (c.is_error && HOOK.test(text.slice(0, 600))) add(key, 'hook refused a call', owner(text), ms)
        else if (c.is_error && /user (doesn't want|rejected)|permission to use .* denied|denied by|\[Request interrupted/i.test(text)) add(key, 'call denied or stopped', family(tool), ms)
        else if (tool === 'AskUserQuestion' || tool === 'ExitPlanMode') add(key, 'waiting for the user', tool, ms)
        else if (SHELL.test(tool) && !call.input.run_in_background && (WAITS.test(raw || (call.input.cmds ?? []).join?.('\n') || cmd) || call.input.wait_for) && ms >= 10_000) add(key, 'waited on a sleep or watcher', family(tool), ms)
        else if (ms >= 60_000 && !call.input.run_in_background) add(key, 'call over 60 s in the foreground', family(tool), ms)
        else if (c.is_error) add(key, 'call failed', family(tool), ms)
      }
    } else if (a && now) {
      if (a.type === 'hook_success') add(id, 'time in hooks that finished', `${String(a.hookEvent)}, ${owner(a.command ?? '')}`, a.durationMs ?? 0)
      else if (a.type === 'hook_cancelled') add(id, a.timedOut ? 'hook ran past its limit' : 'hook cancelled', `${String(a.hookEvent)}, ${owner(a.command ?? '')}`, a.durationMs ?? 0)
      else if (a.type === 'hook_non_blocking_error') add(id, 'hook failed', `${String(a.hookEvent)}, ${owner(`${a.command ?? ''} ${a.stderr ?? ''}`)}`, a.durationMs ?? 0)
      else if (a.type === 'hook_blocking_error') {
        const ev = add(id, 'hook kept the turn from ending', owner(textOf(a.blockingError?.blockingError)), 0)
        blocked = { at, ev }
        ended = undefined
      }
    } else if (o.type === 'system' && now) {
      if (o.subtype === 'stop_hook_summary') (o.hookInfos ?? []).forEach((h: any, i: number) => add(`${id}:${i}`, 'time in hooks that finished', `Stop, ${owner(h.command ?? '')}`, h.durationMs ?? 0))
      else if (o.subtype === 'api_error') add(id, 'API connection error', 'retry wait', o.retryInMs ?? 0)
      else if (o.subtype === 'informational') {
        const c = String(o.content)
        if (/hooks module did not load|hook skipped|was unloaded/.test(c)) add(id, 'mod not running', (c.match(/^([\w-]+):/)?.[1] ?? 'a mod') + (/did not load/.test(c) ? ' did not load' : ' skipped or unloaded'), 0)
        else if (/blocked the turn from ending \d+/.test(c)) add(id, 'turn ended by force after repeated blocks', 'Stop hook', 0)
      }
    }
  }
  // A call that never came back holds its session to the end of the file; it is left out, not guessed.
  return out
}

/** The app's own logs: permission waits and presses nothing answered. Their times are local. */
export function logEvents(lines: string[], since: number): Ev[] {
  const out: Ev[] = [], asked = new Map<string, { at: number; tool: string; session: string }>()
  for (const l of lines) {
    const at = Date.parse(l.slice(0, 19).replace(' ', 'T'))
    if (!at || at < since) continue
    const ask = l.match(/Emitted tool permission request (\S+) for (\S+) in session (\S+)/)
    if (ask) { asked.set(ask[1]!, { at, tool: ask[2]!, session: ask[3]! }); continue }
    const got = l.match(/(?:Received permission response for|Permission request) ([0-9a-f-]{36})/)
    const a = got && asked.get(got[1]!)
    if (a) { asked.delete(got![1]!); out.push({ id: 'perm:' + got![1], kind: a.tool === 'AskUserQuestion' ? 'question card' : 'permission card', what: family(a.tool), ms: at - a.at, session: a.session }); continue }
    const dead = l.match(/ui_press not handled \{"plugin":"([\w-]+)","handle":(\d+),"key":"([a-z]+)/)
    if (dead) out.push({ id: `press:${dead[2]}:${at}`, kind: 'press nothing answered', what: `${dead[1]} ${dead[3]}`, ms: 0, session: '' })
  }
  return out
}

/** One row per kind and cause, the costliest first. A question is timed by its card, not by its call too. */
export function merge(evs: Ev[]): Row[] {
  const seen = new Set<string>(), rows = new Map<string, { kind: string; what: string; n: number; ms: number; s: Set<string> }>()
  for (const e of evs) {
    if (seen.has(e.id) || e.kind === 'question card' || (e.kind === 'permission card' && e.what === 'ExitPlanMode')) continue
    seen.add(e.id)
    const k = e.kind + '|' + e.what, r = rows.get(k) ?? { kind: e.kind, what: e.what, n: 0, ms: 0, s: new Set<string>() }
    r.n++; r.ms += e.ms; if (e.session) r.s.add(e.session); rows.set(k, r)
  }
  return [...rows.values()].sort((a, b) => b.ms - a.ms || b.n - a.n).map(r => ({ kind: r.kind, what: r.what, n: r.n, min: Math.round(r.ms / 6000) / 10, sessions: r.s.size }))
}

export const table = (rows: Row[]) => ['| Kind | Cause | Count | Minutes | Sessions |', '|---|---|---:|---:|---:|', ...rows.map(r => `| ${r.kind} | ${r.what} | ${r.n} | ${r.min} | ${r.sessions || ''} |`)].join('\n')
