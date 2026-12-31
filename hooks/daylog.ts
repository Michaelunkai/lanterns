// The sessions that finished today, in one small record all sessions share. History only: nothing here ever
// becomes a card again.
import { working, type Beat } from './beat'
import { money } from './spent'
import { take, put } from './store'

export type Done = { id: string; name: string; at: number; ms: number; done: number; total: number; last: string; how: 'finished' | 'archived'; usd?: number }
export type DayLog = { day: string; list: Done[] }
export const KEY = 'day'
export const CAP = 50
/** The reserved id that opens the list, as a card's id opens a card. */
export const OPEN = 'day:list'

export const dayOf = (now: number) => {
  const d = new Date(now)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const today = (rec: DayLog | undefined, now: number): Done[] => (rec?.day === dayOf(now) && Array.isArray(rec.list) ? rec.list : [])

/** What one session leaves behind, or undefined where it never did anything. */
export function doneOf(b: Beat, now: number, how: Done['how']): Done | undefined {
  const live = b.steps.filter(s => s.status !== 'skip')
  const ms = working(b, now)
  const said = b.says?.[b.says.length - 1]?.text.trim().split('\n').pop() ?? b.ask ?? ''
  if (!live.length && !said && ms < 1000) return undefined
  // Archiving one that last worked on an earlier day adds nothing to today's history.
  if (how === 'archived' && dayOf(b.moved) !== dayOf(now)) return undefined
  return { id: b.id, name: b.title, at: now, ms, done: live.filter(s => s.status === 'done').length, total: live.length, last: said.replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim().slice(0, 140), how, ...(b.spent?.usd === undefined ? {} : { usd: b.spent.usd }) }
}
/** The record with this one in it. The same record comes back where nothing changes. */
export function logged(rec: DayLog | undefined, e: Done): DayLog {
  const day = dayOf(e.at)
  const list = today(rec, e.at)
  const old = list.find(x => x.id === e.id)
  // Archiving one that is listed already tells nothing new: its finish stands.
  if (old && e.how === 'archived') return rec!
  return { day, list: [...list.filter(x => x.id !== e.id), e].slice(-CAP) }
}
/** Writes it, reading again where another session wrote in between. Never throws. */
export async function logDay($: any, list: (Beat | undefined)[], how: Done['how']): Promise<void> {
  try {
    const now = await $.clock.now()
    for (const b of new Map(list.filter((b): b is Beat => b !== undefined).map(b => [b.id, b])).values()) {
      const e = doneOf(b, now, how)
      if (!e) continue
      for (let i = 0; i < 5; i++) {
        const c = await take($, KEY, { isVersioned: true })
        const old = c?.value as DayLog | undefined
        const next = logged(old, e)
        if (next === old || (await put($, KEY, next, { ifVersion: c?.version ?? 0 }))?.isSet !== false) break
      }
    }
  } catch (err) {
    $.ui.log('Lanterns: day: ' + String(err), { to: 'debug' })
  }
}

const hm = (t: number) => `${new Date(t).getHours()}:${String(new Date(t).getMinutes()).padStart(2, '0')}`
const took = (ms: number) => (ms < 60_000 ? 'under a minute' : ms < 3_600_000 ? `${Math.round(ms / 60_000)} min` : `${Math.floor(ms / 3_600_000)} h ${Math.round((ms % 3_600_000) / 60_000)} min`)
export const doneLine = (d: Done) =>
  [`${hm(d.at)}  ${d.name}`, `worked ${took(d.ms)}`, d.total ? `${d.done} of ${d.total} steps` : '', d.how === 'archived' ? 'archived' : '', d.usd === undefined ? '' : `about ${money(d.usd)}`, d.last].filter(Boolean).join(' · ')

type Kit = { T: (text: string, p?: Record<string, unknown>) => any; col: (children: any[], p?: Record<string, unknown>) => any; pill: (key: string, label: string, press: () => void) => any; c: { soft: string; faint: string } }

/** The folded line "Finished today: 7", and under it the list, newest first. */
export function dayBox(k: Kit, list: Done[] | undefined, open: string, toggle: (id: string) => void) {
  if (!list?.length) return undefined
  const isOpen = open === OPEN
  // The "card-" key makes a press from a panel drawn by another session open it too.
  return k.col([
    k.pill(`card-${OPEN}`, `Finished today: ${list.length}${isOpen ? ', hide' : ''}`, () => toggle(OPEN)),
    ...(isOpen ? [...list].sort((a, b) => b.at - a.at).map(d => k.T(doneLine(d), { size: 'caption', color: k.c.soft, maxLines: 2 })) : []),
  ], { key: 'daylog', rowGap: 'xs', alignItems: 'flex-start' })
}
