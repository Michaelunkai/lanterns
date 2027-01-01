// Every session of the mod writes to one store, and a write that meets another is refused at once
// ("Lock file is already being held"). These try again a few times, a little later each time.
// The records of the sessions are not in it but in files of their own (beatfile.ts); these calls hide that.
import { copyWhenDue, filedKeys, isFiled, removeFiled, takeFiled, writeFiled } from './beatfile'
const BUSY = /Lock file|already being held|EBUSY|EPERM|malformed|Unexpected EOF|JSON Parse/i
/** When a write or read last met another session's. For ten minutes after, everything here goes slower. */
export const jam = { at: 0 }
// Sessions in a terminal and sessions of the desktop app share this store and nothing else. Every key of a terminal
// session carries a mark, and neither kind is ever told of the other's keys: so no card, no count, no switch and no
// button of one can reach the other. Only what has been learned of your pace, your plan's limits and the updates of
// this mod are one for both.
const MARK = 't~'
const SHARED = new Set(['learned5', 'history6', 'proof', 'upd', 'updates', 'newsSeen', 'lim', 'limheard', 'limask'])
let kind: Promise<boolean> | undefined
/** Whether this session runs in a terminal, by where it is drawn and, before that is known, by how it was started. */
export function isInTerminal($: any): Promise<boolean> {
  return (kind ??= findKind($).catch(() => false))
}
async function findKind($: any): Promise<boolean> {
  const on = (await $.session.surfaces().catch(() => undefined)) as unknown
  const names = Array.isArray(on) ? on.map(x => String(typeof x === 'string' ? x : x?.surface ?? '')) : []
  if (names.includes('terminal')) return true
  if (names.includes('desktop')) return false
  return String((await $.env.get('CLAUDE_CODE_ENTRYPOINT').catch(() => '')) ?? '') === 'cli'
}
/** Whether it is drawn somewhere a person looks: then it is a session of its own, whoever's shell it was opened from. */
export async function hasScreen($: any): Promise<boolean> {
  const on = (await $.session.surfaces().catch(() => undefined)) as unknown
  return Array.isArray(on) && on.some(x => /^(terminal|desktop)$/.test(String(typeof x === 'string' ? x : x?.surface ?? '')))
}
/** For the tests, where one process stands in for many sessions. */
export const forgetKind = () => { kind = undefined }
async function named($: any, key: string): Promise<string> {
  return !SHARED.has(key) && (await isInTerminal($)) ? MARK + key : key
}

/**
 * What this copy of the mod has just written, or is still writing. A read that began before the write landed answers
 * with it, and one that comes meanwhile does not wait: a press never goes back to how it was on the panel.
 */
const mine = new Map<string, { value: unknown; isGone: boolean; open: number; ended: number }>()
let turn = 0
function note(key: string, value: unknown, isGone = false) {
  const e = { value: isGone || value === undefined ? undefined : JSON.parse(JSON.stringify(value)), isGone, open: 1, ended: 0 }
  mine.set(key, e)
  return (isDone: boolean) => {
    e.open = 0
    e.ended = ++turn
    if (!isDone && mine.get(key) === e) mine.delete(key)
  }
}
const isMine = (key: string, began: number) => { const e = mine.get(key); return e !== undefined && (e.open > 0 || e.ended > began) ? e : undefined }
const plainCopy = (v: unknown) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))

export async function put($: any, key: string, value: unknown, options?: unknown): Promise<any> {
  if (options === undefined && isFiled(key) && (await writeFiled($, key, value))) {
    // The record of a closed session, changed from here: older versions see it in the store, and nobody waits for that.
    if (key.startsWith('s:')) void putKept($, key, value).catch(() => undefined)
    return
  }
  return putKept($, key, value, options)
}
/** This session's own record: its file at once, its copy in the store when that is due. */
export async function putOwn($: any, key: string, value: unknown): Promise<void> {
  const now = (await $.clock.now()) as number
  if (!isFiled(key) || !(await writeFiled($, key, value))) return void (await putKept($, key, value))
  copyWhenDue(key, value, now, v => putKept($, key, v))
}
async function putKept($: any, key: string, value: unknown, options?: unknown): Promise<any> {
  if (options !== undefined) {
    const r = await tryPut($, key, value, options)
    if (r?.isSet !== false) note(key, value)(true)
    return r
  }
  const end = note(key, value)
  try {
    const r = await tryPut($, key, value)
    end(true)
    return r
  } catch (err) {
    end(false)
    throw err
  }
}
async function tryPut($: any, key: string, value: unknown, options?: unknown): Promise<any> {
  key = await named($, key)
  for (let i = 0; ; i++) {
    try {
      return options === undefined ? await $.store.set(key, value) : await $.store.set(key, value, options)
    } catch (err) {
      if (!BUSY.test(String(err))) throw err
      jam.at = await $.clock.now()
      if (i >= 7) throw err
      await $.clock.sleep(30 + 45 * i + Math.floor(Math.random() * 40))
    }
  }
}
export async function drop($: any, key: string, options?: unknown): Promise<any> {
  if (options !== undefined) {
    const r = await tryDrop($, key, options)
    if (r?.isDeleted !== false) note(key, undefined, true)(true)
    return r
  }
  if (isFiled(key)) {
    await removeFiled($, key)
    // Taking off a key that is not there would be one more write of the whole store.
    if ((await takeKept($, key)) === undefined) return
  }
  const end = note(key, undefined, true)
  try {
    const r = await tryDrop($, key)
    end(true)
    return r
  } catch (err) {
    end(false)
    throw err
  }
}
async function tryDrop($: any, key: string, options?: unknown): Promise<any> {
  key = await named($, key)
  for (let i = 0; ; i++) {
    try {
      return options === undefined ? await $.store.delete(key) : await $.store.delete(key, options)
    } catch (err) {
      if (!BUSY.test(String(err))) throw err
      jam.at = await $.clock.now()
      if (i >= 7) throw err
      await $.clock.sleep(30 + 45 * i + Math.floor(Math.random() * 40))
    }
  }
}

export async function take($: any, key: string, options?: unknown): Promise<any> {
  return options === undefined && isFiled(key) ? takeFiled($, key, () => takeKept($, key)) : takeKept($, key, options)
}
async function takeKept($: any, key: string, options?: unknown): Promise<any> {
  if (options !== undefined) return tryTake($, key, options)
  const began = turn
  const now = isMine(key, began)
  if (now) return plainCopy(now.value)
  const got = await tryTake($, key)
  const e = isMine(key, began)
  return e ? plainCopy(e.value) : got
}
async function tryTake($: any, key: string, options?: unknown): Promise<any> {
  key = await named($, key)
  for (let i = 0; ; i++) {
    try {
      return options === undefined ? await $.store.get(key) : await $.store.get(key, options)
    } catch (err) {
      if (!BUSY.test(String(err))) throw err
      jam.at = await $.clock.now()
      if (i >= 7) throw err
      await $.clock.sleep(30 + 45 * i + Math.floor(Math.random() * 40))
    }
  }
}
let keysHeld: { at: number; began: number; got: Promise<{ all: string[]; files: string[] }> } | undefined
export async function keysIn($: any): Promise<string[]> {
  // One reading of all records asks for the names ten times over: the store is read once for that.
  const now = (await $.clock.now()) as number
  if (!keysHeld || now - keysHeld.at >= 250 || now < keysHeld.at) {
    const asked = { at: now, began: turn, got: Promise.all([tryKeys($), filedKeys($)]).then(([kept, files]) => ({ all: files.length === 0 ? kept : [...new Set([...kept, ...files])], files })) }
    keysHeld = asked
    void asked.got.catch(() => { if (keysHeld === asked) keysHeld = undefined })
  }
  const { began, got } = keysHeld
  const { all, files } = await got
  if (mine.size === 0) return all
  let out: Set<string> | undefined
  for (const key of [...mine.keys()]) {
    const e = isMine(key, began)
    if (e) {
      out ??= new Set(all)
      if (!e.isGone) out.add(key)
      else if (!files.includes(key)) out.delete(key)
    } else if (turn - mine.get(key)!.ended > 200) {
      // Over, and every read that began before it has long come back.
      mine.delete(key)
    }
  }
  return out ? [...out] : all
}
async function tryKeys($: any): Promise<string[]> {
  for (let i = 0; ; i++) {
    try {
      const all = (await $.store.keys()) as string[], isTerminal = await isInTerminal($)
      return isTerminal ? all.filter(k => k.startsWith(MARK)).map(k => k.slice(MARK.length)) : all.filter(k => !k.startsWith(MARK))
    } catch (err) {
      if (!BUSY.test(String(err))) throw err
      jam.at = await $.clock.now()
      if (i >= 7) throw err
      await $.clock.sleep(30 + 45 * i + Math.floor(Math.random() * 40))
    }
  }
}
