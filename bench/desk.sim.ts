// "Archive idle" in the desktop app's list: what runs, waits or is paused stays, all else goes, and comes back with Undo.
import { beforeEach, expect, test } from 'bun:test'
import { forgetHeads, listedOnes, liveOnes, setListed } from '../hooks/desk'
const NOW = 1_800_000_000_000, R = '/c', B = '/app', id = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`
let files: Map<string, { v: string; m: number }>, posts: string[], status: number, alive: number[]
const put = (p: string, v: unknown, m = NOW - 60_000) => files.set(p, { v: typeof v === 'string' ? v : JSON.stringify(v), m })
const $: any = {
  clock: { now: async () => NOW }, process: { run: async () => ({ exitCode: 0, stdout: alive.map(p => `"claude.exe","${p}","Console","1","9 K"`).join('\r\n') }) },
  fs: {
    read: async (p: string, o?: any) => { const f = files.get(p); if (!f) throw new Error('ENOENT'); return o ? f.v.slice(o.offset, o.offset + o.length) : f.v }, write: async (p: string, v: string) => void files.set(p, { v, m: NOW }),
    list: async (p: string) => { const out = new Map<string, any>(); for (const [k, f] of files) if (k.startsWith(p + '/')) { const [name, ...more] = k.slice(p.length + 1).split('/'); out.set(name!, more.length ? { name, kind: 'dir' } : { name, kind: 'file', size: f.v.length, mtimeMs: f.m }) } if (!out.size) throw new Error('ENOENT'); return [...out.values()] },
  },
  http: { fetch: async (url: string, o: any) => { posts.push(`${url.split('/sessions/')[1]} ${o.auth}`); return { status } } },
}
const session = (i: number, from: string, more = '') => put(`${R}/projects/p${i % 3}/${id(i)}.jsonl`, `{"type":"user","entrypoint":"${from}"}\n{"type":"bridge-session","bridgeSessionId":"cse_${i}"}\n{"customTitle":"Made up ${i}"}\n${more}`)
beforeEach(() => { files = new Map(); posts = []; status = 200; alive = []; forgetHeads() })
test('60 terminal sessions and 4 of the app are found, a run of a script, an archived one and a foreign one are not', async () => {
  for (let i = 0; i < 60; i++) session(i, 'cli')
  for (let i = 60; i < 70; i++) { session(i, 'claude-desktop'); put(`${B}/acc/org/local_${i}.json`, { cliSessionId: id(i), title: 'App ' + i, isArchived: false }) }
  put(`${B}/acc/org/archived-sessions.idx`, { v: 1, archived: [64, 65, 66, 67, 68, 69].map(i => 'local_' + i) }); session(80, 'sdk-cli'); session(81, 'cli'); put(`${R}/projects/p0/${id(81)}/archived.json`, { archived: true, at: new Date(NOW).toISOString() })
  const l = await listedOnes($, R, B); expect([l.filter(x => x.kind === 'cli').length, l.filter(x => x.kind === 'app').map(x => x.title).sort()]).toEqual([60, ['App 60', 'App 61', 'App 62', 'App 63']])
  expect((await listedOnes($, R, undefined)).length).toBe(60); expect(l.find(x => x.sid === id(7))).toMatchObject({ remote: ['cse_7'], title: 'Made up 7' })
})
test('archived it is gone from the list, a message after that brings it back, and so does Undo', async () => {
  session(1, 'cli'); const [x] = await listedOnes($, R, B); expect(await setListed($, R, x!, true, { handle: 'h' })).toBeUndefined(); expect(posts).toEqual(['cse_1/archive h']); expect(await listedOnes($, R, B)).toEqual([])
  files.get(`${R}/projects/p1/${id(1)}.jsonl`)!.m = NOW + 5000; expect((await listedOnes($, R, B)).length).toBe(1)
  files.get(`${R}/projects/p1/${id(1)}.jsonl`)!.m = NOW - 5000; await setListed($, R, x!, false, { handle: 'h' }); expect(posts[1]).toBe('cse_1/unarchive h'); expect((await listedOnes($, R, B)).length).toBe(1)
})
test('a Remote Control entry that does not go is said, one that is gone already is not', async () => {
  session(1, 'cli'); const [x] = await listedOnes($, R, B); for (const [s, bad] of [[409, false], [404, false], [500, true]] as const) { status = s; expect((await setListed($, R, x!, true, { handle: 'h' })) !== undefined).toBe(bad) }
})
test('only a living process counts as running; where that cannot be read, all do', async () => {
  for (const p of [11, 12]) put(`${R}/sessions/${p}.json`, { sessionId: 's' + p, status: p === 11 ? 'busy' : 'idle' }); alive = [11]
  expect([...(await liveOnes($, R, 'windows'))]).toEqual([['s11', { isBusy: true }]]); alive = []; expect((await liveOnes($, R, 'windows')).size).toBe(2)
})
