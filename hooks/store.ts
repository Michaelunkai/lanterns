// Every session of the mod writes to one store, and a write that meets another is refused at once
// ("Lock file is already being held"). These try again a few times, a little later each time.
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
/** For the tests, where one process stands in for many sessions. */
export const forgetKind = () => { kind = undefined }
async function named($: any, key: string): Promise<string> {
  return !SHARED.has(key) && (await isInTerminal($)) ? MARK + key : key
}

export async function put($: any, key: string, value: unknown, options?: unknown): Promise<any> {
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
export async function keysIn($: any): Promise<string[]> {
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
