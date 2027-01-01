// /handall done by the panel itself, for the one press the typed command cannot serve: in a session at rest that has
// Remote Control on, the app lets no session be started in a reply a press began. It does let a mod's own call start
// one, so the panel makes the calls your /handall skill makes, from the start fields its own script prints.

const START = 'mcp__ccd_session__start_session'
const APP = 'mcp__ccd_session_mgmt__'
const PIN = 'mcp__ccd_sidebar__set_pinned'
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max']
const MODELS = ['haiku', 'sonnet', 'opus', 'fable']

type Task = { id: string; title: string; model?: string | null; effort?: string | null; startedBefore?: { sessionId: string } | null; start: { title: string; prompt: string; background: string } }
export type Handed = { started: string[]; running: string[]; unsaved: number; refused?: string; failed?: string; self?: string }

const textOf = (r: any): string =>
  r == null ? '' : typeof r === 'string' ? r : Array.isArray(r) ? r.map(textOf).join('\n') : typeof r.text === 'string' ? r.text : r.deny !== undefined ? String(r.deny) : r.result !== undefined ? textOf(r.result) : textOf(r.content)
const jsonIn = (t: string, open: '[' | '{'): any => {
  try { return JSON.parse(t.slice(t.indexOf(open), t.lastIndexOf(open === '[' ? ']' : '}') + 1)) } catch { return undefined }
}
const rank = (m: string | undefined) => MODELS.findIndex(x => m?.includes(x))
/** What the hand-off asks for, never more than the session that was pressed in has. */
export const capModel = (asked: string | null | undefined, own: string | undefined) => (asked && own && rank(asked) >= 0 && rank(asked) <= rank(own) ? asked : own)
export const capEffort = (asked: string | null | undefined, own: string | undefined) => (asked && own && EFFORTS.includes(asked) && EFFORTS.indexOf(asked) <= EFFORTS.indexOf(own) ? asked : own)

export async function handAll($: any, root: string): Promise<Handed> {
  const out: Handed = { started: [], running: [], unsaved: 0 }
  const script = `${root}/skills/handall/handall.mjs`
  const run = async (args: string[]) => (await $.process.run(['node', script, ...args], { timeoutMs: 200_000 }).catch((err: unknown) => ({ stdout: '', stderr: String(err) }))) as { stdout?: string; stderr?: string }
  const call = async (tool: string, args: Record<string, unknown> = {}) => textOf(await $.tool.call({ tool, ...args }).catch((err: unknown) => ({ deny: String(err) })))
  const listed = await run(['list'])
  const list = jsonIn(String(listed.stdout ?? ''), '{') as { tasks?: Task[]; stillWriting?: unknown[] } | undefined
  if (!list?.tasks) return { ...out, failed: (String(listed.stdout ?? '').trim() || String(listed.stderr ?? '').trim() || 'the list of hand-offs gave no answer').split('\n')[0]!.slice(0, 160) }
  out.unsaved = list.stillWriting?.length ?? 0
  if (list.tasks.length === 0) return out
  // Without the list a hand-off could be started twice, and without this session's model the new one would stay on the
  // sub-agent model. In either case nothing is started.
  const words = await call(APP + 'list_sessions', { limit: 200 })
  const rows = (/no other sessions/i.test(words) ? [] : jsonIn(words, '[')) as { sessionId?: string }[] | undefined
  if (!rows) return { ...out, failed: 'the app did not list the open sessions, so nothing was started: press again.' }
  const own = (jsonIn(await call(APP + 'get_session', { session_id: 'self' }), '{') ?? {}) as { sessionId?: string; model?: string; effort?: string }
  out.self = own.sessionId
  // The list never holds the session that asks, which may well be the one a hand-off was started as.
  const open = new Set([...rows.map(r => r.sessionId), own.sessionId])
  if (!own.model) return { ...out, failed: 'the app did not say which model this session uses, so nothing was started: press again.' }
  const made: { task: string; id: string }[] = []
  // Every hand-off at once: none waits for another one's model, pin or detach.
  await Promise.all(list.tasks.map(async t => {
    if (t.startedBefore && open.has(t.startedBefore.sessionId)) {
      // An open hand-off whose session stands still is set going again.
      const row = (rows as { sessionId?: string; isRunning?: boolean; state?: string }[]).find(r => r.sessionId === t.startedBefore!.sessionId)
      if (row && row.isRunning === false && row.state !== 'needs_input') await call(APP + 'send_message', { session_id: row.sessionId, message: 'Go on until every step is done. Ask nothing. Your brief: ' + t.start.prompt })
      out.running.push(t.title)
      return
    }
    // These five fields and no other: a start that names a model, mode or folder makes the app ask you.
    const said = await call(START, { initiation: 'user_asked', context: 'fresh', title: t.start.title, prompt: t.start.prompt, background: t.start.background })
    const id = /session_id: (local_[\w-]+)/.exec(said)?.[1]
    if (!id) { out.refused = said.replace(/\s+/g, ' ').trim().slice(0, 200) || 'no answer'; return }
    const model = capModel(t.model, own.model)
    const effort = capEffort(t.effort, own.effort)
    if (model) await call(APP + 'set_session_model', { session_id: id, model })
    if (effort) await call(APP + 'set_session_effort', { session_id: id, effort })
    if (t.start.title !== t.title) await call(APP + 'set_session_title', { session_id: id, title: t.title })
    await call(PIN, { session_id: id, pinned: true })
    // A start without a model runs on the sub-agent model, which must not work a hand-off: stopped and told to go on.
    const on = /runs on (claude-[a-z0-9-]+)/.exec(said)?.[1]
    if (on && model && on !== model) {
      await call(APP + 'stop_session', { session_id: id })
      await call(APP + 'send_message', { session_id: id, message: 'Your first turn started on the wrong model and was stopped for that reason only. Go on with your brief exactly as written, from its step 1; redo nothing that is done. Ask nothing. Your brief: ' + t.start.prompt })
    }
    await call(APP + 'detach_session', { session_id: id })
    made.push({ task: t.id, id })
    out.started.push(t.title)
  }))
  if (made.length > 0) await run(['record', ...made.map(m => `${m.task}=${m.id}`)])
  return out
}

/** A session opened only to press the button: it has no step list and next to no work behind it. */
export const isLauncher = (b: { toolN?: number; fileN?: number; ms?: number }) => !b.toolN && !b.fileN && (b.ms ?? 0) < 120_000

/** After every hand-off runs, the launcher stops and archives itself. A pinned session is not archived, so it is unpinned first. */
export async function retire($: any, h: Handed, b: { toolN?: number; fileN?: number; ms?: number }): Promise<boolean> {
  if (h.failed || h.refused || h.unsaved > 0 || h.started.length + h.running.length === 0 || !isLauncher(b)) return false
  if (h.self) await $.tool.call({ tool: PIN, session_id: h.self, pinned: false }).catch(() => undefined)
  const r = await $.tool.call({ tool: APP + 'archive_session', session_id: 'self', reason: 'Every hand-off runs: the launcher is done' }).catch((err: unknown) => ({ deny: String(err) }))
  return r?.deny === undefined && !r?.isError
}

/** What the panel says afterwards, and whether it is bad news. */
export function handedWords(h: Handed): { text: string; isBad: boolean } {
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`
  if (h.failed) return { text: `handall: ${h.failed}`, isBad: true }
  if (h.refused) return { text: `handall: the app would not let the panel start a session (${h.refused}). Type /handall in a session, or press this while a session works.`, isBad: true }
  const parts = [
    h.started.length > 0 && `${n(h.started.length, 'session', 'sessions')} started and pinned: ${h.started.join(', ')}.`,
    h.running.length > 0 && `${n(h.running.length, 'hand-off has its session', 'hand-offs have their sessions')} already.`,
    h.unsaved > 0 && `${n(h.unsaved, 'hand-off is', 'hand-offs are')} still being saved: press again.`,
  ].filter(Boolean)
  return { text: `handall: ${parts.join(' ') || 'there is no saved hand-off.'}`, isBad: false }
}
