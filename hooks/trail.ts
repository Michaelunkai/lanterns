// What a session changed: the files it wrote, the commands it ran and its background jobs. Kept short, in the
// session's own record.
import { safe } from './trust'

export type Job = { id: string; what: string; at: number; state: 'running' | 'ended' | 'stopped'; end?: number }
export type Trail = {
  /** Newest last. */
  files: string[]
  /** Older files that fell off the list. */
  more?: number
  cmds: { at: number; what: string; isBad?: boolean }[]
  jobs: Job[]
}

export const FILES = 30
export const CMDS = 10
export const JOBS = 8
const WRITES = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit'])
const SHELLS = new Set(['Bash', 'PowerShell'])
const empty = (): Trail => ({ files: [], cmds: [], jobs: [] })

/** A key or a password typed into a command is never kept. */
const hidden = (s: string) =>
  s
    .replace(/\b((?:[A-Z0-9_]*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY))\s*[=:]\s*)("[^"]*"|'[^']*'|\S+)/gi, '$1***')
    .replace(/((?:^|\s)--?(?:password|token|api-?key|secret)[ =])("[^"]*"|'[^']*'|\S+)/gi, '$1***')
    .replace(/\b(Bearer\s+)\S+/gi, '$1***')
    .replace(/\b(sk|ghp|gho|github_pat|xox[abp])[-_][A-Za-z0-9_-]{8,}/g, '***')
    .replace(/(:\/\/[^\s/:@]+:)[^\s/@]+@/g, '$1***@')
export const short = (command: string) => {
  const t = hidden(command).replace(/\s+/g, ' ').trim()
  return t.length > 80 ? t.slice(0, 79) + '…' : t
}
/** The last two parts of a path: enough to know the file. */
export const shortPath = (p: string) => p.split(/[\\/]+/).filter(Boolean).slice(-2).join('/').slice(-80)

/** One tool call that was let through. `isBad`: it failed. */
export function noteTool(t: Trail | undefined, tool: string, input: Record<string, unknown>, isBad: boolean, now: number): Trail | undefined {
  if (WRITES.has(tool)) {
    const path = String(input.file_path ?? input.notebook_path ?? '')
    if (isBad || !path) return t
    const o = t ?? empty()
    const name = shortPath(path)
    const files = [...o.files.filter(f => f !== name), name]
    const over = Math.max(0, files.length - FILES)
    return { ...o, files: files.slice(over), ...(over ? { more: (o.more ?? 0) + over } : {}) }
  }
  if (SHELLS.has(tool)) {
    const what = short(String(input.command ?? ''))
    if (!what) return t
    const o = t ?? empty()
    return { ...o, cmds: [...o.cmds, { at: now, what, ...(isBad ? { isBad } : {}) }].slice(-CMDS) }
  }
  if (tool === 'TaskStop') {
    const id = String(input.task_id ?? input.shell_id ?? '')
    if (isBad || !t?.jobs.some(j => j.id === id && j.state === 'running')) return t
    return { ...t, jobs: t.jobs.map(j => (j.id === id ? { ...j, state: 'stopped' as const, end: now } : j)) }
  }
  return t
}

/** Brings the jobs in line with those that run now. One that is gone has ended: how it went is not known here. */
export function trackJobs(t: Trail | undefined, running: Map<string, { what: string }>, now: number): Trail | undefined {
  const o = t ?? empty()
  let isChanged = false
  const jobs = o.jobs.map(j => {
    if (j.state !== 'running' || running.has(j.id)) return j
    isChanged = true
    return { ...j, state: 'ended' as const, end: now }
  })
  for (const [id, j] of running) {
    if (jobs.some(x => x.id === id && x.state === 'running')) continue
    isChanged = true
    jobs.push({ id, what: short(j.what), at: now, state: 'running' })
  }
  return isChanged ? { ...o, jobs: jobs.slice(-JOBS) } : t
}

type Kit = { T: (text: string, p?: Record<string, unknown>) => any; col: (children: any[], p?: Record<string, unknown>) => any; c: { faint: string; soft: string; slow: string } }

/** The lines of one open card. `isGone`: the session says nothing any more, so nobody knows how its jobs stand. */
export function trailLines(t: Trail | undefined, isGone: boolean): { text: string; isHead?: boolean; isBad?: boolean }[] {
  if (!t) return []
  const out: { text: string; isHead?: boolean; isBad?: boolean }[] = []
  if (t.files.length) out.push({ text: `Files changed: ${t.files.length + (t.more ?? 0)}`, isHead: true }, ...[...t.files].reverse().map(f => ({ text: f })))
  if (t.cmds.length) out.push({ text: 'Last commands', isHead: true }, ...[...t.cmds].reverse().map(c => ({ text: c.isBad ? `Failed: ${c.what}` : c.what, isBad: c.isBad })))
  if (t.jobs.length) out.push({ text: 'Background jobs', isHead: true }, ...[...t.jobs].reverse().map(j => ({ text: `${j.state === 'running' ? (isGone ? 'State not known' : 'Running') : j.state === 'stopped' ? 'Stopped' : 'Ended'}: ${j.what}` })))
  return out
}
export const trailBox = safe(trailBoxOf)
function trailBoxOf(k: Kit, id: string, t: Trail | undefined, isGone: boolean) {
  const lines = trailLines(t, isGone)
  if (!lines.length) return undefined
  return k.col(lines.map(l => k.T(l.text, { size: 'caption', color: l.isBad ? k.c.slow : l.isHead ? k.c.soft : k.c.faint, ...(l.isHead ? { weight: 'semibold' } : {}) })), { key: `trail-${id}` })
}
