// Which sessions stand together on the panel, under which parent, and in what order. The order holds still: a
// session changes its place only when it has really changed its state, and never right after a press.
import type { Beat } from './beat'
import type { Kid } from './kids'
import { kidName } from './kids'
import { whereOf } from './stepsview'

export type Group = 'ask' | 'work' | 'wait' | 'hold' | 'rest'
export const GROUPS: Group[] = ['ask', 'work', 'wait', 'hold', 'rest']
export const GROUP_NAME: Record<Group, string> = { ask: 'Needs you', work: 'Working', wait: 'Waiting on a background job', hold: 'Paused', rest: 'Stopped or done' }

type Mood = 'work' | 'ask' | 'rest' | 'done' | 'plain' | 'hold'
export const groupOf = (mood: Mood, isStuck = false): Group => (mood === 'ask' || isStuck ? 'ask' : mood === 'hold' ? 'hold' : mood === 'plain' ? 'wait' : mood === 'work' ? 'work' : 'rest')

// ---------- what a session waits for by itself ----------

/** Work of its own that still runs although its reply is over: jobs, helpers, a wake-up it has set. */
export const isWaiting = (b: Pick<Beat, 'jobs' | 'helpers' | 'wakes' | 'kids'>): boolean =>
  (b.jobs?.length ?? 0) > 0 || b.helpers > 0 || (b.wakes ?? 0) > 0 || (b.kids?.some(k => k.kind !== 'session' && k.state === 'work') ?? false)
/** The same in words, with the time it still takes where that is known. */
export function waitsFor(b: Pick<Beat, 'jobs' | 'helpers' | 'wakes' | 'kids'>, ends = ''): string {
  const job = b.jobs?.[0] ?? b.kids?.find(k => k.kind === 'job' && k.state === 'work')?.name
  const n = Math.max(b.helpers, b.kids?.filter(k => k.kind === 'agent' && k.state === 'work').length ?? 0)
  const more = (b.jobs?.length ?? 0) - 1
  const what = job !== undefined ? `Waits for its background job: ${kidName(job, 'job')}${more > 0 ? ` and ${more} more` : ''}`
    : n > 0 ? `Waits for its ${n === 1 ? 'helper' : `${n} helpers`}`
    : 'Waits for the time it has set itself to go on'
  return ends && (job !== undefined || n > 0) ? `${what}, ${ends}` : what
}

// ---------- parents and children ----------

type Node = Pick<Beat, 'id' | 'lid' | 'parent'>
/** The session each one stands under: the topmost shown one above it. One whose parent is not shown stands for itself. */
export function rootsOf(all: Node[]): Map<string, string> {
  const by = new Map(all.filter(b => b.lid).map(b => [b.lid!, b]))
  const out = new Map<string, string>()
  for (const b of all) {
    let top: Node = b
    // Two that name each other would go round for ever.
    const been = new Set([b.id])
    for (;;) {
      const up: Node | undefined = top.parent ? by.get(top.parent) : undefined
      if (!up) break
      if (been.has(up.id)) { top = b; break }
      been.add(up.id)
      top = up
    }
    if (top.id !== b.id) out.set(b.id, top.id)
  }
  return out
}
/** Only those that stand for themselves. */
export const topsOf = <T extends Node>(all: T[]): T[] => { const up = rootsOf(all); return all.filter(b => !up.has(b.id)) }

/** What a helper run inside a session leaves in the store about itself. */
export type Run = { id: string; under: string; name: string; state: Kid['state']; at: number; since: number; doing?: string; model?: string; done?: number; of?: number }
export const runOf = (b: Beat, name: string, now: number, isOver = false): Run => {
  const w = whereOf(b.steps)
  return { id: b.id, under: b.under!, name, state: isOver ? 'done' : 'work', at: now, since: b.startedAt, doing: w.isNow ? w.name.slice(0, 120) : b.doing?.what, model: b.model, ...(w.of ? { done: w.done, of: w.of } : {}) }
}
/** Everything that stands under one session, apart from the sessions it started: its helpers, runs and jobs. */
export function kidsOf(b: Pick<Beat, 'id' | 'kids' | 'jobs' | 'helpers'>, runs: Run[] = []): Kid[] {
  const own = b.kids ?? []
  // A record of a version that names no helpers yet still says how many there are, and what the jobs are.
  const agents: Kid[] = own.some(k => k.kind === 'agent') ? [] : Array.from({ length: Math.min(30, b.helpers) }, (_, i) => ({ id: `${b.id}-h${i + 1}`, kind: 'agent', name: `Helper ${i + 1}`, state: 'work' }))
  const jobs: Kid[] = own.some(k => k.kind === 'job') ? [] : (b.jobs ?? []).map((j, i) => ({ id: `${b.id}-j${i + 1}`, kind: 'job', name: kidName(j, 'job'), state: 'work' }))
  return [...own, ...agents, ...runs.filter(r => r.under === b.id).map(({ under: _, at: __, ...r }): Kid => ({ ...r, kind: 'run' })), ...jobs]
}

// ---------- a place that stays ----------

type Spot = { place: number; group: Group; want?: Group; since: number; seen: number }
export type Places = { spots: Map<string, Spot>; next: number; movedAt: number; now: number }
export const newPlaces = (): Places => ({ spots: new Map(), next: 0, movedAt: 0, now: 0 })

/** A new state counts once it has held this long: a permission that answers itself moves nothing. */
export const HELD = 4000
/** Lines change groups together, and no more often than this. */
export const APART = 6000
/** After a press everything stays where it is for so long, so a second press meets the same session. */
export const STILL = 8000

type Item = { id: string; group: Group; startedAt: number }
/** Gives each one its group and its place in it. Called at every drawing; changes `p`. */
export function settle(p: Places, items: Item[], now: number, pressedAt = 0): Map<string, { group: Group; place: number }> {
  // Another clock, or a panel nobody has looked at for long: all is put in order anew.
  if (now < p.now || now - p.now > 60_000) { p.spots.clear(); p.next = 0; p.movedAt = 0 }
  p.now = now
  for (const x of [...items].sort((a, b) => a.startedAt - b.startedAt || (a.id < b.id ? -1 : 1))) {
    const s = p.spots.get(x.id)
    if (!s) p.spots.set(x.id, { place: p.next++, group: x.group, since: now, seen: now })
    else {
      s.seen = now
      if (x.group === s.group) s.want = undefined
      else if (s.want !== x.group) { s.want = x.group; s.since = now }
    }
  }
  if (now - p.movedAt >= APART && now - pressedAt >= STILL) {
    let isMoved = false
    for (const s of p.spots.values()) if (s.want && now - s.since >= HELD) { s.group = s.want; s.want = undefined; isMoved = true }
    if (isMoved) p.movedAt = now
  }
  // One that left keeps its place for a while, should it come back.
  for (const [id, s] of p.spots) if (now - s.seen > 60_000) p.spots.delete(id)
  return new Map(items.map(x => { const s = p.spots.get(x.id)!; return [x.id, { group: s.group, place: s.place }] }))
}

// ---------- the search box ----------

const flat = (t: string) => t.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
/** Every word typed must stand somewhere in the name. */
export const isHit = (title: string, find: string): boolean => { const t = flat(title); return flat(find).split(/\s+/).filter(Boolean).every(w => t.includes(w)) }
