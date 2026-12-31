// What has really worked on this computer, part by part. Nothing here tries a part out on a session of yours:
// a part counts as working once it has done its job there, with the time of it. Plain functions.
export type Seen = { ok?: number; no?: number; why?: string }
export type Proof = Record<string, Seen>

/** The parts by the numbers of the list they were asked for in. */
export const PARTS: [number, string, string][] = [
  [8, 'pause', 'Pause'], [8, 'resume', 'Resume'], [10, 'handoff', 'handoff'], [11, 'alloff', 'alloff'], [11, 'handall', 'handall'],
  [14, 'demand', 'Adding a demand'], [15, 'plan', 'Its steps, planned on the side'], [16, 'model', 'Change of model'], [16, 'effort', 'Change of effort'],
  [21, 'live', 'Update taken without a restart'], [22, 'update', 'Update that installed itself'], [28, 'goon', 'Goes on until every step is done'], [29, 'revive', 'Opened again after it closed'], [31, 'archive', 'Archive one'], [32, 'sweep', 'Archive all not running'],
]
/** A reason with nothing of yours in it: no titles, no paths, no text of a chat. */
export const plain = (why: string) => why.replace(/["“'][^"”']*["”']/g, '…').replace(/[A-Za-z]:?[\\/][^\s,;)]*/g, '…').replace(/\b(local_)?[0-9a-f-]{16,}\b/gi, '…').replace(/\s+/g, ' ').trim().slice(0, 110)
export const noted = (p: Proof, part: string, at: number, why?: string): Proof => ({ ...p, [part]: why === undefined ? { ...p[part], ok: at } : { ...p[part], no: at, why: plain(why) } })
/** Whether the last try of a part failed. */
export const isBroken = (s: Seen | undefined): boolean => s?.no !== undefined && s.no > (s.ok ?? 0)
export function wordFor(s: Seen | undefined, clock: (t: number) => string): string {
  if (!s || (s.ok === undefined && s.no === undefined)) return 'not tried yet'
  if (isBroken(s)) return `failed at ${clock(s.no!)}: ${s.why}${s.ok ? `; worked at ${clock(s.ok)}` : ''}`
  return `worked at ${clock(s.ok!)}`
}
