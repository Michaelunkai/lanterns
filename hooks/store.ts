// Every session of the mod writes to one store, and a write that meets another is refused at once
// ("Lock file is already being held"). These try again a few times, a little later each time.
const BUSY = /Lock file|already being held|EBUSY|EPERM/i
export async function put($: any, key: string, value: unknown, options?: unknown): Promise<any> {
  for (let i = 0; ; i++) {
    try {
      return options === undefined ? await $.store.set(key, value) : await $.store.set(key, value, options)
    } catch (err) {
      if (i >= 7 || !BUSY.test(String(err))) throw err
      await $.clock.sleep(30 + 45 * i + Math.floor(Math.random() * 40))
    }
  }
}
export async function drop($: any, key: string, options?: unknown): Promise<any> {
  for (let i = 0; ; i++) {
    try {
      return options === undefined ? await $.store.delete(key) : await $.store.delete(key, options)
    } catch (err) {
      if (i >= 7 || !BUSY.test(String(err))) throw err
      await $.clock.sleep(30 + 45 * i + Math.floor(Math.random() * 40))
    }
  }
}
