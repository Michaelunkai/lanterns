// The ledger: every message you type in a session, and every demand you add in the panel, word for word, in a file no
// summary can shorten. A handoff is written from it and checked against it, not from the session's memory.
// The file's format is shared with the owner's handoff command, which adds what was typed before the ledger began.
import type { Step } from './estimate'

/** What the handoff's own check found, as the card shows it. `none`: it ended without one. */
export type Sum = { is: 'none' } | { is: 'pass' | 'fail'; entries: number; steps: number; open: number; missing: number[]; isSaved: boolean; at?: number; lost?: number; stateless?: number[]; added?: string[] }
export type Item = { at: number; kind: string; text: string }

const HEAD = '# Ledger: every message the user typed, word for word. Entries are only added, never changed or removed.'
export const isSession = (id: string) => /^[\w-]{1,120}$/.test(id)
export const ledgerPath = (root: string, id: string) => `${root}/lanterns/ledger/${id}.md`

// ---- what counts as yours ----

/** Where a prompt came from that nobody typed. What is not known to be one of these is kept: too much is better than one demand lost. */
const OTHERS = /^(?:plugin|peer|peer-send-message|task-notification|scheduled-trigger|projects-relay|coordinator|observer|observer-activity|auto-continuation)$/
/** Commands that only turn a knob of the app, and the handoff commands themselves when no words came with them. */
const KNOBS = /^\/(?:model|effort|fast|compact|clear|reload-plugins|lanterns|config|status|cost|usage|context|resume|rename|permissions|mcp|plugins?|hooks|login|logout|exit|quit|help|doctor|memory|theme|vim|ide|agents|add-dir|export|copy)\b/i
const HAND = /^\/(?:[\w-]+:)?(?:handoff|alloff|handall)\s*$/i
/** What the app writes over a brief that one session gives another, and the brief of a handoff: its demands are in the ledger it names. */
const STARTED = /^Background \(from the session that started this one\):/
const BRIEF = /^(?:Background \(from the session that started this one\):[\s\S]*?\n\s*Task:\s*\n\s*)?Continue the handed-off work "/
/** The words of a prompt without what the app put around them, or nothing when none of it is yours. */
export function wordsOf(e: { text?: unknown; isMeta?: unknown; origin?: { kind?: string } }): string {
  if (e.isMeta || OTHERS.test(e.origin?.kind ?? '')) return ''
  let t = String(e.text ?? '').replace(/\r\n?/g, '\n').replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim()
  const name = /^\s*<command-/.test(t) ? /<command-name>\s*\/?([^<]+?)\s*<\/command-name>/.exec(t) : null
  if (name) t = `/${name[1]} ${/<command-args>([\s\S]*?)<\/command-args>/.exec(t)?.[1] ?? ''}`.trim()
  if (/^(?:<local-command-|<task-notification>|<bash-|<side-sessions-event|<cross-session-message|\[Request interrupted)/.test(t)) return ''
  // The mod's own messages, should one come back without its origin.
  if (/\(lanterns-[\w]+\)/.test(t.slice(0, 200)) || BRIEF.test(t)) return ''
  return t.startsWith('/') && (KNOBS.test(t) || HAND.test(t)) ? '' : t
}
/** The ledger a session's brief tells it to carry on, on a line of its own. */
export const carriedIn = (text: unknown): string | undefined => /^LEDGER:[ \t]*`?([^\n`|]+?\.ledger\.md)`?[ \t]*(?:\|[^\n]*)?$/m.exec(String(text ?? ''))?.[1]?.replace(/\\/g, '/')

/** The brief a hand-off's session is started with, when its prompt only names the file: the ledger stands in there. */
export const briefIn = (text: unknown): string | undefined => {
  const t = String(text ?? '')
  return BRIEF.test(t) ? /brief is the file `([^`\n]+\.brief\.md)`/.exec(t)?.[1]?.replace(/\\/g, '/') : undefined
}

// ---- the file ----

/** Lines of a message begin with "> ", so nothing in a message can pass for an entry. */
export function countIn(text: string): { last: number; n: number; from: string[] } {
  let last = 0, n = 0, before = 0
  const from: string[] = []
  for (const line of text.split('\n')) {
    const h = /^## (\d+) \| \S+ \| /.exec(line)
    if (h) { n++; last = Math.max(last, Number(h[1])) }
    const c = /^CONTINUES:[ \t]*(.+?)(?:[ \t]+\(entries 1 to (\d+)\))?[ \t]*$/.exec(line)
    if (c) { from.push(c[1]!); before = Math.max(before, Number(c[2] ?? 0)) }
  }
  return { last: Math.max(last, before), n: n + before, from }
}
/** What is added to the file for one message. */
export function entryFor(old: string, id: string, x: Item): string {
  const start = old === '' ? `${HEAD}\nSESSION: ${id}\n` : ''
  return `${start}\n## ${countIn(old).last + 1} | ${new Date(x.at).toISOString()} | ${x.kind}\n${x.text.replace(/\r\n?/g, '\n').split('\n').map(l => '> ' + l).join('\n')}\n`
}
/** What is added to the file of a session that goes on where another one handed off. */
export function carryFor(old: string, id: string, path: string, count: number): string {
  if (countIn(old).from.includes(path)) return ''
  return `${old === '' ? `${HEAD}\nSESSION: ${id}\n` : '\n'}CONTINUES: ${path} (entries 1 to ${count})\n`
}

let turn: Promise<unknown> = Promise.resolve()
/** Adds to the end, one after the other. Another panel may add at the same moment: it is written only on top of what was read. */
function add($: any, path: string, piece: (old: string) => string): Promise<boolean> {
  // One write that never comes back (its copy of the mod was replaced) must not hold up every later one: a write
  // only lands on what was read, so going ahead loses nothing.
  const mine = Promise.race([turn, Promise.resolve($.clock.sleep(5000)).catch(() => undefined)]).then(async () => {
    for (let i = 0; i < 12; i++) {
      if (i > 0) await $.clock.sleep(40 * i)
      const v = await $.fs.stat(path).then((s: any) => s.version as number, (err: unknown) => (/ENOENT|no such file|missing/i.test(String(err)) ? 0 : undefined))
      if (v === undefined) continue
      const old = v === 0 ? '' : await $.fs.read(path).then(String, () => undefined)
      if (old === undefined || (v !== 0 && (await $.fs.stat(path).then((s: any) => s.version, () => undefined)) !== v)) continue
      const more = piece(old)
      if (more === '') return true
      const r = await $.fs.write(path, old + more, { ifVersion: v }).catch(() => undefined)
      if (r?.isSet === true) return true
    }
    return false
  })
  turn = mine.catch(() => undefined)
  return mine
}
/** One message, word for word, at the end of a session's ledger. */
export async function noteWords($: any, root: string, id: string, x: Item): Promise<boolean> {
  if (root === '' || !isSession(id) || x.text.trim() === '') return false
  return add($, ledgerPath(root, id), old => entryFor(old, id, x))
}
/** The session goes on with an older ledger: its entries stay demands here. */
export async function carryOn($: any, root: string, id: string, path: string): Promise<boolean> {
  if (root === '' || !isSession(id)) return false
  const old = await $.fs.read(path).then(String, () => '')
  if (old === '') return false
  return add($, ledgerPath(root, id), mine => carryFor(mine, id, path, countIn(old).n))
}
/** A prompt as it was submitted: a ledger it hands on, then the words that are yours. */
export async function hearPrompt($: any, root: string, id: string, e: any, at: number): Promise<void> {
  const brief = briefIn(e.text)
  const from = carriedIn(e.text) ?? (brief === undefined ? undefined : carriedIn(await $.fs.read(brief).then(String, () => '')))
  if (from !== undefined) await carryOn($, root, id, from)
  const text = wordsOf(e)
  const n = Array.isArray(e.attachments) ? e.attachments.length : 0
  const kind = STARTED.test(text) ? 'brief the session was started with' : 'typed'
  if (text !== '') await noteWords($, root, id, { at, kind: n > 0 ? `${kind}, ${n} ${n === 1 ? 'attachment' : 'attachments'}` : kind, text })
}

// ---- the handoff ----

const MARK: Record<Step['status'], string> = { todo: ' ', now: '~', done: 'x', skip: '-' }
export const stepsText = (steps: Step[]) => `# Step list of the session, with its ticks\n${steps.map(s => `- [${MARK[s.status]}] ${s.text}`).join('\n')}\n`
/** One line for the session that hands off: where everything you asked stands. */
export const ledgerWord = (path: string, n: number, steps: string | undefined) =>
  `${n > 0 ? `Your ledger of everything the user asked is ${path}, ${n} ${n === 1 ? 'entry' : 'entries'}${steps ? `; your full step list is ${steps}` : ''}. The handoff must carry every entry.` : steps ? `Your full step list is ${steps}.` : ''} What the user typed before the ledger began stands in this session's transcript: add it from there, never from memory.`.trim()
/** The same, looked up. A session that keeps its list in a tool gets it written down here, before the handoff's own list takes its place. */
export async function ledgerNote($: any, root: string, id: string, all: Step[] | undefined): Promise<string> {
  // The hand-off's own three items are not the session's steps: on a second hand-off the list written before stays.
  const steps = all?.filter(s => !/\(GATE [123]\)/.test(s.text))
  if (root === '' || !isSession(id)) return ''
  const path = ledgerPath(root, id)
  const n = countIn(await $.fs.read(path).then(String, () => '')).n
  let list: string | undefined = `${root}/lanterns/steps/${id}.md`
  const isList = async (f: string) => /^\s*(?:[-*+]|\d+[.)])\s*\[[ xX~>\/-]\]/m.test(await $.fs.read(f).then(String, () => ''))
  if (!(await isList(list))) {
    list = undefined
    const own = `${root}/lanterns/ledger/${id}.steps.md`
    if (steps && steps.length > 0) list = await $.fs.write(own, stepsText(steps)).then(() => own, () => undefined)
    else if (await isList(own)) list = own
  }
  return ledgerWord(path, n, list)
}
/** The first line of every message of yours in a session's ledger that is newer than `at`. */
export function newerThan(text: string, at: number): string[] {
  return text.split(/\n(?=## \d+ \| )/).flatMap(part => {
    const h = /^## \d+ \| (\S+) \| (.+)/.exec(part)
    const first = /^> ?(.*\S.*)$/m.exec(part)?.[1]
    return h && first && Date.parse(h[1]!) > at && h[2] !== 'withdrawn' ? [first] : []
  })
}
/** What the save's own check wrote down for this session, if it is of this handoff and not of an earlier one. */
export async function sumOf($: any, root: string, id: string, since: number): Promise<Sum> {
  try {
    const j = JSON.parse(String(await $.fs.read(`${root}/lanterns/ledger/${id}.check.json`)))
    if (!(Number(j.at) >= since) || typeof j.pass !== 'boolean') return { is: 'none' }
    return { is: j.pass ? 'pass' : 'fail', entries: Number(j.entries) || 0, steps: Number(j.steps) || 0, open: Number(j.open) || 0, missing: (Array.isArray(j.missing) ? j.missing : []).map(Number).slice(0, 50), isSaved: j.saved === true, at: Number(j.at), lost: Number(j.lost) || 0, stateless: (Array.isArray(j.stateless) ? j.stateless : []).map(Number).slice(0, 50), added: newerThan(await $.fs.read(ledgerPath(root, id)).then(String, () => ''), Number(j.at)).slice(0, 50) }
  } catch {
    return { is: 'none' }
  }
}
/** When you last wrote to this session, in it or on its card, by its ledger. */
export async function lastWordAt($: any, root: string, id: string): Promise<number> {
  if (root === '' || !isSession(id)) return 0
  const text = String(await $.fs.read(ledgerPath(root, id)).catch(() => ''))
  return Math.max(0, ...[...text.matchAll(/^## \d+ \| (\S+) \| (?:typed|panel)(?!.*earlier session)/gm)].map(m => Date.parse(m[1]!) || 0))
}
const ASKED = /hand[\s-]?off|all[\s-]?off/i
/** Whether a hand-off of this session was saved after `since` because you asked for one, by whatever way it was carried out. */
export async function hasHandedOff($: any, root: string, id: string, since: number): Promise<boolean> {
  if (root === '' || !isSession(id)) return false
  try {
    const j = JSON.parse(String(await $.fs.read(`${root}/lanterns/ledger/${id}.check.json`)))
    const at = Number(j.savedAt ?? j.at)
    if (j.saved !== true || j.sid !== id || !(at > since) || (await lastWordAt($, root, id)) > at) return false
    // One that the session made on its own account is no reason to stop.
    return String(await $.fs.read(ledgerPath(root, id))).split(/\n(?=## \d+ \| )/).some(part => {
      const h = /^## \d+ \| (\S+) \| (.+)/.exec(part)
      const t = h ? Date.parse(h[1]!) : NaN
      return h !== null && /^(?:typed|panel)/.test(h[2]!) && !/earlier session/.test(h[2]!) && t <= at && at - t < 1_800_000 && ASKED.test(part)
    })
  } catch {
    return false
  }
}
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const numbers = (l: number[]) => `${l.slice(0, 8).join(', ')}${l.length > 8 ? ' and more' : ''}`
/** What came after the check is named: the check cannot have seen it. */
const after = (l: string[]) => (l.length === 0 ? '' : `. Added after the check, not in it: ${l.slice(0, 3).map(t => `“${t.length > 60 ? t.slice(0, 60) + '…' : t}”`).join(', ')}${l.length > 3 ? ` and ${l.length - 3} more` : ''}`)
/** The card's line after a handoff. `since`: demands on the card, which may have been added after it. */
export function sumLine(s: Sum | undefined, since: string[] = []): string | undefined {
  if (!s) return undefined
  if (s.is === 'none') return 'Handed off, but not checked against your messages'
  const more = after([...new Set([...(s.added ?? []), ...since.map(t => t.split('\n').find(l => l.trim() !== '') ?? '')])])
  if (s.is === 'fail') {
    const gaps = [
      s.missing.length > 0 && `${s.missing.length} of your ${many(s.entries, 'message')}: ${numbers(s.missing)}`,
      (s.lost ?? 0) > 0 && many(s.lost!, 'open step'),
    ].filter(Boolean)
    if (gaps.length > 0) return `The handoff misses ${gaps.join(' and ')}${more}`
    if ((s.stateless?.length ?? 0) > 0) return `The handoff gives no state for your messages ${numbers(s.stateless!)}${more}`
    return `The handoff did not pass its check. Open it.${more}`
  }
  if (!s.isSaved) return `The handoff holds all ${many(s.entries, 'message')} but was not saved. Open it.${more}`
  return `Saved with all ${many(s.entries, 'message')} and ${many(s.steps, 'step')}${more || ', none missing'}`
}
