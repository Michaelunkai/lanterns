// Every session of the mod writes to one store, and a write that meets another is refused at once
// ("Lock file is already being held"). These try again a few times, a little later each time.
const BUSY = /Lock file|already being held|EBUSY|EPERM|malformed|Unexpected EOF|JSON Parse/i
/** When a write or read last met another session's. For ten minutes after, everything here goes slower. */
export const jam = { at: 0 }
export async function put($: any, key: string, value: unknown, options?: unknown): Promise<any> {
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
      return (await $.store.keys()) as string[]
    } catch (err) {
      if (!BUSY.test(String(err))) throw err
      jam.at = await $.clock.now()
      if (i >= 7) throw err
      await $.clock.sleep(30 + 45 * i + Math.floor(Math.random() * 40))
    }
  }
}
