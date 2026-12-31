// Numbers and tool calls in plain words.
import type { Range } from './estimate'
const MIN = 60_000

export function span(ms: number): string {
  const m = ms / MIN
  if (m < 0.75) return 'under 1 min'
  if (m < 90) return `${Math.round(m)} min`
  const h = Math.floor(Math.round(m / 5) * 5 / 60)
  const r = Math.round(m / 5) * 5 - h * 60
  return r === 0 ? `${h} h` : `${h} h ${r} min`
}
/** About how long, as shown on a card. */
export const about = (ms: number): string => (ms / MIN < 0.75 ? 'under 1 min' : '~' + span(ms))
export function range(r: Range): string {
  const lo = Math.max(1, Math.round(r.lo / MIN))
  const hi = Math.max(lo, Math.round(r.hi / MIN))
  if (hi <= 1) return 'about a minute'
  if (hi < 90) return lo === hi ? `${lo} min` : `${lo} to ${hi} min`
  const h = (m: number) => (m < 60 ? `${m} min` : `${(m / 60).toFixed(m < 600 ? 1 : 0).replace(/\.0$/, '')} h`)
  return `${h(lo)} to ${h(hi)}`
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
    default:
      return tool.startsWith('mcp__') ? cut(`Using ${tool.split('__').slice(1).join(': ').replace(/_/g, ' ')}`) : `Using ${tool}`
  }
}
export function modelName(id: string | undefined): string {
  const m = /(opus|sonnet|haiku|fable)-?(\d+)?-?(\d{1,2})?(?!\d)/i.exec(id ?? '')
  if (!m) return ''
  return m[1]![0]!.toUpperCase() + m[1]!.slice(1) + (m[2] ? ` ${m[2]}${m[3] ? '.' + m[3] : ''}` : '')
}
