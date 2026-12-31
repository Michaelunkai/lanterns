// What you can do to sessions from the panel beyond Pause, Resume and Archive: plain data and plain functions.
// moverun.ts carries a press out, moveview.ts draws the buttons.
import type { Beat } from './beat'
import type { Demand } from './demand'
import type { Step } from './estimate'
import type { Mood } from './figures'

const MIN = 60_000

// ---- which cards, and in what order ----

export type Show = 'every' | 'need' | 'work' | 'held'
export type Sort = 'start' | 'left' | 'name' | 'own'
/** Your choice, kept in the store for every panel. `order`: your own order, by session. */
export type View = { show: Show; sort: Sort; order: string[] }
export const VIEW: View = { show: 'every', sort: 'start', order: [] }
export const SHOWS: [Show, string][] = [['every', 'All'], ['need', 'Need you'], ['work', 'Working'], ['held', 'Paused']]
export const SORTS: [Sort, string][] = [['start', 'Usual order'], ['left', 'Time left'], ['name', 'Name'], ['own', 'My order']]
/** Whatever stands in the store, as a choice that can be drawn. */
export function viewIn(v: any): View {
  return {
    show: SHOWS.some(([k]) => k === v?.show) ? v.show : 'every', sort: SORTS.some(([k]) => k === v?.sort) ? v.sort : 'start',
    order: Array.isArray(v?.order) ? v.order.filter((x: unknown) => typeof x === 'string').slice(0, 300) : [],
  }
}
export type Card = { b: Beat; mood: Mood; time?: { total: number } }
export const isShown = (mood: Mood, show: Show) => show === 'every' || mood === 'ask' || (show === 'work' ? mood === 'work' || mood === 'plain' : show === 'held' && mood === 'hold')
/** The ranks by time left, and what they were made for. */
export type Ranks = { of: string; rank: Map<string, number> }
export const ranks = (): Ranks => ({ of: '', rank: new Map() })

/**
 * The cards in your order. One that needs you always stands first and is never filtered away. By time left they change
 * places only when a session comes, goes or changes state: a card must not slip away under the pointer as minutes run.
 */
export function arrange<C extends Card>(list: C[], v: View, r: Ranks, pinned: (b: Beat) => boolean = () => false): { cards: C[]; hidden: number } {
  if (v.sort === 'left') {
    const of = list.map(s => `${s.b.id}:${s.mood}:${s.time ? 1 : 0}`).sort().join('|')
    if (r.of !== of) {
      r.of = of
      r.rank = new Map([...list].sort((a, b) => (a.time?.total ?? Infinity) - (b.time?.total ?? Infinity) || 0).map((s, i) => [s.b.id, i]))
    }
  } else r.of = ''
  const at = new Map(list.map((s, i) => [s.b.id, i]))
  const own = new Map(v.order.map((id, i) => [id, i]))
  const place = (s: C) => (v.sort === 'left' ? r.rank.get(s.b.id) ?? 0 : v.sort === 'own' ? own.get(s.b.id) ?? 1000 + at.get(s.b.id)! : at.get(s.b.id)!)
  const cards = list.filter(s => isShown(s.mood, v.show)).sort((x, y) =>
    Number(y.mood === 'ask') - Number(x.mood === 'ask') || Number(pinned(y.b)) - Number(pinned(x.b))
    || (v.sort === 'name' ? x.b.title.localeCompare(y.b.title, 'en', { numeric: true }) : 0) || place(x) - place(y))
  return { cards, hidden: list.length - cards.length }
}
/** One card a place up or down among those shown. Undefined where it stands at the end already. */
export function shifted(ids: string[], id: string, by: -1 | 1): string[] | undefined {
  const i = ids.indexOf(id), k = i + by
  if (i < 0 || k < 0 || k >= ids.length) return undefined
  const out = [...ids]
  out[i] = ids[k]!
  out[k] = id
  return out
}

// ---- a session in trouble ----

export type Trouble = { why: string; fix: 'again' | 'unstick' | 'ask'; label: string }
/** A reply that has shown no sign of life for this long, with no tool running, hangs. Where going on is switched on it is ended by itself after 15. */
const SILENT = 10 * MIN
/** Why a working session gets nowhere, read from what it did, and the one press that helps. Undefined: nothing seems wrong. */
export function troubleOf(b: Beat, now: number): Trouble | undefined {
  if (b.state !== 'work' || b.hold || now - b.at > 75_000) return undefined
  const list = b.acts?.list ?? []
  const over = list.filter(a => a.ms !== undefined)
  const isRunning = list.length > 0 && list[list.length - 1]!.ms === undefined
  let bad = 0
  while (bad < over.length && over[over.length - 1 - bad]!.isNo) bad++
  if (bad >= 3) return { why: `Its last ${bad} actions did not work, the latest: ${over[over.length - 1]!.what}`, fix: 'again', label: 'Restart the step' }
  // The same action over and over is often good work, such as one file changed in many places. It is a circle only when it keeps failing.
  const late = over.slice(-8)
  for (const what of new Set(late.filter(a => a.isNo).map(a => a.what))) {
    const same = late.filter(a => a.what === what), no = same.filter(a => a.isNo).length
    if (no >= 3) return { why: `It goes in circles: ${what} did not work ${no} of ${same.length} times`, fix: 'again', label: 'Restart the step' }
  }
  if (!isRunning && b.ver !== undefined && now - b.moved > SILENT) return { why: `Nothing has come from it for ${Math.floor((now - b.moved) / MIN)} minutes`, fix: 'unstick', label: 'Stop and restart the step' }
  const step = b.steps.find(s => s.status === 'now' && !s.isGuess)
  const ran = step?.a === undefined ? 0 : b.ms + (b.since === undefined ? 0 : now - b.since) - step.a
  if (step && ran > Math.max(45 * MIN, 4 * (step.h ?? 0))) return { why: `This step has run for ${Math.floor(ran / MIN)} minutes${step.h ? `, and it was to take ${Math.round(step.h / MIN)}` : ''}`, fix: 'ask', label: 'Ask what blocks it' }
  return undefined
}

// ---- what a session is told ----

const named = (s: { text: string }) => `"${s.text.replace(/\s+/g, ' ').slice(0, 160)}"`
export const skipText = (s: { text: string }) => `Skip the step ${named(s)}. Mark it as dropped in your step list and go on with the next one.`
export const unskipText = (s: { text: string }) => `Do the step ${named(s)} after all. I took back that you should skip it.`
export const redoText = (s: { text: string }, isStuck = false) => `Do the step ${named(s)} again from its start. ${isStuck ? 'It got nowhere the way you did it, so take another way. ' : ''}Check first what it already changed, and mark it as under way in your step list.`
export const blockText = (s: { text: string }) => `The step ${named(s)} takes very long. Say in one line what blocks it, split what is left of it into small steps in your list, and go on.`
/** A step as it is known apart from others: a new list is never hit by an old press. */
export const stepKey = (s: Pick<Step, 'id' | 'text'>) => `${s.id}|${s.text.slice(0, 48)}`
/** The steps with what you skipped marked at once, before the session has read of it. */
export function withSkips(b: Beat, list: Demand[] | undefined): Beat {
  const off = new Set<string>()
  for (const d of list ?? []) if (d.state !== 'failed') { if (d.skip) off.add(d.skip); if (d.unskip) off.delete(d.unskip) }
  return off.size === 0 ? b : { ...b, steps: b.steps.map(s => (s.status !== 'done' && off.has(stepKey(s)) ? { ...s, status: 'skip' as const } : s)) }
}
/** The step the buttons act on: the one you chose, else the one under way, else the next, else the last. */
export const aimed = (b: Beat, key: string | undefined): Step | undefined => {
  const l = b.steps.filter(s => s.status !== 'skip')
  return b.steps.find(s => key !== undefined && stepKey(s) === key) ?? l.find(s => s.status === 'now') ?? l.find(s => s.status === 'todo') ?? l[l.length - 1]
}

// ---- new sessions ----

/**
 * The app starts a session only in a reply that you began. So your task goes into the message box as this request,
 * and it is your sending it that starts the session.
 */
export const startText = (task: string) => `Start a new session for the task below, as I ask you here, and then go on with your own work. Set no model, effort, folder or permission mode unless the task names one. Give it the task in exactly these words:\n\n${task.trim()}`
export const savedText = (name: string) => `Start one new session from my saved handoff "${name.trim()}", as I ask you here. Read my /handall command (the file skills/handall/SKILL.md in my Claude folder) and do exactly what it says with the argument: only ${name.trim()}. So the session gets its ready brief, its model, its exact name and its pin, and stands by itself, not under this one. Then go on with your own work.`
/** Why the message box did not take the text, in plain words. */
export const refusedWhy = (r: string | undefined) =>
  r === 'dialog' ? 'a question is open in this session, so answer it first' : r === 'no_composer' ? 'this session has no message box on screen' : r === 'unanswered' ? 'the app did not say whether it took the text, so look in the message box' : 'the app did not take the text'

// ---- its last answer ----

/** The last thing it wrote to you, whole, from the end of its own file. */
export function lastAnswerIn(text: string): string | undefined {
  const lines = text.split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i]!.includes('"assistant"')) continue
    try {
      const x = JSON.parse(lines[i]!)
      if (x?.type !== 'assistant' || x.isSidechain === true || !Array.isArray(x.message?.content)) continue
      const said = x.message.content.filter((c: any) => c?.type === 'text' && typeof c.text === 'string').map((c: any) => c.text).join('\n').trim()
      if (said !== '') return said
    } catch {
      // the first line of a part read from the middle
    }
  }
  return undefined
}

// ---- what a press does ----

export type Move =
  | { do: 'more'; id: string } | { do: 'aim'; id: string; step: string }
  | { do: 'skip' | 'redo'; b: Beat; step: Step } | { do: 'fix'; b: Beat; trouble: Trouble }
  | { do: 'stop' | 'copy'; b: Beat }
  | { do: 'rename' | 'section'; b: Beat; text: string } | { do: 'pin'; b: Beat; isOn: boolean }
  | { do: 'shift'; b: Beat; by: -1 | 1; ids: string[] }
  | { do: 'show'; show: Show } | { do: 'sort'; sort: Sort }
  | { do: 'box'; box: '' | 'many' | 'start' } | { do: 'tick'; ids: string[] } | { do: 'tell'; list: Beat[]; text: string }
  | { do: 'start'; text: string } | { do: 'saved'; text: string } | { do: 'copy-kept' }
  | { do: 'undo'; at: string }
/** What a press did or why it did not, on the card it belongs to. `''` is the place at the top. */
export type Said = { text: string; isBad?: boolean; at: number; back?: () => Promise<string>; kept?: string }
/** What of all this the panel draws. */
export type Moves = {
  view: View; ranks: Ranks; more: string; box: '' | 'many' | 'start'; ticked: Set<string>; aim: Map<string, string>
  said: Map<string, Said>; isPinned: (b: Beat) => boolean; saved: string[]
  /** Counts what was typed and sent: a field with a new number is empty again. */
  n: number
}
/** How long a word on a card stays: longer while it can be undone. */
export const isFresh = (s: Said, now: number) => now - s.at < (s.kept !== undefined ? 600_000 : s.back || s.isBad ? 60_000 : 15_000)
