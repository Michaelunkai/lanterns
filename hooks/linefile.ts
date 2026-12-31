// The queue's own files, beside the store and not in it. The store is one file behind one lock that all
// sessions share, and under many sessions it is refused more often than not. Here the queue has a file of
// its own, changed only while it still stands at the version that was read, and each session that is in the
// queue has one that nobody else writes: its sign of life and what it left.
import type { Beat } from './beat'

export type Look<T> = { is: 'known'; value: T; version: number } | { is: 'none' } | { is: 'torn'; version: number } | { is: 'unknown' }
const GONE = /ENOENT|no such file|missing/i

/** Reads a file whole or not at all: a write is not one step, so its version has to be the same before and after. */
export async function look<T>($: any, path: string, had?: { value: T; version: number }): Promise<Look<T>> {
  for (let i = 0; i < 3; i++) {
    let version: number
    try {
      version = (await $.fs.stat(path)).version
    } catch (err) {
      return GONE.test(String(err)) ? { is: 'none' } : { is: 'unknown' }
    }
    if (had && had.version === version) return { is: 'known', ...had }
    const text = await $.fs.read(path).then(String, () => undefined)
    const after = await $.fs.stat(path).then((s: any) => s.version, () => undefined)
    if (text === undefined || after !== version) continue
    try {
      return { is: 'known', value: JSON.parse(text) as T, version }
    } catch {
      return { is: 'torn', version }
    }
  }
  return { is: 'unknown' }
}
/** Writes it if it still stands at that version. The new version, or `missed` when somebody was faster, or `broken` when it was refused and may be half done. */
export async function put($: any, path: string, value: unknown, version: number): Promise<number | 'missed' | 'broken'> {
  const r = await $.fs.write(path, JSON.stringify(value), { ifVersion: version }).catch(() => undefined)
  return r === undefined ? 'broken' : r.isSet === true ? r.version : 'missed'
}
/** An answer from the store if it comes soon; the queue never waits for it longer than that. */
export function soon<T>($: any, p: Promise<T>, ms: number): Promise<{ v: T } | undefined> {
  return Promise.race([p.then(v => ({ v }), () => undefined), $.clock.sleep(ms).then(() => undefined)])
}

// ---- one session's own file ----

export type Sign = Beat & { /** Its process ended then. */ ended?: number }
export const signPath = (dir: string, id: string) => `${dir}/s-${id.replace(/[^\w-]/g, '_')}.json`
/** Without what was said and done in it: the queue has no use for that. */
export const signOf = (b: Beat, isMid: boolean, at: number, ended?: number): Sign => ({ ...b, at, isMid, says: undefined, acts: undefined, due: undefined, limits: undefined, ...(ended ? { ended } : {}) })
/** What the session left, from its record in the store or from its own file, whichever is newer. */
export async function newest($: any, dir: string, id: string, b: Beat | undefined): Promise<Beat | undefined> {
  const f = await look<Sign>($, signPath(dir, id)).catch((): Look<Sign> => ({ is: 'unknown' }))
  if (f.is !== 'known' || f.value?.v !== 1 || (b && b.at >= f.value.at)) return b
  const { ended: _e, ...rest } = f.value
  return { ...b, ...rest, hold: rest.hold }
}
