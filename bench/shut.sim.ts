// A terminal session whose process is gone, paused or in the middle of a reply, stays on the panel and Resume opens it
// again. Undo brings back an archived terminal card.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
import { roster, isDead, type World as Seen } from '../hooks/roster'
import type { Beat } from '../hooks/beat'
setDefaultTimeout(90_000)
const CLI = { env: { CLAUDE_CODE_ENTRYPOINT: 'cli' } }
const list = (p: any) => p.tool('TodoWrite', { todos: ['Read', 'Build', 'Test', 'Ship'].map((content, i) => ({ content, status: i < 1 ? 'completed' : i === 1 ? 'in_progress' : 'pending' })) })

const has = async (panel: any, key: string) => { const f = (x: any): boolean => x?.props?.key === key || (x?.children ?? []).some?.(f) === true; return f(await panel.tree()) }
const NOW = 1_800_000_000_000
const beat = (id: string, over: Partial<Beat>): Beat => ({ v: 1, ver: 3, id, title: id, folder: '', state: 'work', at: NOW - 300_000, moved: NOW - 300_000, startedAt: NOW - 600_000, ms: 0, turn: 0, steps: [], first: 0, helpers: 0, term: true, ...over })
test('a closed terminal session that was paused or mid-reply keeps its card for a day; a finished or archived one does not', () => {
  const beats = [beat('paused', { state: 'hold', hold: { at: NOW - 300_000, isStopped: true, isMidway: true, jobs: [], held: 0 } }), beat('midway', { isMid: true }), beat('idle', { state: 'rest' }), beat('put', { isMid: true, away: NOW - 1000 }), beat('old', { isMid: true, at: NOW - 25 * 3_600_000 })]
  const show = roster({ now: NOW, self: 'me', beats, rows: undefined, idle: new Map(), busy: new Map(), verdicts: new Map(), orders: new Map(), holds: new Map() } as Seen).show
  expect(show.map(b => b.id)).toEqual(['paused', 'midway'])
  expect(show[1]!.isCut).toBe(true)
  expect(beats.filter(b => isDead(b, NOW, 'me')).map(b => b.id)).toEqual(['idle', 'put', 'old'])
})

async function stage() {
  const w = new World() as any; const panel = await w.boot('panel', CLI), p: any = {}
  for (const id of ['t1', 't2']) { p[id] = await w.boot(id, CLI); void p[id].say('Do ' + id, 1e9); await w.advance(800); await list(p[id]) }
  await w.advance(8000); return { w, panel, p }
}

test('Resume on a paused session whose terminal was killed opens it again with --resume, once', async () => {
  const { w, panel, p } = await stage()
  await panel.press('hold-t1'); await w.advance(9000)
  p.t1.kill(); await w.advance(60_000)
  expect(await panel.text()).toContain('Its terminal closed. Resume opens it again')
  w.mod = new Map<string, string>()
  await panel.press('hold-t1'); await w.advance(2000)
  await panel.press('hold-t1').catch(() => 0); await w.advance(2000)
  const asked = [...w.mod.values()].filter((v: any) => String(v).includes('"resume":"t1"'))
  expect(asked.length).toBe(1)
})

test('Undo after Archive puts a terminal card back', async () => {
  const { w, panel } = await stage()
  await panel.press('arch-t2'); await w.advance(5000)
  expect(await has(panel, 'arch-t2')).toBe(false)
  await panel.press('undo'); await w.advance(3000)
  expect(await has(panel, 'arch-t2')).toBe(true)
})
