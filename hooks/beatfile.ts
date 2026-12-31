// Each session's own record (s:<id>) and what was read from its step file (sf:<id>) as files of their own, in
// lanterns/beats under Claude Code's folder. The store is one file for all sessions, rewritten whole behind one lock
// at every change, and these two were most of what was in it and half of what was written.
//
// Versions before this one know only the store. So their records are still read there, and a session of this version
// leaves a copy of its record there: at once when something changes that others act on, and every half minute, for as
// long as a session of an older version is heard of. After that a copy goes in every five minutes, for the case that
// an older version is put back.
const OWN = /^(s|sf):/
/** With an older version about: a record counts as closed after 75 seconds, so the copy is never that old. */
export const COPY_EVERY = 30_000
export const COPY_RARELY = 300_000
/** An older version is about while it was heard of this lately, and until there was time to hear of one. */
const HEARD = 120_000
/** A file written this lately is the newest there is: the store is not asked as well. */
const NEW = 30_000
/** One look at the folder serves every read of the same moment. */
const LOOK = 300

type Held = { at: number; value: any }
type Folder = { at: number; files: Map<string, string> }

let rootOf: (($: any) => Promise<string>) | undefined
let folderSeen: Folder | undefined
let looking: Promise<Folder> | undefined
let startedAt = 0
let oldSeenAt = 0
let pokedAt: number | undefined
const read = new Map<string, { sign: string; got: Held }>()
/** What the store held for a session whose file is not new, and when that was looked up. */
const stored = new Map<string, Held>()
/** What the store's copy of this session's own record was last given. */
const sent = new Map<string, { at: number; sign: string }>()
const copying = new Map<string, Promise<void>>()
const writing = new Map<string, { now: Promise<boolean>; next?: { text: string; done: Promise<boolean> } }>()
const MARK = Math.random().toString(36).slice(2, 8)

/** As a copy of the mod loads. Until then everything goes to the store, as before. */
export function filesUnder(root: ($: any) => Promise<string>) {
  rootOf = root
  folderSeen = undefined
  looking = undefined
  startedAt = oldSeenAt = 0
  pokedAt = undefined
  for (const m of [read, stored, sent, copying, writing]) m.clear()
}
export const isFiled = (key: string) => rootOf !== undefined && OWN.test(key)

const nameOf = (key: string) => key.replace(':', '-').replace(/[^\w-]/g, c => '%' + c.charCodeAt(0).toString(16).padStart(4, '0')) + '.json'
const keyOf = (name: string) => name.slice(0, -5).replace('-', ':').replace(/%([0-9a-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
async function dirOf($: any): Promise<string> {
  const root = rootOf ? await rootOf($) : ''
  if (root === '') throw new Error('the folder of Claude Code was not found')
  return root + '/lanterns/beats'
}

// ---- writing ----

/** The new text beside the old one, then both swapped in one step: a reader finds the one or the other, never a half. */
async function swapIn($: any, name: string, text: string): Promise<boolean> {
  try {
    const path = `${await dirOf($)}/${name}`
    const beside = `${path}.${MARK}.tmp`
    await $.fs.write(beside, text)
    for (let i = 0; i < 5; i++) {
      try {
        await $.fs.rename(beside, path)
        return true
      } catch {
        // Windows refuses it while somebody reads the old one.
        await $.clock.sleep(15 + 25 * i)
      }
    }
    await $.fs.remove(beside).catch(() => undefined)
    await $.fs.write(path, text)
    return true
  } catch {
    return false
  } finally {
    folderSeen = undefined
  }
}
/** One write of a file at a time, and of those that wait only the last: an older text never lands on a newer one. */
function writeInTurn($: any, name: string, text: string): Promise<boolean> {
  const busy = writing.get(name)
  if (!busy) {
    const turn = { now: swapIn($, name, text) } as { now: Promise<boolean>; next?: { text: string; done: Promise<boolean> } }
    writing.set(name, turn)
    void turn.now.then(() => { if (writing.get(name) === turn && !turn.next) writing.delete(name) })
    return turn.now
  }
  if (busy.next) busy.next.text = text
  else {
    const next = { text, done: undefined as unknown as Promise<boolean> }
    next.done = busy.now.then(() => { writing.delete(name); return writeInTurn($, name, next.text) })
    busy.next = next
  }
  return busy.next!.done
}
/** False when it could not be written: the store is then all there is, as before. */
export async function writeFiled($: any, key: string, value: unknown): Promise<boolean> {
  const at = (await $.clock.now()) as number
  const text = JSON.stringify({ at, value })
  stored.delete(key)
  return writeInTurn($, nameOf(key), text)
}
export async function removeFiled($: any, key: string) {
  stored.delete(key)
  sent.delete(key)
  read.delete(nameOf(key))
  for (let w = writing.get(nameOf(key)); w; w = writing.get(nameOf(key))) { await (w.next?.done ?? w.now); if (writing.get(nameOf(key)) === w) writing.delete(nameOf(key)) }
  const dir = await dirOf($).catch(() => undefined)
  if (dir === undefined) return
  for (const name of key.startsWith('s:') ? [nameOf(key), pokeName(key.slice(2))] : [nameOf(key)]) {
    for (let i = 0; i < 4; i++) {
      const no = await $.fs.remove(`${dir}/${name}`).then(() => undefined, (err: unknown) => String(err))
      if (no === undefined || !/EBUSY|EPERM|EACCES/i.test(no)) break
      await $.clock.sleep(20 + 30 * i)
    }
  }
  folderSeen = undefined
}

// ---- reading ----

async function look($: any): Promise<Folder> {
  const now = (await $.clock.now()) as number
  if (startedAt === 0) startedAt = now
  if (folderSeen && now - folderSeen.at < LOOK && now >= folderSeen.at) return folderSeen
  return (looking ??= (async () => {
    try {
      const dir = await dirOf($)
      const all = (await $.fs.list(dir).catch(() => [])) as { name: string; mtimeMs: number; size: number }[]
      const got: Folder = { at: now, files: new Map() }
      for (const f of all) {
        if (f.name.endsWith('.json')) got.files.set(f.name, `${f.mtimeMs}/${f.size}`)
        // Left by a session that was closed in the middle of a write.
        else if (f.name.endsWith('.tmp') && f.mtimeMs > 0 && now - f.mtimeMs > 600_000) void $.fs.remove(`${dir}/${f.name}`).catch(() => undefined)
      }
      return (folderSeen = got)
    } finally {
      looking = undefined
    }
  })())
}
async function filed($: any, key: string): Promise<Held | undefined> {
  const name = nameOf(key)
  try {
    const sign = (await look($)).files.get(name)
    if (sign === undefined) return undefined
    const had = read.get(name)
    if (had?.sign === sign) return had.got
    try {
      const got = JSON.parse(String(await $.fs.read(`${await dirOf($)}/${name}`))) as Held
      if (typeof got?.at !== 'number') throw new Error('not a record')
      read.set(name, { sign, got })
      return got
    } catch {
      // Swapped at this very moment: the last good one, and it is read again next time.
      return had?.got
    }
  } catch {
    return undefined
  }
}
const copyOf = (v: any) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))
/** Files of sessions, as the store would name them. */
export async function filedKeys($: any): Promise<string[]> {
  return look($).then(f => [...f.files.keys()].map(keyOf), () => [])
}
/** Every session's record as far as files tell, without a look at the store. */
export async function filedBeats($: any): Promise<any[]> {
  const keys = (await filedKeys($)).filter(k => k.startsWith('s:'))
  return (await Promise.all(keys.map(k => filed($, k)))).filter(x => x?.value?.v === 1).map(x => copyOf(x!.value))
}
/**
 * The newer of the file and the store's copy. The copy is the newer one only where an older version of the mod runs
 * in that session, or where one changed the record of a closed session, which keeps the record's own time.
 */
export async function takeFiled($: any, key: string, fromStore: () => Promise<any>): Promise<any> {
  const file = await filed($, key)
  const now = (await $.clock.now()) as number
  if (!file) {
    const old = await fromStore()
    if (key.startsWith('s:') && old && now - Number(old.at) < 75_000) oldSeenAt = now
    return old
  }
  if (key.startsWith('sf:') || (now - file.at < NEW && now >= file.at)) return copyOf(file.value)
  let copy = stored.get(key)
  if (!copy || now - copy.at >= 20_000 || now < copy.at) {
    // The store does not answer: what the file says stands.
    const got = await fromStore().then(value => ({ at: now, value }), () => undefined)
    if (!got) return copyOf(file.value)
    stored.set(key, (copy = got))
  }
  const kept = copy.value
  if (kept === undefined || Number(kept.at) < Number(file.value?.at)) return copyOf(file.value)
  if (kept.at > file.at + 15_000 && now - kept.at < 75_000) oldSeenAt = now
  return copyOf(kept)
}

// ---- the copy for older versions ----

/** Whether a session that runs an older version of the mod may be about. */
export const isOldAround = (now: number) => now - (oldSeenAt || startedAt || now) < HEARD
/** What others act on at once: whether it works, is held, asks, hands off, and what the app calls it. */
const signOf = (v: any) => JSON.stringify([v?.state, v?.isMid === true, v?.isCut === true, v?.hold, v?.handoff?.state, v?.ver, v?.lid])
/** Copies a session's own record into the store if it is time. Nobody waits for it: it tries again with the next change. */
export function copyWhenDue(key: string, value: any, now: number, toStore: (v: unknown) => Promise<unknown>) {
  if (copying.has(key)) return
  const had = sent.get(key)
  const sign = signOf(value)
  const isDue = !had || now < had.at || (isOldAround(now) ? had.sign !== sign || now - had.at >= COPY_EVERY : now - had.at >= COPY_RARELY)
  if (!isDue) return
  copying.set(key, toStore(copyOf(value)).then(() => void sent.set(key, { at: now, sign }), () => undefined).finally(() => copying.delete(key)))
}
/** For a session that ends: what is on its way into the store arrives first. */
export const copied = async () => void (await Promise.all(copying.values()))

// ---- a word that something was asked of a session ----

const pokeName = (id: string) => nameOf('s:' + id).replace(/^s-(.*)\.json$/, 'p-$1.poke')
/** Tells a session that something new waits for it in the store, so it looks now and not at its next turn. */
export async function poke($: any, id: string) {
  await $.fs.write(`${await dirOf($)}/${pokeName(id)}`, String(await $.clock.now())).catch(() => undefined)
}
/** Whether this session was told so since the last look. */
export async function isPoked($: any, id: string): Promise<boolean> {
  // One look at one file: this runs twice a second in every session.
  const at = await dirOf($).then(d => $.fs.stat(`${d}/${pokeName(id)}`)).then((x: any) => Number(x?.mtimeMs ?? 0), () => 0)
  const was = pokedAt
  pokedAt = at
  return was !== undefined && at !== was && at > 0
}
