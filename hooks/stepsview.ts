// Steps, however many there are: which one is under way, the strip with one mark for each, the groups they fall
// into, and the few of them to draw around the one under way. Plain functions.
import type { Look } from './figures'
import type { Step } from './estimate'

export type Mark = 'done' | 'now' | 'todo'
type S = Pick<Step, 'id' | 'text' | 'status'>
export type Where = { /** The place of the step under way, from 1. */ n: number; of: number; done: number; open: number; /** Its name, or what is so instead. */ name: string; /** "Step 7 of 113". */ word: string; isNow: boolean }

const live = <T extends Pick<Step, 'status'>>(steps: T[]) => steps.filter(s => s.status !== 'skip')

/** Where a session stands. There is always an answer, also with no list, with nothing under way and at the end. `added`: steps of what you added. */
export function whereOf(steps: S[], added = 0): Where {
  const list = live(steps), of = list.length + added
  const done = list.filter(s => s.status === 'done').length
  const base = { of, done, open: of - done }
  if (of === 0) return { ...base, n: 0, name: '', word: 'No step list yet', isNow: false }
  const at = list.findIndex(s => s.status === 'now')
  if (at >= 0) return { ...base, n: at + 1, name: list[at]!.text, word: `Step ${at + 1} of ${of}`, isNow: true }
  if (done === of) return { ...base, n: of, name: '', word: of === 1 ? 'Its one step is done' : `All ${of} steps done`, isNow: false }
  const next = list.findIndex(s => s.status === 'todo')
  return { ...base, n: next < 0 ? list.length + 1 : next + 1, name: next < 0 ? 'what you added' : list[next]!.text, word: `Next is step ${next < 0 ? list.length + 1 : next + 1} of ${of}`, isNow: false }
}

/** Beside the time, always: how many steps are achieved, of how many, and how many are left. */
export const tally = (done: number, of: number, isShort = false): string => (of === 0 ? '' : isShort ? `${done}/${of}` : `${done}/${of} · ${done >= of ? 'none' : of - done} left`)

export type Totals = { of: number; done: number; now: number; open: number }
/** All steps of all sessions. The ones under way are not among the open ones, so the three add up. */
export function totalsOf(lists: { steps: Pick<Step, 'status'>[]; added?: number }[]): Totals {
  const t = { of: 0, done: 0, now: 0, open: 0 }
  for (const { steps, added = 0 } of lists) {
    for (const s of live(steps)) { t.of++; if (s.status === 'done') t.done++; else if (s.status === 'now') t.now++; else t.open++ }
    t.of += added
    t.open += added
  }
  return t
}

// ---------- the strip ----------

export type Cell = { from: number; to: number; /** The share of it that is done. */ done: number; isNow: boolean }
/** One cell a step while they fit, else the same number of steps in each, as even as can be. */
export function cellsOf(marks: Mark[], most: number): Cell[] {
  const n = marks.length, k = Math.max(1, Math.min(n, Math.floor(most)))
  if (n === 0) return []
  return Array.from({ length: k }, (_, i) => {
    const from = Math.floor((i * n) / k), to = Math.floor(((i + 1) * n) / k) - 1
    const part = marks.slice(from, to + 1)
    return { from, to, done: part.filter(m => m === 'done').length / part.length, isNow: part.includes('now') }
  })
}
/** The narrowest mark that can still be told from the next one. */
const LEAST = 4
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * The strip of one session: done, under way, open. It always fits its width. With `names` each mark says its step
 * under the pointer. It changes only when a step does, never with the clock.
 */
export function strip(marks: Mark[], color: string, look: Look, width: number, height: number, names?: string[]): string {
  const w = Math.max(40, Math.floor(width))
  const gapFor = (n: number) => (w / n >= 16 ? 3 : w / n >= 8 ? 2 : 1)
  const cells = cellsOf(marks, (w + 1) / (LEAST + 1))
  const n = Math.max(1, cells.length), gap = gapFor(n), each = (w - gap * (n - 1)) / n
  const off = look === 'dark' ? '#FFFFFF' : '#1A1D2B', ring = look === 'dark' ? '#FFFFFF' : '#1A1D2B'
  const r = Math.min(height / 2, each / 2, 5)
  const inset = Math.max(2, Math.round(height * 0.18))
  const body = cells.map((c, i) => {
    const x = i * (each + gap)
    const rect = (y: number, h: number, ww: number, fill: string, more = '') => `<rect x="${x.toFixed(1)}" y="${y}" width="${Math.max(0.5, ww).toFixed(1)}" height="${h}" rx="${r.toFixed(1)}" fill="${fill}"${more}/>`
    // The one under way stands taller than the rest and is bright, so it is found at once, also among 150.
    const art = c.isNow
      ? rect(0, height, each, ring) + (each >= 9 ? [look === 'dark' ? '#10121C' : '#FFFFFF', color].map((fill, k) => `<rect x="${(x + 2).toFixed(1)}" y="2" width="${(each - 4).toFixed(1)}" height="${height - 4}" rx="${Math.max(1, r - 2).toFixed(1)}" fill="${fill}">${k ? '<animate attributeName="opacity" dur="1.7s" repeatCount="indefinite" values="1;.45;1"/>' : ''}</rect>`).join('') : '')
      : rect(inset, height - 2 * inset, each, off, ' fill-opacity=".16"') + (c.done > 0 ? rect(inset, height - 2 * inset, each * c.done, color) : '')
    if (!names) return art
    const tip = c.from === c.to ? `${c.from + 1}. ${names[c.from] ?? ''}` : `Steps ${c.from + 1} to ${c.to + 1}${c.isNow ? `, under way: ${names[marks.indexOf('now')] ?? ''}` : ''}`
    return `<g><title>${esc(tip.slice(0, 160))}</title><rect x="${x.toFixed(1)}" y="0" width="${(each + gap).toFixed(1)}" height="${height}" fill="#000" fill-opacity="0"/>${art}</g>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${height}" width="${w}" height="${height}">${body}</svg>`
}

// ---------- groups by the word before the colon ----------

export type Row<T = S> = { s: T; /** Its number in the whole list; 0 for a dropped one. */ n: number; /** Its words without the name of its group. */ text: string }
export type Chapter<T = S> = { /** '' for steps that belong to none. */ name: string; key: string; rows: Row<T>[]; done: number; of: number; isNow: boolean }

const HEAD = /^\s*([\p{L}\p{N}][\p{L}\p{N} _&+./-]{0,27}?)\s*:\s+(?=\S)/u
export const headOf = (text: string): string | undefined => HEAD.exec(text)?.[1]?.trim()

/** The list in its groups, in the order in which each first comes. A word that only one step has makes no group. No groups at all: one nameless one. */
export function chaptersOf<T extends S>(steps: T[]): Chapter<T>[] {
  let n = 0
  const rows = steps.map(s => ({ s, n: s.status === 'skip' ? 0 : ++n, text: s.text, head: headOf(s.text) }))
  const count = new Map<string, number>()
  for (const r of rows) if (r.head) count.set(r.head.toLowerCase(), (count.get(r.head.toLowerCase()) ?? 0) + 1)
  const isGroup = (h: string | undefined): h is string => h !== undefined && count.get(h.toLowerCase())! >= 2
  const out = new Map<string, Chapter<T>>()
  let loose = 0, wasLoose = false
  for (const { s, n, text, head } of rows) {
    const isIn = isGroup(head)
    // Steps without a group stay where they stand in the list, between the groups around them.
    if (!isIn && !wasLoose) loose++
    wasLoose = !isIn
    const key = isIn ? head.toLowerCase() : ` ${loose}`
    const c = out.get(key) ?? { name: isIn ? head : '', key, rows: [], done: 0, of: 0, isNow: false }
    c.rows.push({ s, n, text: isIn ? text.replace(HEAD, '') : text })
    if (s.status !== 'skip') c.of++
    if (s.status === 'done') c.done++
    if (s.status === 'now') c.isNow = true
    out.set(key, c)
  }
  const all = [...out.values()]
  return all.some(c => c.name) ? all : [{ name: '', key: ' ', rows: all.flatMap(c => c.rows), done: all.reduce((n, c) => n + c.done, 0), of: all.reduce((n, c) => n + c.of, 0), isNow: all.some(c => c.isNow) }]
}

// ---------- the few to draw ----------

export type View = 'near' | 'open' | 'all'
export type Slice<T = S> = { /** Finished ones folded above. */ above: Row<T>[]; shown: Row<T>[]; /** Open ones folded below. */ below: Row<T>[] }
/** The step under way in the middle: a few before it, a few after it, the rest as counts. `most`: how many rows stand there in all. */
export function around<T extends S>(rows: Row<T>[], view: View, most = 11): Slice<T> {
  if (view === 'all') return { above: [], shown: rows, below: [] }
  const isOver = (r: Row<T>) => r.s.status === 'done' || r.s.status === 'skip'
  const list = view === 'open' ? rows.filter(r => !isOver(r)) : rows
  const above = view === 'open' ? rows.filter(isOver) : []
  if (view === 'open') return { above, shown: list, below: [] }
  if (list.length <= most) return { above: [], shown: list, below: [] }
  let at = list.findIndex(r => r.s.status === 'now')
  if (at < 0) at = list.findIndex(r => r.s.status === 'todo')
  if (at < 0) at = list.length - 1
  const half = Math.floor((most - 1) / 2)
  const from = Math.max(0, Math.min(at - half, list.length - most))
  return { above: list.slice(0, from), shown: list.slice(from, from + most), below: list.slice(from + most) }
}
export const countWord = (n: number, what: string) => `${n} ${n === 1 ? what : what + 's'}`
