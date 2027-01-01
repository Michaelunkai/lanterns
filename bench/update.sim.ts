// Updates that arrive by themselves, in the stand-in: a release is published while sessions run.
// The releases are built from this very code with another version number and a key made for the test.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { World } from './world'
import { isNewer, readManifest } from '../hooks/update'
setDefaultTimeout(60_000)
const here = fileURLToPath(new URL('../hooks/', import.meta.url))
const pair = generateKeyPairSync('rsa', { modulusLength: 3072 })
const other = generateKeyPairSync('rsa', { modulusLength: 3072 })
const pub = Buffer.from(pair.publicKey.export({ format: 'jwk' }).n as string, 'base64url').toString('hex')
const sum = (t: string) => createHash('sha256').update(t).digest('hex')
type Files = Record<string, string>
function build(v: string, edit = (t: string) => t): Files {
  const n = 'v' + v.replace(/\./g, '_'), out: Files = { 'hooks/hooks.json': '{"modules":["./register.ts"]}', '.claude-plugin/plugin.json': JSON.stringify({ name: 'lanterns', version: v }) }
  for (const f of readdirSync(here).filter(f => f.endsWith('.ts'))) {
    const t = readFileSync(here + f, 'utf8')
    if (f === 'register.ts') out['hooks/register.ts'] = edit(t.replace(/const VERSION = '[\d.]+'/, `const VERSION = '${v}'`).replace(/from '\.\//g, `from './${n}/`))
    else out[`hooks/${n}/${f}`] = f === 'update.ts' ? t.replace(/export const KEY = '.*'/, `export const KEY = '${pub}'`) : t
  }
  return out
}
function release(files: Files, v: string, o: { key?: typeof pair; engine?: string; harm?: (f: Files) => void } = {}) {
  const manifest = JSON.stringify({ name: 'lanterns', version: v, engine: o.engine ?? '2.1.335', news: 'something you asked for', files: Object.fromEntries(Object.entries(files).map(([p, t]) => [p, sum(t)])) })
  const signature = sign('sha256', Buffer.from(manifest), (o.key ?? pair).privateKey).toString('hex')
  const sent = { ...files }
  o.harm?.(sent)
  const head = sum(manifest + signature).slice(0, 40)
  return (url: string) => (url.endsWith('/info/refs?service=git-upload-pack') ? { ok: true, status: 200, text: `001e# service=git-upload-pack\n0000015a${head} HEAD\0multi_ack\n003d${head} refs/heads/main\n0000` } : url.endsWith(`/${head}/release/latest.json`) ? { ok: true, status: 200, text: JSON.stringify({ manifest, signature }) } : url.endsWith(`/${head}/release/lanterns.json`) ? { ok: true, status: 200, text: JSON.stringify({ manifest, signature, files: sent }) } : { ok: false, status: 404, text: '' })
}
/** Two sessions at work and one at rest on version `v`, in a folder that loads again when its entry changes. */
async function start(v = '1.0.0', o: { isLate?: boolean } = {}) {
  const w = new World()
  w.mod = new Map(Object.entries(build(v)))
  let n = 0
  const shelf = mkdtempSync(tmpdir() + '/lanterns-')
  const lay = () => {
    const dir = `${shelf}/${++n}`
    for (const [p, t] of w.mod!) { if (!p.startsWith('hooks/')) continue; mkdirSync(`${dir}/${p.slice(0, p.lastIndexOf('/'))}`, { recursive: true }); writeFileSync(`${dir}/${p}`, t) }
    return dir + '/hooks'
  }
  let dir = lay()
  w.dirOf = () => dir
  const swaps: string[] = []
  w.onSwap = () => {
    dir = lay()
    swaps.push(JSON.parse(w.mod!.get('.claude-plugin/plugin.json')!).version)
    // As documented: a session that takes messages loads the change by itself. One that cannot be loaded leaves the old code in charge.
    // Late: one in a reply only once that reply has ended. One at rest loads it at once, also with no message:
    // seen in the desktop app, a resting session ran a newly installed version one second after its files changed.
    for (const p of w.procs.values()) if (p.alive) {
      const mine = dir
      const go = () => { if (mine !== dir || !p.alive) return; if (!o.isLate || !p.turn) void p.update(dir).catch(() => 0); else w.after(300, go) }
      w.after(400, go)
    }
  }
  w.onReload = p => { const mine = dir; w.after(200, () => void (p.alive && p.update(mine).catch(() => 0))) }
  const a = await w.boot('a'), b = await w.boot('b'), c = await w.boot('c')
  w.web = release(build(v), v)
  void a.say('Build it'); void b.say('Test it')
  await w.advance(8000)
  const on = (id: string) => String(w.val('s:' + id).app).split('@')[0]
  return { w, a, b, c, on, swaps }
}
test('a release reaches every session by itself within two minutes, in the middle of their replies', async () => {
  const { w, a, on, swaps } = await start()
  const asked = a.requests
  w.web = release(build('1.0.1'), '1.0.1')
  await w.advance(80_000)
  expect(['a', 'b', 'c'].map(on)).toEqual(['1.0.1', '1.0.1', '1.0.1'])
  expect(swaps).toEqual(['1.0.1'])
  expect(a.turn).toBeDefined()
  expect(a.requests).toBeGreaterThan(asked)
  expect(a.prompts).toEqual(['Build it'])
  expect(await a.text()).toContain('New in 1.0.1: something you asked for')
  await a.press('news')
  expect(await a.text()).not.toContain('New in 1.0.1')
  await w.advance(620_000)
  expect([...w.mod!.keys()].filter(k => /v1_0_0|\.last|\.next/.test(k))).toEqual([])
})
test('one session looks for all, once a minute, and leaves a server alone that refuses', async () => {
  const { w } = await start()
  w.web = release(build('1.0.0'), '1.0.0')
  await w.advance(120_000); w.fetched = []
  await w.advance(600_000)
  expect(w.fetched.length).toBeGreaterThanOrEqual(8)
  expect(w.fetched.length).toBeLessThanOrEqual(11)
  expect(w.fetched.every(u => u.startsWith('https://github.com/Michaelunkai/lanterns.git/'))).toBe(true)
  w.web = () => ({ ok: false, status: 429, text: '' })
  await w.advance(120_000); w.fetched = []
  await w.advance(3_600_000)
  expect(w.fetched.length).toBeLessThanOrEqual(6)
})
test('what is not signed, not whole, older or outside the folder never gets in', async () => {
  const { w, on, swaps } = await start()
  const next = build('1.0.1')
  for (const web of [
    release(next, '1.0.1', { key: other }),
    release(next, '1.0.1', { harm: f => { f['hooks/register.ts'] += '\n// more' } }),
    release(next, '1.0.1', { harm: f => { delete f['hooks/v1_0_1/view.ts'] } }),
    release({ ...next, 'hooks/../../other/x.ts': 'x' }, '1.0.1'),
    release({ ...next, '../../settings.json': '{}' }, '1.0.1'),
    release(build('0.9.9'), '0.9.9'),
    release(next, '1.0.1', { engine: '9.0.0' }),
    () => ({ ok: true, status: 200, text: '<html>' }),
  ]) { w.web = web; w.store.delete('upd'); await w.advance(70_000) }
  expect(swaps).toEqual([])
  expect(on('a')).toBe('1.0.0')
})
test('a release that does not load is taken back, the old one goes on and says so, and it is not tried again', async () => {
  const { w, a, on, swaps } = await start()
  w.web = release(build('1.0.1', t => t + '\nthrow new Error("broken")\n'), '1.0.1')
  await w.advance(75_000)
  expect(on('a')).toBe('1.0.0')
  if (a.turn) { a.turn.isAborted = true; a.turn.stop?.() }
  await w.advance(21_000)
  void a.say('Go on')
  await w.advance(8000); await a.finish('Done.'); await w.advance(40_000); void a.say('More'); await w.advance(20_000)
  expect(swaps).toEqual(['1.0.1', '1.0.0'])
  expect(a.turn).toBeDefined()
  expect(await a.text()).toContain('1.0.1 was not taken')
  await w.advance(300_000)
  expect(swaps.length).toBe(2)
  w.web = release(build('1.0.2'), '1.0.2')
  await w.advance(80_000)
  expect(on('a')).toBe('1.0.2')
})
test('a release that loads and then fails at its start gives way to the one before', async () => {
  const { w, a, b, on, swaps } = await start()
  // The stand-in does not skip a hook that fails, as the app does, so nothing runs meanwhile.
  for (const p of [a, b]) { p.turn.isAborted = true; p.turn.stop?.() }
  w.web = release(build('1.0.1', t => t.replace("const now = await $.clock.now()\n  loadedAt = now", "throw new Error('no start')\n  const now = 0\n  loadedAt = now")), '1.0.1')
  await w.advance(100_000)
  expect(swaps).toEqual(['1.0.1', '1.0.0'])
  expect(on('a')).toBe('1.0.0')
})
test('cut off while it writes, another session finishes the job', async () => {
  const { w, on } = await start()
  w.web = release(build('1.0.1'), '1.0.1')
  for (const p of w.procs.values()) { const k = p; w.after(1, () => 0); void k }
  // Whichever session writes first is closed in the middle of it.
  const put = w.mod!.set.bind(w.mod!); let n = 0
  w.mod!.set = ((k: string, v: string) => { if (++n === 4) { const p = w.procs.get(['a', 'b', 'c'].find(i => w.procs.get(i).alive)!); p.kill() } return put(k, v) }) as any
  await w.advance(150_000)
  expect(['b', 'c'].map(on)).toEqual(['1.0.1', '1.0.1'])
})
test('turned off, nothing is fetched; and versions compare as numbers', async () => {
  const { w, a } = await start()
  await w.advance(2000)
  await a.press('updates'); w.fetched = []
  await w.advance(300_000)
  expect(w.fetched).toEqual([])
  expect(isNewer('0.10.0', '0.9.9')).toBe(true)
  expect(isNewer('0.7.0', '0.7.0')).toBe(false)
  expect(await readManifest('{"manifest":"{}","signature":"ab"}', '0.1.0')).toContain('signature')
})

test('long replies that go on for half an hour do not make a good release look broken: each session takes it by itself when its reply ends', async () => {
  const { w, a, b, c, on, swaps } = await start('1.0.0', { isLate: true })
  w.web = release(build('1.0.1'), '1.0.1')
  await w.advance(1_800_000)
  expect(swaps).toEqual(['1.0.1']); expect(on('a')).toBe('1.0.0'); expect(a.turn).toBeDefined()
  expect(await a.text()).toContain('It does so by itself when the present reply ends')
  // The one at rest is sent nothing for it (no reload command is run any more): here it takes it with your next message.
  // At rest it may take it at once; either way nothing is sent to it.
  expect(c.prompts).toEqual([])
  void c.say('Hello'); await w.advance(8000); expect(on('c')).toBe('1.0.1')
  await a.finish('Done.'); await w.advance(8000); expect(on('a')).toBe('1.0.1')
  await b.finish('Done too.'); await w.advance(8000); expect(on('b')).toBe('1.0.1'); expect(swaps).toEqual(['1.0.1'])
})
test('a still newer release takes the place of one that nobody has loaded yet', async () => {
  const { w, a, on, swaps } = await start('1.0.0', { isLate: true })
  w.web = release(build('1.0.1'), '1.0.1'); await w.advance(120_000)
  w.web = release(build('1.0.2'), '1.0.2'); await w.advance(400_000)
  expect(swaps).toEqual(['1.0.1', '1.0.2']); await a.finish('Done.'); await w.advance(8000); expect(on('a')).toBe('1.0.2')
})
test('installed by hand while an update waits: the next one still comes', async () => {
  const { w, on } = await start('1.0.0')
  w.store.set('upd', { v: { next: 0, state: 'trying', from: '0.9.0', to: '0.9.5', at: w.now - 9000 }, n: 99 })
  w.web = release(build('1.0.1'), '1.0.1'); await w.advance(130_000); expect(on('a')).toBe('1.0.1')
})
test('when GitHub does not answer, the panel says so and Try again works', async () => {
  const { w, a, on } = await start('1.0.0')
  w.web = () => ({ ok: false, status: 503, text: '' }); await w.advance(400_000); expect(await a.text()).toContain('New versions cannot be read right now: the server answered 503')
  w.web = release(build('1.0.1'), '1.0.1'); await a.press('look-now'); await w.advance(60_000); expect(on('a')).toBe('1.0.1')
})
test('a good look that finds nothing new ends the warning, and a failed look never waits longer than five minutes', async () => {
  const { w, a, on } = await start('1.0.0')
  const good = release(build('1.0.0'), '1.0.0')
  w.web = good; await w.advance(130_000)
  // Two looks fail, then the same list answers again: nothing new, but the server was read.
  w.web = () => ({ ok: false, status: 503, text: '' }); await w.advance(200_000)
  expect(w.val('upd').fails).toBeGreaterThan(1)
  w.web = good; await a.press('look-now'); w.store.set('upd', { v: { ...w.val('upd'), fails: 7 }, n: 999 }); await w.advance(130_000)
  expect(w.val('upd').fails ?? 0).toBe(0)
  expect(await a.text()).not.toContain('New versions cannot be read right now')
  // The count begins again, so one more bad look is one look and waits one minute, not half an hour.
  w.web = () => ({ ok: false, status: 503, text: '' }); await w.advance(65_000)
  expect(w.val('upd').fails).toBe(1)
  w.web = release(build('1.0.1'), '1.0.1'); await w.advance(140_000)
  expect(on('a')).toBe('1.0.1')
})
test('the line about the last update never names a version that is not the running one', async () => {
  const { w, a } = await start('1.0.0')
  w.web = release(build('1.0.0'), '1.0.0'); await w.advance(70_000)
  // What an older self-update left behind, after a newer version was put here by hand.
  w.store.set('upd', { v: { ...w.val('upd'), last: { v: '0.9.2', at: w.now - 3_600_000 } }, n: 999 }); await w.advance(20_000)
  expect(await a.text()).not.toContain('Updated to 0.9.2')
})
test('a session in a long reply shows the panel of the newest version, and its presses work', async () => {
  const { w, a, b, c, on } = await start('1.0.0', { isLate: true })
  w.web = release(build('1.0.1'), '1.0.1'); await w.advance(120_000)
  // The one at rest takes it with its next message, and is at rest again after it.
  void c.say('Hello'); await w.advance(8000); await c.finish('Hi.'); await w.advance(8000)
  for (let i = 0; i < 20; i++) { await a.tree(); await w.advance(1000) }
  expect([on('a'), on('c')]).toEqual(['1.0.0', '1.0.1']); expect(a.turn).toBeDefined()
  expect(await a.text()).toContain('Lanterns 1.0.1, in 0 of 2 running sessions')
  await a.press('hold-b'); for (let i = 0; i < 8; i++) { await a.tree(); await w.advance(1000) }
  expect(w.val('s:b').hold?.isStopped).toBe(true); expect(await a.text()).toContain('Resume')
  await a.press('card-a'); for (let i = 0; i < 4; i++) { await a.tree(); await w.advance(1000) }
  expect(await c.text()).not.toContain('You are in this session.\nYou are'); expect(await a.text()).toContain('You are in this session.')
  await a.type('b', 'Also this'); for (let i = 0; i < 4; i++) { await a.tree(); await w.advance(1000) }
  expect([...w.store.values()].filter((x: any) => x.v?.text === 'Also this').length).toBe(1)
  // The one that draws goes away: the older one shows its own panel again, and nothing of the drawing stays behind.
  // (Paused, b came to rest and took the new version too.)
  c.kill(); b.kill(); for (let i = 0; i < 15; i++) { await a.tree(); await w.advance(1000) }
  expect(await a.text()).toContain('Lanterns 1.0.0')
  await a.finish('Done.'); await w.advance(8000); expect(on('a')).toBe('1.0.1'); await w.advance(60_000)
  expect([...w.store.keys()].filter(k => /^f[qat]:/.test(k))).toEqual([])
}, 60_000)
