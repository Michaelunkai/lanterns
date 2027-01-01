// A session that works is on the panel, also where this mod wrote nothing in it: Claude Code's own list names it.
import { expect, test } from 'bun:test'
import { beatOf, listedIn, missingIn, withShells, type Listed } from '../hooks/listed'
import { easel } from '../hooks/relay'
import { roster } from '../hooks/roster'
import { terminalUi } from '../hooks/term'
import { draw } from '../hooks/view'
import { model, NOW } from './drawn'

const acts = new Proxy({}, { get: () => () => undefined }) as any
const says = (n: any): string => (typeof n === 'string' ? n : (n?.c ?? []).map(says).join(' '))
const find = (n: any, key: string): any => (n?.p?.key === key ? n : (n?.c ?? []).map((x: any) => (typeof x === 'string' ? undefined : find(x, key))).find(Boolean))
const one = (over: Partial<Listed> = {}): Listed => ({ pid: 7, sessionId: 'lost', cwd: 'C:\\Users\\x\\.claude', name: 'lanterns', kind: 'interactive', status: 'busy', startedAt: NOW - 600_000, updatedAt: NOW - 500_000, statusUpdatedAt: NOW - 500_000, ...over })
const beat = (over: any = {}) => ({ ...beatOf(one({ sessionId: 'b1', name: 'other' }), NOW), isListed: undefined, ver: 't', ...over })

test('its file is read, and a broken one is nothing', () => {
  expect(listedIn(JSON.stringify(one()))?.name).toBe('lanterns')
  for (const t of ['', '{', '{}', '{"pid":1}', 'null']) expect(listedIn(t)).toBeUndefined()
})
test('missing is one at work that no living record stands for', () => {
  const is = (l: Listed, beats: any[]) => missingIn([l], beats, NOW, 75_000).length === 1
  expect(is(one(), [beat()])).toBe(true); expect(is(one({ status: 'shell' }), [])).toBe(true); expect(is(one({ kind: 'bg' }), [])).toBe(true)
  expect(is(one(), [beat({ id: 'lost' })])).toBe(false)
  // After a /resume: the record has the old id, and says the new one, or in an old version only has the same name and folder.
  expect(is(one(), [beat({ sid: 'lost' })])).toBe(false); expect(is(one(), [beat({ title: 'lanterns', cwd: 'c:/users/x/.claude/' })])).toBe(false)
  expect(is(one(), [beat({ title: 'lanterns', cwd: 'D:/else' })])).toBe(true)
  // Its record fell silent: then the list speaks for it.
  expect(is(one(), [beat({ id: 'lost', at: NOW - 200_000 })])).toBe(true)
  for (const x of [{ status: 'idle' }, { kind: 'headless' }, { startedAt: NOW - 5000 }]) expect(is(one(x), [])).toBe(false)
})
test('it stands in the pile and has a card, with its name, its steps and a time to come', () => {
  const m = model(1), b = { ...beatOf(one(), NOW, { doing: 'Running every test' }), steps: [{ id: 1, text: 'One', status: 'done' }, { id: 2, text: 'Two', status: 'now' }, { id: 3, text: 'Three', status: 'todo' }] } as any
  const { show } = roster({ now: NOW, self: m.self, beats: [...m.beats, b], rows: undefined, idle: new Map(), busy: new Map(), verdicts: new Map(), orders: new Map(), holds: new Map() })
  expect(show.map(x => x.id)).toContain('lost')
  m.beats = show; const tree = draw(terminalUi(easel().ui), m, 90, 'dock', acts), line = says(find(tree, 'run-lost'))
  for (const w of ['lanterns', '1/3', 'Running']) expect(line).toContain(w)
  expect(find(tree, 'box-lost')).toBeDefined()
  expect(beatOf(one({ status: 'waiting' }), NOW).state).toBe('ask')
})
test('one whose panel was loaded anew while a command of it runs in the background stays on the panel', () => {
  const b = beat({ id: 'lost', state: 'rest', jobs: undefined, moved: NOW - 300_000, doing: undefined }), on = [one({ status: 'shell' })]
  const show = (beats: any[]) => roster({ now: NOW, self: 'me', beats, rows: undefined, idle: new Map(), busy: new Map(), verdicts: new Map(), orders: new Map(), holds: new Map() }).show.map(x => x.id)
  expect(show([b])).toEqual([]); expect(show(withShells([b], on))).toEqual(['lost']); expect(show(withShells([{ ...b, id: 'old', sid: 'lost' }], on))).toEqual(['old'])
  // Idle by Claude Code's word, paused, or put away: left as it is.
  for (const x of [withShells([b], [one({ status: 'idle' })])[0], withShells([{ ...b, hold: {} }], on)[0], withShells([{ ...b, away: 1 }], on)[0]]) expect(x!.jobs).toBeUndefined()
})
