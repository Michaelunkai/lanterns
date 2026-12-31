// What a session that has stopped needs from you, and your answer to it. Plain functions.
// Only a press of yours makes an answer. Nothing here answers by itself, after a time, or for several asks at once.
export type Question = { q: string; head: string; options: { label: string; note: string }[]; isMany: boolean }
/** A wider yes, only as Claude Code itself suggests it for this very ask. */
export type Wider = { label: string; n: number }
export type Need = {
  v: 1
  id: string
  sid: string
  /** permit: may a tool run. question: Claude's own question. plan: a plan to approve. reply: its last message ends on a question. other: only the app can take the answer. */
  kind: 'permit' | 'question' | 'plan' | 'reply' | 'other'
  tool: string
  head: string
  /** All of what it asks: the whole command, the whole plan, the whole question. */
  body: string
  /** Its own word on why, where it gives one. */
  why?: string
  questions?: Question[]
  wider?: Wider[]
  at: number
  /** The call it belongs to, to take it down once that call goes on. */
  use?: string
  /** Who asks, when it is a helper of the session. */
  by?: string
  /** Answered from the panel, but the app keeps the question to itself. */
  isStuck?: boolean
}
export type Reply = { at: number; act: 'allow' | 'deny' | 'wider' | 'answers' | 'text'; n?: number; answers?: Record<string, string>; text?: string; isTaken?: boolean }

/** A question of the question tool stays open for as long as Claude waits, so it stands apart from the asks that are taken down (see asked.ts). */
export const needKey = (id: string) => (id.startsWith('q~') ? 'aq:' : 'n:') + id
export const replyKey = (id: string) => 'r:' + id
const MOST = 60_000
const flat = (v: unknown) => String(v ?? '').replace(/\r\n/g, '\n').slice(0, MOST)

/** What a tool wants to do, in full. A long file body is what it is: all of it, up to what a panel can hold. */
export function wanted(tool: string, input: Record<string, unknown>): { head: string; body: string; why?: string } {
  const why = typeof input.description === 'string' && input.description ? input.description : undefined
  if (tool === 'Bash' || tool === 'PowerShell' || tool === 'Monitor') return { head: 'Wants to run this command', body: flat(input.command ?? JSON.stringify(input, null, 2)), why }
  if (tool === 'Write') return { head: 'Wants to write this file', body: `${flat(input.file_path)}\n\n${flat(input.content)}` }
  if (tool === 'Edit') return { head: 'Wants to change this file', body: `${flat(input.file_path)}${input.replace_all ? '\n(every place it stands)' : ''}\n\nTake out:\n${flat(input.old_string)}\n\nPut in:\n${flat(input.new_string)}` }
  if (tool === 'Read' || tool === 'Glob' || tool === 'Grep') return { head: 'Wants to read this', body: flat(input.file_path ?? input.path ?? input.pattern ?? JSON.stringify(input, null, 2)) }
  if (tool === 'WebFetch') return { head: 'Wants to open this page', body: flat(input.url) }
  const name = /^mcp__(.+?)__(.+)$/.exec(tool)
  return { head: name ? `Wants to use ${name[2]!.replace(/_/g, ' ')} from ${name[1]!.replace(/_/g, ' ')}` : `Wants to use ${tool}`, body: flat(JSON.stringify(input, null, 2)), why: undefined }
}

const PLACE: Record<string, string> = { session: 'for this session', localSettings: 'in this project', projectSettings: 'in this project, for everyone in it', userSettings: 'in every project' }
/** Says a suggestion of Claude Code in plain words, or nothing for one that is not a plain wider yes. */
export function widerOf(list: unknown): Wider[] {
  if (!Array.isArray(list)) return []
  const out: Wider[] = []
  list.forEach((s: any, n) => {
    const where = PLACE[String(s?.destination)] ?? ''
    if (s?.type === 'addRules' && s.behavior === 'allow' && Array.isArray(s.rules)) out.push({ n, label: `Always allow ${s.rules.map((r: any) => (r.ruleContent ? `${r.toolName}: ${r.ruleContent}` : `every ${r.toolName}`)).join(', ')} ${where}`.trim() })
    else if (s?.type === 'addDirectories' && Array.isArray(s.directories)) out.push({ n, label: `Allow, and open the folder ${s.directories.join(', ')} ${where}`.trim() })
    else if (s?.type === 'setMode' && s.mode === 'acceptEdits') out.push({ n, label: `Allow, and accept all file edits ${where}`.trim() })
  })
  return out
}

/** The need behind a permission request, a question or a plan. */
export function needOf(e: { tool_name?: string; tool_input?: unknown; permission_suggestions?: unknown; agent_id?: string; agent_type?: string }, sid: string, id: string, at: number): Need {
  const tool = String(e.tool_name ?? '')
  const input = (e.tool_input ?? {}) as Record<string, any>
  const base = { v: 1 as const, id, sid, tool, at, ...(e.agent_id ? { by: String(e.agent_type ?? 'a helper') } : {}) }
  if (tool === 'AskUserQuestion' && Array.isArray(input.questions)) {
    const questions = input.questions.map((q: any): Question => ({ q: flat(q?.question), head: String(q?.header ?? ''), isMany: q?.multiSelect === true, options: (Array.isArray(q?.options) ? q.options : []).map((o: any) => ({ label: String(o?.label ?? o), note: String(o?.description ?? '') })) }))
    return { ...base, kind: 'question', head: questions.length === 1 ? 'Asks you' : `Asks you ${questions.length} things`, body: questions.map(q => q.q).join('\n'), questions }
  }
  if (tool === 'ExitPlanMode') return { ...base, kind: 'plan', head: 'Has a plan for you to approve', body: flat(input.plan ?? '') }
  const w = wanted(tool, input)
  return { ...base, kind: 'permit', ...w, wider: widerOf(e.permission_suggestions) }
}

/** Your press as the decision Claude Code reads. Undefined when it does not fit the ask, and then nothing is decided. */
export function decisionOf(n: Need, r: Reply, e: { tool_input?: unknown; permission_suggestions?: unknown }): Record<string, unknown> | undefined {
  const input = (e.tool_input ?? {}) as Record<string, unknown>
  const no = (text: string) => ({ behavior: 'deny', message: r.text?.trim() ? `The user said no in the Lanterns panel and wrote: ${r.text.trim()}` : text })
  if (r.act === 'deny') return no(n.kind === 'plan' ? 'The user wants to keep planning. Ask what to change.' : n.kind === 'question' ? 'The user did not want to answer this question. Go on without it or ask in another way.' : 'The user said no to this in the Lanterns panel.')
  if (n.kind === 'question') {
    if (r.act !== 'answers' || !r.answers || (n.questions ?? []).some(q => !r.answers![q.q]?.trim())) return undefined
    return { behavior: 'allow', updatedInput: { ...input, answers: r.answers } }
  }
  if (n.kind === 'plan') return r.act === 'allow' ? { behavior: 'allow', updatedInput: { ...input } } : undefined
  if (n.kind !== 'permit') return undefined
  if (r.act === 'allow') return { behavior: 'allow' }
  if (r.act === 'wider') {
    const pick = Array.isArray(e.permission_suggestions) && r.n !== undefined && n.wider?.some(w => w.n === r.n) ? e.permission_suggestions[r.n] : undefined
    return pick ? { behavior: 'allow', updatedPermissions: [pick] } : undefined
  }
  return undefined
}

/** The end of a reply, from the paragraph its question belongs to: what you need to read to answer. */
export function closingOf(answer: string): string {
  const text = answer.replace(/\r\n/g, '\n').trim()
  if (text.length <= 1500) return text
  const parts = text.split(/\n{2,}/)
  let out = parts.pop() ?? ''
  while (parts.length && out.length + parts[parts.length - 1]!.length < 1500) out = parts.pop() + '\n\n' + out
  return out.slice(-6000)
}
