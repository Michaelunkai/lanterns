// The words of a reply while it is still being written, for its card.
export type Stream = { text: string; kind: string; tool: string; size: number; shown: number }
export const newStream = (): Stream => ({ text: '', kind: '', tool: '', size: 0, shown: 0 })
/** Takes one piece of the reply. Gives the words to show when enough has changed to be worth drawing, else ''. */
export function streamed(s: Stream, c: any): string {
  if (c?.kind === 'text' || c?.kind === 'thinking') {
    const isNew = s.kind !== c.kind
    if (isNew) { s.kind = c.kind; s.text = ''; s.size = 0; s.shown = 0 }
    s.text = (s.text + String(c.text ?? '')).slice(-600)
    s.size += String(c.text ?? '').length
  } else if (c?.kind === 'tool') {
    s.kind = 'tool'; s.tool = String(c.name ?? 'a tool'); s.size = 0; s.shown = -1000
  } else if (c?.kind === 'input' && s.kind === 'tool') {
    s.size += String(c.json ?? '').length
  } else return ''
  if (s.shown > 0 ? s.size - s.shown < 60 : s.shown === 0 && s.size === 0) return ''
  s.shown = Math.max(1, s.size)
  if (s.kind === 'tool') return `Writing the call of ${s.tool.replace(/^mcp__/, '').replace(/__/g, ': ')}: ${s.size} characters so far`
  const t = s.text.trim()
  return t === '' ? '' : s.kind === 'thinking' ? `Thinking: ${t}` : t
}
