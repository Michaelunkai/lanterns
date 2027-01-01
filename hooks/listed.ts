// Claude Code keeps a small file for each session that is open, whatever this mod does in it. A session that works and
// has no record here, because its copy of the mod is old, has crashed or is switched off, gets its place from that file.
import type { Beat } from './beat'

export type Listed = { pid: number; sessionId: string; cwd?: string; name?: string; kind?: string; status?: string; startedAt?: number; updatedAt?: number; statusUpdatedAt?: number }
export function listedIn(text: string): Listed | undefined {
  try {
    const j = JSON.parse(text) as Listed
    return typeof j?.sessionId === 'string' && typeof j.pid === 'number' ? j : undefined
  } catch { return undefined }
}
const AT_WORK = new Set(['busy', 'shell', 'waiting'])
/** A session has this long to write a record of its own. */
const BORN = 20_000
const flat = (p?: string) => String(p ?? '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
/** Those at work in a terminal that none of the records stands for. */
export function missingIn(list: Listed[], beats: Beat[], now: number, stale: number): Listed[] {
  const live = beats.filter(b => !b.isListed && now - b.at <= stale)
  return list.filter(l => AT_WORK.has(String(l.status)) && (l.kind === 'interactive' || l.kind === 'bg') && now - (l.startedAt ?? 0) >= BORN
    // After a /resume a process goes on under another id than its record: then the record says which, and in an old one the name and the folder do.
    && !live.some(b => b.id === l.sessionId || b.sid === l.sessionId || (b.sid === undefined && l.name !== undefined && b.title === l.name && flat(b.cwd) === flat(l.cwd))))
}
/** What the panel shows of it. Its steps come from its own step file, as those of every session do. */
export function beatOf(l: Listed, now: number, run?: { doing?: string; model?: string }): Beat {
  const folder = flat(l.cwd).split('/').pop() ?? '', since = l.statusUpdatedAt ?? l.updatedAt ?? now, isAsk = l.status === 'waiting'
  return {
    v: 1, id: l.sessionId, title: l.name || folder || 'Session', folder, cwd: l.cwd, state: isAsk ? 'ask' : 'work', at: now, moved: since, startedAt: l.startedAt ?? since,
    ms: 0, turn: 0, since: isAsk ? undefined : since, steps: [], first: 0, helpers: 0, term: true, isListed: true,
    ...(isAsk ? { ask: 'It waits for you' } : { doing: { what: run?.doing || 'At work', since } }), ...(run?.model ? { model: run.model } : {}),
  } as Beat
}
/** A panel that was loaded anew has forgotten the commands its session left running. Claude Code has not: such a session is not idle. */
export function withShells(beats: Beat[], list: Listed[]): Beat[] {
  const on = new Set(list.filter(l => l.status === 'shell').map(l => l.sessionId))
  return on.size === 0 ? beats : beats.map(b => ((on.has(b.id) || (b.sid !== undefined && on.has(b.sid))) && (b.state === 'rest' || b.state === 'done') && !b.jobs?.length && !b.hold && b.away === undefined ? { ...b, jobs: ['A command in the background'] } : b))
}
