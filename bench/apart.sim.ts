// The owner's rule: a button pressed in a terminal acts on terminal sessions alone, one in the app on app sessions alone.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
const CLI = { env: { CLAUDE_CODE_ENTRYPOINT: 'cli' } }
const list = (p: any) => p.tool('TodoWrite', { todos: ['Read', 'Build', 'Test', 'Ship'].map((content, i) => ({ content, status: i < 1 ? 'completed' : i === 1 ? 'in_progress' : 'pending' })) })
async function stage() {
  const w = new World() as any; const app = await w.boot('app'), term = await w.boot('term', CLI), p: any = {}
  for (const id of ['d1', 'd2']) p[id] = await w.boot(id)
  for (const id of ['t1', 't2']) p[id] = await w.boot(id, CLI)
  for (const id of Object.keys(p)) { void p[id].say('Do ' + id, 1e9); await w.advance(800); await list(p[id]) }
  await w.advance(8000); return { w, app, term, p }
}
const rec = (w: any, id: string) => w.val('s:' + id) ?? w.val('t~s:' + id) ?? JSON.parse(w.beats.get(`/c/lanterns/beats/s-${id}.json`)?.v ?? w.beats.get(`/c/lanterns/beats-cli/s-${id}.json`)?.v ?? '{}').value
const D = ['d1', 'd2'], T = ['t1', 't2']
test('each panel lists its own kind alone', async () => {
  const { app, term } = await stage(); const a = await app.text(), t = await term.text()
  for (const id of D) { expect(a).toMatch(new RegExp('\\b' + id + '\\b')); expect(t).not.toMatch(new RegExp('\\b' + id + '\\b')) }
  for (const id of T) { expect(t).toMatch(new RegExp('\\b' + id + '\\b')); expect(a).not.toMatch(new RegExp('\\b' + id + '\\b')) }
})
for (const [from, mine, other] of [['app', D, T], ['term', T, D]] as const) {
  test(`pressed in the ${from === 'app' ? 'app' : 'terminal'}: Pause all, Resume all, sub-agents for all, Clean finished reach every one of its kind and none of the other`, async () => {
    const x = await stage(), panel = (x as any)[from], used = Object.fromEntries(other.map(id => [id, x.p[id].requests]))
    await panel.press('all'); await x.w.advance(9000)
    for (const id of mine) expect([id, rec(x.w, id)?.hold !== undefined]).toEqual([id, true])
    for (const id of other) { expect([id, rec(x.w, id)?.hold]).toEqual([id, undefined]); expect(x.p[id].turn).toBeDefined(); expect(x.p[id].requests).toBeGreaterThan(used[id]!) }
    await panel.press('all'); await x.w.advance(12_000); for (const id of mine) expect([id, rec(x.w, id)?.hold]).toEqual([id, undefined])
    await panel.press('crew-five-all'); await x.w.advance(20_000)
    const told = (id: string) => [...x.p[id].notes, ...x.p[id].submits].filter((n: string) => /run up to \d+ sub-agent/.test(n)).length
    for (const id of mine) expect([id, told(id)]).toEqual([id, 1]); for (const id of other) expect([id, told(id)]).toEqual([id, 0])
    await panel.press('clean'); await x.w.advance(9000)
    const far = from === 'app' ? x.term : x.app; await far.press('card-' + other[0]).catch(() => 0); expect(await far.text()).toContain('1 done')
  })
}
