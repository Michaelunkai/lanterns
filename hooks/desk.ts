// "Archive idle" as far as the desktop app's list goes, from wherever the button stands. The app lists three kinds:
// sessions of its own, sessions that ran in a terminal, which it finds by their transcripts, and the entries that
// Remote Control made of those. The first two go by one mark beside the transcript, written as the Agent SDK writes it:
// the app looks for such marks each time it reads its list, every half minute and whenever you turn to its window. The
// third goes through Claude's own address for it, signed by the session's sign-in, which the host holds and no mod sees.
// Nothing is deleted: the same mark the other way round brings a session back.

export type Listed = { sid: string; dir: string; kind: 'app' | 'cli'; title: string; /** Its entries in Remote Control. */ remote: string[]; mtimeMs: number }
type Entry = { name: string; kind: string; mtimeMs?: number; size?: number }

/** So many at a time, each as soon as one before it is through. */
export async function many<T>(list: readonly T[], most: number, fn: (x: T) => Promise<unknown>): Promise<void> {
  const queue = [...list]
  await Promise.all(Array.from({ length: Math.min(most, queue.length) }, async () => { for (let x = queue.shift(); x !== undefined; x = queue.shift()) await fn(x) }))
}
async function list($: any, path: string): Promise<Entry[]> { const l = await $.fs.list(path).catch(() => []); return Array.isArray(l) ? l : [] }
async function json($: any, path: string): Promise<any> { try { return JSON.parse(String(await $.fs.read(path))) } catch { return undefined } }

/** The app's own sessions that are not archived, by the session id of Claude Code. Its index names the archived ones, so only the others are read. */
async function ownOpen($: any, base: string): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  for (const a of (await list($, base)).filter(x => x.kind === 'dir')) for (const o of (await list($, `${base}/${a.name}`)).filter(x => x.kind === 'dir')) {
    const at = `${base}/${a.name}/${o.name}`, index = await json($, `${at}/archived-sessions.idx`)
    const gone = new Set<string>(Array.isArray(index?.archived) ? index.archived.map(String) : [])
    const files = (await list($, at)).filter(x => /^local_[\w-]+\.json$/.test(x.name) && !gone.has(x.name.slice(0, -5))).sort((x, y) => (y.mtimeMs ?? 0) - (x.mtimeMs ?? 0))
    // Without the index every file would have to be read: then the newest ones do.
    await many(files.slice(0, 60), 12, async f => {
      const s = await json($, `${at}/${f.name}`)
      if (s && s.isArchived !== true && s.archivedInTerminalAtMs === undefined && typeof s.cliSessionId === 'string') out.set(s.cliSessionId, String(s.title ?? ''))
    })
  }
  return out
}

type Head = { kind?: 'app' | 'cli'; remote: string[]; title: string; mtimeMs: number }
/** What a transcript says of its session. It is read once, and its end again when it has grown. */
const heads = new Map<string, Head>()
const PART = 32_768
async function headOf($: any, path: string, f: Entry): Promise<Head> {
  const had = heads.get(path), m = f.mtimeMs ?? 0
  // A run of a script is never listed: what it is does not change.
  if (had && (had.mtimeMs === m || had.kind === undefined)) return had
  const read = async (offset: number) => String(await $.fs.read(path, { offset, length: PART }).catch(() => ''))
  const size = f.size ?? 0, top = await read(0), end = size > PART ? await read(Math.max(PART, size - PART)) : ''
  const from = /"entrypoint":"([\w-]+)"/.exec(top)?.[1]
  const remote = new Set<string>(had?.remote)
  for (const x of `${top}\n${end}`.matchAll(/"bridgeSessionId":"(?:cse|session)_(\w+)"/g)) remote.add('cse_' + x[1])
  const title = [...`${top}\n${end}`.matchAll(/"(?:customTitle|aiTitle)":"((?:[^"\\]|\\.)*)"/g)].at(-1)?.[1] ?? had?.title ?? ''
  const head: Head = { kind: from === 'cli' ? 'cli' : from === 'claude-desktop' ? 'app' : undefined, remote: [...remote], title: title.replace(/\\(.)/g, '$1'), mtimeMs: m }
  if (top !== '') heads.set(path, head)
  return head
}
/** For the tests. */
export const forgetHeads = () => heads.clear()

/** A mark counts while nothing was written in the session since. */
async function isMarked($: any, folder: string, mtimeMs: number): Promise<boolean> { const m = await json($, `${folder}/archived.json`); return m?.archived === true && Date.parse(String(m.at)) >= Math.floor(mtimeMs) }

/** Everything the app lists and has not archived, the newest first. `base`: where the app keeps its own sessions; unset, those are left out. */
export async function listedOnes($: any, root: string, base: string | undefined): Promise<Listed[]> {
  const out: Listed[] = [], own = base ? await ownOpen($, base).catch(() => new Map<string, string>()) : new Map<string, string>()
  await many((await list($, `${root}/projects`)).filter(x => x.kind === 'dir'), 16, async d => {
    const all = await list($, `${root}/projects/${d.name}`), folders = new Set(all.filter(x => x.kind === 'dir').map(x => x.name))
    await many(all.filter(x => x.kind === 'file' && /^[\w-]{8,}\.jsonl$/.test(x.name)), 16, async f => {
      const sid = f.name.slice(0, -6), at = `${root}/projects/${d.name}`
      const head = await headOf($, `${at}/${f.name}`, f), isOwn = own.has(sid)
      if (!isOwn && head.kind !== 'cli') return
      if (folders.has(sid) && (await isMarked($, `${at}/${sid}`, f.mtimeMs ?? 0))) return
      out.push({ sid, dir: d.name, kind: isOwn ? 'app' : 'cli', title: own.get(sid) || head.title || 'a session with no name', remote: isOwn ? [] : head.remote, mtimeMs: f.mtimeMs ?? 0 })
    })
  })
  return out.sort((a, b) => b.mtimeMs - a.mtimeMs)
}

/** The sessions whose process is alive, and what they say of themselves. Where the processes cannot be read, all that are noted down count as alive. */
export async function liveOnes($: any, root: string, platform: string): Promise<Map<string, { isBusy: boolean }>> {
  const files = (await list($, `${root}/sessions`)).filter(x => /^\d+\.json$/.test(x.name)), out = new Map<string, { isBusy: boolean }>()
  if (files.length === 0) return out
  const r = await $.process.run(platform === 'windows' ? ['C:\\Windows\\System32\\tasklist.exe', '/FI', 'IMAGENAME eq claude.exe', '/FO', 'CSV', '/NH'] : ['ps', '-eo', 'pid='], { timeoutMs: 10_000 }).catch(() => undefined)
  const pids = new Set(r?.exitCode === 0 ? [...String(r.stdout ?? '').matchAll(platform === 'windows' ? /^"[^"]*","(\d+)"/gm : /(\d+)/g)].map(x => x[1]!) : [])
  await many(files, 16, async f => {
    const s = await json($, `${root}/sessions/${f.name}`)
    if (typeof s?.sessionId === 'string' && (pids.size === 0 || pids.has(f.name.slice(0, -5)))) out.set(s.sessionId, { isBusy: s.status !== 'idle' })
  })
  return out
}

const HOST = 'https://api.anthropic.com/v1/code/sessions/'
/** Archives one of them, or brings it back. Says why not, or nothing once it is done. */
export async function setListed($: any, root: string, x: Pick<Listed, 'sid' | 'dir' | 'remote'>, isAway: boolean, sign: { handle: string } | null | undefined): Promise<string | undefined> {
  try {
    await $.fs.write(`${root}/projects/${x.dir}/${x.sid}/archived.json`, JSON.stringify({ archived: isAway, at: new Date(await $.clock.now()).toISOString(), by: 'sdk' }))
  } catch (err) {
    return String((err as Error)?.message ?? err).slice(0, 120)
  }
  let why: string | undefined
  if (sign?.handle) await many(x.remote, 4, async id => {
    const r = await $.http.fetch(`${HOST}${encodeURIComponent(id)}/${isAway ? 'archive' : 'unarchive'}`, { method: 'POST', auth: sign.handle, body: '{}', headers: { 'content-type': 'application/json', 'anthropic-version': '2023-06-01', 'anthropic-beta': 'ccr-byoc-2025-07-29' }, timeoutMs: 20_000 }).catch((err: unknown) => ({ status: 0, text: String(err) }))
    // One that is archived already, or that is gone, needs nothing more.
    if (!(r?.status >= 200 && r.status < 300) && r?.status !== 409 && r?.status !== 404) why = `its Remote Control entry stayed (${r?.status || 'no answer'})`
  })
  return why
}
