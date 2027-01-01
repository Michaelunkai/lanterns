// Numbers and tool calls in plain words.
const MIN = 60_000

export function span(ms: number): string {
  const m = ms / MIN
  if (m < 0.75) return 'under 1 min'
  if (m < 90) return `${Math.round(m)} min`
  const h = Math.floor(Math.round(m / 5) * 5 / 60)
  const r = Math.round(m / 5) * 5 - h * 60
  return r === 0 ? `${h} h` : `${h} h ${r} min`
}
/** Whole minutes left, as a clock counts them: ten becomes nine after exactly one minute. 1 also stands for less. */
export const count = (ms: number): number => Math.max(1, Math.ceil(ms / MIN - 1e-6))
/** Time left, as shown on a card. */
export function left(ms: number): string {
  const m = count(ms)
  if (ms < MIN - 1) return 'under 1 min'
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`
}
/** The same in a few letters. */
export function brief(ms: number): string {
  const m = count(ms)
  if (ms < MIN - 1) return '<1m'
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? `${m % 60}m` : ''}`
}
/** A running count for what is happening now. */
export function ticking(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}
export function clock(t: number): string {
  const d = new Date(t)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
/** A time to come: on another day it says which, for 15:04 alone would be taken for today. */
export function clockBy(t: number, now: number): string {
  const d = new Date(t), n = new Date(now)
  if (d.toDateString() === n.toDateString()) return clock(t)
  return `${t - now < 6 * 86_400_000 ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()] : `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]} ${d.getDate()}`} ${clock(t)}`
}
const base = (p: unknown) => String(p ?? '').split(/[\\/]/).filter(Boolean).pop() ?? ''
const cut = (t: string, n = 48) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t)

export function doing(tool: string, a: Record<string, unknown>): string {
  switch (tool) {
    case 'Bash':
    case 'PowerShell':
      return cut(String(a.description ?? '') || `Running ${String(a.command ?? '').split('\n')[0]}`)
    case 'Read':
      return `Reading ${base(a.file_path)}`
    case 'Write':
      return `Writing ${base(a.file_path)}`
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return `Editing ${base(a.file_path ?? a.notebook_path)}`
    case 'Grep':
    case 'Glob':
      return cut(`Searching for ${String(a.pattern ?? '')}`)
    case 'WebFetch':
    case 'WebSearch':
      return cut(tool === 'WebSearch' ? `Searching the web: ${String(a.query ?? '')}` : 'Reading a web page')
    case 'Agent':
    case 'Task':
      return cut(`Helper: ${String(a.description ?? 'working')}`)
    default: {
      const name = tool.startsWith('mcp__') ? tool.split('__').slice(1).join(': ').replace(/_/g, ' ') : tool
      // What it was asked, in the call's own words: "Using a shell tool: run" five times in a row tells nothing.
      const cmds = Array.isArray(a.cmds) ? a.cmds.join(' ; ') : undefined
      const more = [a.description, a.cmd, a.command, cmds, a.query, a.summary, a.message, a.title, a.url, a.file_path, a.path, a.pattern].find(x => typeof x === 'string' && x.trim() !== '') as string | undefined
      return more ? cut(`${name}: ${more.trim().split('\n')[0]}`, 90) : cut(`Using ${name}`)
    }
  }
}
export function modelName(id: string | undefined): string {
  const m = /(opus|sonnet|haiku|fable)-?(\d+)?-?(\d{1,2})?(?!\d)/i.exec(id ?? '')
  if (!m) return ''
  return m[1]![0]!.toUpperCase() + m[1]!.slice(1) + (m[2] ? ` ${m[2]}${m[3] ? '.' + m[3] : ''}` : '')
}
