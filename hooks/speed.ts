// What a session is told so no time is lost: the rules once, and a word beside a result when it is about to wait
// idle or to repeat itself. Nothing is refused and nothing is run for it.

export const SPEED = `Work as fast as possible and never sit idle: while a step, test or build runs, work every other open step that does not need its result, and run anything longer than a minute in the background. Send independent reads and commands together in one message. Do not repeat a read, search or test when nothing has changed since. With three or more open steps that do not depend on each other, hand some to sub-agents on the cheapest model that is good enough. Mark as under way only the step you are really on; a standing order that is ticked at the very end goes last in the list and is never the one under way. Tick each step the moment it ends, one at a time: ticks made in bunches make the user's time estimate wrong.`

export type Heed = { seen: Map<string, number>; edits: number; told: Set<string>; waits: number; long: number }
export const newHeed = (): Heed => ({ seen: new Map(), edits: 0, told: new Set(), waits: 0, long: 0 })
/** A command of this length in the foreground holds the whole session up. */
export const LONG = 60_000
/** How long a call held the session while it did nothing else: a wait, or a long command in the foreground. */
export const heldUp = (tool: string, input: Shell, ms: number) =>
  SHELL.test(tool) && !input.run_in_background && (ms >= LONG || WAITS.test(commandOf(input))) ? ms : 0

type Shell = { command?: unknown; cmds?: unknown; run_in_background?: unknown }
// Shell calls may come through a server of the user's own, one command or several at once.
const SHELL = /^(Bash|PowerShell)$/
// What is written to a file (a here-document) is text, not something that runs now.
const commandOf = (i: Shell) => (typeof i.command === 'string' ? i.command : Array.isArray(i.cmds) ? i.cmds.join('\n') : '').replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2(?=\s|$)/g, '$3')
// Also a sleep on its own line or in a loop, and a loop that looks for an end between short sleeps ("for ...; do sleep 30").
export const WAITS = /(^|[;&|\n]\s*|\b(?:do|then)\s+)(sleep\s+\d{2,}|Start-Sleep\s+(-s(econds)?\s+)?\d{2,})|\buntil\b[\s\S]*\bsleep\b|\bwhile\b[\s\S]*\bsleep\b|\bfor\b(?=[\s\S]*\bbreak\b)[\s\S]*\bsleep\b/i
const EDITS = /^(Write|Edit|NotebookEdit)$/

/** One word to add beside this call's result, or nothing. `open`: steps not yet done besides the one under way. */
export function heed(h: Heed, tool: string, input: Shell & { file_path?: unknown; offset?: unknown; limit?: unknown; pattern?: unknown; path?: unknown }, open: number, ms = 0): string | undefined {
  if (EDITS.test(tool)) h.edits++
  const command = commandOf(input)
  const once = (key: string, text: string) => (h.told.has(key) ? undefined : (h.told.add(key), 'From the Lanterns panel: ' + text))
  // One that came back at once did not wait: it was refused, or what it looked for was there.
  if (command && !input.run_in_background && open > 0 && WAITS.test(command) && !(ms > 0 && ms < 5000))
    // Said again at every fifth one: a session that polls forgets the first word.
    return h.waits++ % 5 === 0 ? `From the Lanterns panel: that call only waited. ${open} other ${open === 1 ? 'step is' : 'steps are'} open: run long jobs in the background and work those meanwhile.` : undefined
  if (command && !input.run_in_background && open > 0 && ms >= LONG && h.long++ % 3 === 0)
    return `From the Lanterns panel: that command held this session for ${Math.round(ms / 60_000)} min with ${open} ${open === 1 ? 'step' : 'steps'} open. Start commands like it in the background and work those meanwhile.`
  const key = command ? `${tool}:${command}` : tool === 'Read' || tool === 'Grep' ? `${tool}:${JSON.stringify([input.file_path, input.path, input.pattern, input.offset, input.limit])}` : ''
  if (!key) return undefined
  const before = h.seen.get(key)
  h.seen.set(key, h.edits)
  if (h.seen.size > 300) h.seen.delete(h.seen.keys().next().value!)
  // A command may well give another answer a second time, so only the third unchanged run is worth a word.
  const n = h.seen.get('#' + key + h.edits) ?? 0
  h.seen.set('#' + key + h.edits, n + 1)
  if (h.edits > 0 && before === h.edits && n >= 2) return once('again', 'the same call has now run three times with no file changed in between. Use the result you have, or change something first.')
  return undefined
}
