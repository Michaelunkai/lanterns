// A panel always names the session it stands in, also once that one is over, and a session keeps one colour for life (seen 2027-01-01:
// the window of the finished "format" named only "Lanterns", in the colour that had been its own).
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
const all = (x: any): any[] => [x, ...(Array.isArray(x?.children) ? x.children.flatMap(all) : [])]
const words = (x: any): string => (typeof x === 'string' ? x : [x?.props?.alt ?? '', ...(Array.isArray(x?.children) ? x.children.map(words) : [])].join(''))
const colour = (x: any) => all(x).map(y => y?.props?.color ?? /fill="(#\w{6})"/.exec(String(y?.props?.source ?? ''))?.[1]).find(Boolean)
const draws = async (p: any) => [await p.tree(200), await p.tree(50), await p.term(160), await p.term(60)]
const row = (t: any) => all(t).find(x => (x?.props?.key ?? x?.key) === 'names')
const start = async (w: any, id: string) => { const p = await w.boot(id); void p.say('Do it ' + id, 1e9, undefined, true); await w.advance(500); await p.tool('TodoWrite', { todos: [{ content: 'One', status: 'in_progress' }, { content: 'Two', status: 'pending' }] }); await w.advance(2500); return p }
test('finished, its own panel still names it first, as finished, and the other one keeps its colour everywhere', async () => {
  const w = new World() as any, a = await start(w, 'a'), b = await start(w, 'b'); await w.advance(5000)
  const was = new Map<string, string>(); for (const t of await draws(a)) { const names = row(t).children; expect(words(names[0])).toContain('Session a · here'); for (const x of names) was.set(words(x).replace(' · here', ''), colour(x)) }
  await a.tool('TodoWrite', { todos: [{ content: 'One', status: 'completed' }, { content: 'Two', status: 'completed' }] }); await a.finish('All of it is done.'); await w.advance(90_000)
  for (const t of await draws(a)) { const names = row(t).children; expect(words(names[0])).toBe('Session a · here, finished'); expect(colour(names[0])).toBe(was.get('Session a')!); expect(words(names[1])).toBe('Session b'); expect(colour(names[1])).toBe(was.get('Session b')!) }
  for (const t of await draws(b)) { const names = row(t).children; expect(words(names[0])).toBe('Session b · here'); expect(colour(names[0])).toBe(was.get('Session b')!) }
  // A newcomer takes none of theirs, and a restart changes nothing.
  const c = await start(w, 'c'); await w.advance(5000); const hue = (id: string) => w.val('s:' + id).hue; expect(new Set(['a', 'b', 'c'].map(hue)).size).toBe(3)
  const h = hue('b'); await w.boot('b'); await w.advance(8000); expect(hue('b')).toBe(h); void c
})
test('alone and at rest, the panel names its session too; twelve that come and go never change a colour', async () => {
  const w = new World() as any, a = await w.boot('a'); await w.advance(5000); for (const t of await draws(a)) expect(words(row(t))).toContain('here')
  const seen = new Map<string, number>(); for (let i = 0; i < 12; i++) { const p = await start(w, 's' + i); await w.advance(3000); if (i % 3 === 0) { await p.finish('Done.'); await w.advance(20_000) } for (let j = 0; j <= i; j++) { const h = w.val('s:s' + j)?.hue; if (h === undefined) continue; if (seen.has('s' + j)) expect([j, h]).toEqual([j, seen.get('s' + j)!]); seen.set('s' + j, h) } }
  expect(new Set(seen.values()).size).toBe(12)
})
