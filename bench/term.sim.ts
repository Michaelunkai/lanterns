// Sessions in a terminal: their own keys in the store, the panel drawn in characters, the strip for a narrow pane.
import { expect, test } from 'bun:test'
import type { Beat } from '../hooks/beat'
import { band, rowsFor } from '../hooks/band'
import { easel } from '../hooks/relay'
import { roster, type Row, type World } from '../hooks/roster'
import { typedSteps } from '../hooks/demand'
import { aheadOf, bar, sprite, stepBar, terminalUi, termRace, tileOf } from '../hooks/term'
import { draw } from '../hooks/view'
import { model, NOW } from './drawn'

const acts = new Proxy({}, { get: () => () => undefined }) as any
const walk = (n: any, f: (x: any) => void) => { if (n && typeof n === 'object') { f(n); n.c?.forEach((x: any) => walk(x, f)) } }
const all = (tree: any) => { const list: any[] = []; walk(tree, x => list.push(x)); return list }
const textOf = (n: any): string => (typeof n === 'string' ? n : (n?.c ?? []).map(textOf).join(''))
const words = (tree: any) => all(tree).flatMap(x => (x.c ?? []).filter((s: unknown) => typeof s === 'string')).join('\n')
const buttons = (tree: any) => all(tree).filter(x => x.t === 'Button').map(x => x.p.key as string)
const kit = () => { const { ui } = easel(); const T = (text: string, p: Record<string, unknown> = {}) => ui.Text!({ ...p, children: [text] }); return { Box: ui.Box, T, c: { line: 'l', soft: 's', text: 't', card: 'k', ask: 'a', hold: 'h' }, look: 'dark' as const } }

// ---------- the store ----------

let copies = 0
/** Each session is a process of its own: it has its own copy of the module, and only the store is one. */
const shared = async () => {
  const map = new Map<string, unknown>()
  const session = async (surface: string | undefined, entry = '') => {
    const { drop, forgetKind, isInTerminal, keysIn, put, take } = (await import(`../hooks/store.ts?copy=${++copies}`)) as typeof import('../hooks/store')
    let now = NOW
    const $ = {
      session: { surfaces: async () => (surface ? [surface] : []) }, env: { get: async () => entry }, clock: { now: async () => (now += 1000), sleep: async () => {} },
      store: { set: async (k: string, v: unknown) => { map.set(k, v) }, get: async (k: string) => map.get(k), delete: async (k: string) => { map.delete(k) }, keys: async () => [...map.keys()] },
    }
    // One process stands in for many sessions: each call starts as its own.
    const as = <A extends unknown[]>(f: ($: any, ...a: A) => Promise<any>) => (...a: A) => { forgetKind(); return f($, ...a) }
    return { put: as(put), take: as(take), drop: as(drop), keys: as(keysIn), isTerm: as(isInTerminal) }
  }
  return { map, term: await session('terminal'), desk: await session('desktop'), session }
}

test('where it is drawn says what it is, and before that how it was started', async () => {
  const { session } = await shared()
  expect(await (await session('terminal')).isTerm()).toBe(true)
  expect(await (await session('desktop', 'cli')).isTerm()).toBe(false)
  expect(await (await session(undefined, 'cli')).isTerm()).toBe(true)
  expect(await (await session(undefined, 'claude-desktop')).isTerm()).toBe(false)
})
test('a terminal session and a desktop session never see each other’s keys', async () => {
  const { term, desk } = await shared()
  await term.put('s:a', 'T')
  expect(await desk.keys()).toEqual([])
  expect(await desk.take('s:a')).toBeUndefined()
  await desk.put('s:b', 'D')
  expect(await term.keys()).toEqual(['s:a'])
  expect(await term.take('s:b')).toBeUndefined()
  expect(await desk.keys()).toEqual(['s:b'])
})
test('what is learned is one for both', async () => {
  const { term, desk } = await shared()
  await term.put('learned5', 7)
  expect(await desk.take('learned5')).toBe(7)
  expect(await desk.keys()).toEqual(['learned5'])
  await desk.put('learned5', 8)
  expect(await term.take('learned5')).toBe(8)
})
test('a drop of one kind leaves the other’s key', async () => {
  const { term, desk } = await shared()
  await term.put('s:a', 'T')
  await desk.put('s:a', 'D')
  await term.drop('s:a')
  expect(await desk.take('s:a')).toBe('D')
  await term.put('s:a', 'T')
  await desk.drop('s:a')
  expect(await term.take('s:a')).toBe('T')
})

// ---------- characters ----------

test('a bar keeps its width, shows one cell once begun and is full only when over', () => {
  for (const w of [4, 10, 33, 80]) for (const share of [-1, 0, 0.001, 0.5, 0.999, 1, 3]) {
    const { on, off } = bar(share, w)
    expect(on.length + off.length).toBe(w)
    if (share > 0 && share < 1) { expect(on.length).toBeGreaterThanOrEqual(1); expect(on.length).toBeLessThan(w) }
    if (share <= 0) expect(on).toBe('')
    if (share >= 1) expect(off).toBe('')
  }
  expect(bar(0.001, 20).on.length).toBe(1)
})
test('the bar of 149 steps stays within its width', () => {
  const marks = Array.from({ length: 149 }, (_, i) => (i < 70 ? 'done' : i === 70 ? 'now' : 'todo') as 'done' | 'now' | 'todo')
  for (const w of [4, 22, 42, 72, 80, 149, 200]) {
    const text = textOf(stepBar(marks, 'g', w, kit()))
    expect(text.length).toBeLessThanOrEqual(w)
    expect(text).toContain('◆')
  }
})
test('what is left, in words', () => {
  const s = (text: string, status: string) => ({ text, status })
  expect(aheadOf([])).toBe('')
  expect(aheadOf([s('a', 'done')])).toBe('Nothing left')
  expect(aheadOf([s('a', 'done'), s('b', 'now')])).toBe('Left: only this step')
  expect(aheadOf([s('a', 'now'), s('b', 'todo')])).toBe('Left: 1 step · next: b')
  expect(aheadOf([s('early', 'todo'), s('x', 'done'), s('at', 'now'), s('b', 'todo'), s('c', 'todo')])).toBe('Left: 3 steps · next: b · then: c')
})
test('a terminal gets no Svg, and the face of a button loses its border', () => {
  const ui = terminalUi(easel().ui)
  expect(ui.Svg).toBeUndefined()
  expect(ui.isTerminal).toBe(true)
  const face = ui.Box({ flexDirection: 'row', justifyContent: 'center', borderStyle: 'round', borderColor: 'x', paddingY: 'sm', paddingX: 'md' })
  // With nothing or a sign of a letter or two in it, it is made wide enough to hit.
  expect(face.p).toEqual({ flexDirection: 'row', justifyContent: 'center', paddingX: 3 })
  expect(ui.Box({ flexDirection: 'column', borderStyle: 'round' }).p.borderStyle).toBe('round')
})
test('the finish chart names every session, and needs two of them', () => {
  const run = (id: string) => ({ id, title: `Title ${id}`, kind: 1, mood: 'work' as const, pct: 0.4, shown: 60_000, time: { total: 60_000, now: 30_000, isHeld: false } }) as any
  for (const cols of [40, 60, 120]) {
    const text = words(termRace([run('a'), run('b')], cols, NOW, kit()))
    expect(text).toContain('Title a')
    expect(text).toContain('Title b')
  }
  expect(termRace([run('a')], 80, NOW, kit())).toBeUndefined()
})
test('a spirit is three rows of nine cells', () => {
  for (let k = 0; k < 8; k++) {
    const tree = sprite(k, 'work', kit())
    expect(tree.c.map((r: any) => textOf(r).length)).toEqual([9, 9, 9])
  }
})

// ---------- the strip above the prompt ----------

test('the strip: no more rows than allowed, the one that needs you first, no pictures', () => {
  for (const cols of [40, 60, 90, 120]) for (const n of [1, 3, 5]) for (const most of [3, 6, 12]) for (const height of [12, 20, 30, 40]) {
    const m = model(n)
    const tree = band(easel().ui, m, cols, most, { ...acts }, height)
    const lanes = all(tree).filter(x => /^band-demo-\d+$/.test(x.p.key ?? ''))
    expect(lanes.length).toBeGreaterThan(0)
    expect(lanes.length).toBeLessThanOrEqual(rowsFor(most, n, height))
    if (n >= 2) expect(lanes[0].p.key).toBe('band-demo-2')
    expect(buttons(tree)).toContain('band-full')
    expect(all(tree).some(x => x.t === 'Svg')).toBe(false)
  }
})
test('the strip’s button opens the whole panel', () => {
  for (const cols of [40, 60, 90, 120]) {
    const { ui, on } = easel()
    let opened = 0
    band(ui, model(3), cols, 10, { hold: () => {}, run: () => {}, full: () => { opened++ } } as any, 40)
    on.get('band-full|onPress')!()
    expect(opened).toBe(1)
  }
})

// ---------- the whole panel in characters ----------

for (const cols of [40, 60, 90, 120, 200]) test(`the panel at ${cols} columns: every title, a Pause or Resume for each, no pictures`, () => {
  for (const n of [0, 1, 3, 5]) {
    const m = model(n)
    const tree = draw(terminalUi(easel().ui), m, cols, 'dock', acts)
    expect(all(tree).filter(x => x.t === 'Svg')).toEqual([])
    const text = words(tree), keys = buttons(tree)
    for (const b of m.beats as Beat[]) {
      expect(text).toContain(b.title)
      expect(keys).toContain(`hold-${b.id}`)
    }
  }
})

// ---------- who is on the panel ----------

const beat = (id: string, over: Partial<Beat> = {}): Beat => ({ v: 1, ver: 3, id, title: id, folder: '', state: 'work', at: NOW, moved: NOW, startedAt: NOW - 60_000, ms: 0, turn: 0, steps: [], first: 0, helpers: 0, ...over })
const row: Row = { lid: 'local_d', title: 'Desktop one', label: 'Desktop one', cwd: 'C:/work', state: 'working', isRunning: true, at: NOW }
const world = (beats: Beat[]): World => ({ now: NOW, self: 'me', beats, rows: [row], idle: new Map(), busy: new Map(), verdicts: new Map(), orders: new Map(), holds: new Map() })

test('one in a terminal never takes the lid or title of a desktop row in its folder', () => {
  const show = roster(world([beat('t', { term: true, cwd: 'C:/work' })])).show
  expect(show.map(b => [b.id, b.lid, b.title])).toEqual([['t', undefined, 't'], ['app:local_d', 'local_d', 'Desktop one']])
})
test('one in a terminal that has gone away is not shown', () => {
  const show = roster(world([beat('t', { term: true, away: NOW - 1000, cwd: 'C:/work' })])).show
  expect(show.map(b => b.id)).toEqual(['app:local_d'])
})

// ---------- every step, its box and the field under them ----------

test('each of many steps stands there, closed and opened, a finished one with its X, and a field to add one under them', () => {
  for (const n of [1, 5]) for (const isOpened of [false, true]) {
    const m = model(n), b = m.beats[0]
    b.steps = Array.from({ length: 150 }, (_, i) => ({ id: i + 1, text: `Part ${i + 1} of it`, status: i < 60 ? 'done' : i === 60 ? 'now' : 'todo', ...(i < 60 ? { a: i * 1000, b: i * 1000 + 900 } : i === 60 ? { a: 60_000 } : {}) }))
    if (isOpened) m.nav.cards.add(b.id)
    const sent: string[] = [], tree = draw(terminalUi(easel().ui), m, 90, 'dock', new Proxy({}, { get: (_, k) => (...a: any[]) => { if (k === 'add') sent.push(a[0].id + ':' + a[1]) } }) as any)
    const rows = all(tree).filter(x => x.t === 'Box' && /^(s|now)-demo-1/.test(String(x.p.key))).map(x => textOf(x))
    expect(rows.length).toBe(150)
    expect(rows.filter(r => r.startsWith('[x]')).length).toBe(60)
    expect(rows[60]).toStartWith('[►]')
    expect(rows[149]).toContain('Part 150 of it')
    expect(all(tree).filter(x => x.t === 'Input' && String(x.p.key).startsWith('add-demo-1')).length).toBe(1)
  }
})
test('a strip with room shows the steps around the one under way and a field to add one', () => {
  const { ui, on } = easel(), got: string[] = []
  const tree = band(ui, model(3), 90, 20, { full: () => undefined, add: (b: Beat, text: string) => got.push(b.id + ':' + text), hold: () => undefined, run: () => undefined } as any, 42)
  const field = all(tree).find(x => x.t === 'Input')
  on.get(`${field.p.key}|onSubmit`)!('  '); on.get(`${field.p.key}|onSubmit`)!('Test it too')
  expect(got.length).toBe(1)
  expect(got[0]).toContain('Test it too')
  expect(words(tree)).toContain('[x]')
  expect(all(tree).filter(x => x.t === 'Box' && String(x.p.key).startsWith('band-')).length).toBeLessThanOrEqual(20)
})

// ---------- demands typed in the session, tones, the gold line ----------

test('what you type is cut into steps, a few words, a command or a question is not', () => {
  expect(typedSteps('Add a dark mode. Then write its test.').slice(0, 2)).toEqual(['Add a dark mode', 'Then write its test'])
  expect(typedSteps('[Image #3] Make the title larger and blue').some(s => s.includes('Image'))).toBe(false)
  for (const t of ['yes', 'go on please', '/handoff now and then', 'what is the size of it?']) expect(typedSteps(t)).toEqual([])
})
test('each button on top has a look no other has', () => {
  const looks = ['all', 'resume-all', 'all-handall', 'all-alloff', 'sweep', 'clean', 'mv-start', 'mv-many', 'mv-sort', 'crew-more-all', 'crew-five-all', 'crew-less-all', 'crew-stop-all'].map(k => JSON.stringify(tileOf(k)))
  expect(looks.every(x => x !== undefined)).toBe(true)
  expect(new Set(looks).size).toBe(looks.length)
})
test('every working session has its gold line with the time to its next step, and both all-buttons stand there always', () => {
  const tree = draw(terminalUi(easel().ui), model(5), 90, 'dock', acts), gold = all(tree).filter(x => x.t === 'Box' && String(x.p.key).startsWith('gold-'))
  expect(gold.length).toBe(5)
  expect(gold.filter(x => /(to step \d+|to the end|finishing|timing it)$/.test(textOf(x))).length).toBeGreaterThanOrEqual(3)
  for (const [a, b] of [['all', 'pause-none'], ['resume-all', 'resume-none']]) expect(buttons(tree).some(k => k === a || k === b)).toBe(true)
})
test('in a terminal all buttons stand in the same columns, on top and on a card, at every width, and no two kinds share sign and colour', () => {
  const kinds = ['all', 'resume-all', 'all-handall', 'all-alloff', 'sweep', 'clean', 'dd-all-model', 'dd-all-effort', 'crew-less-x', 'crew-more-x', 'crew-five-x', 'crew-stop-x', 'mv-show-every', 'mv-show-need', 'mv-show-work', 'mv-show-held', 'mv-start', 'mv-many', 'mv-sort', 'go-x', 'copy-said-x', 'mv-more-x'].map(k => tileOf(k)!)
  expect(new Set(kinds.map(k => k.sign)).size).toBe(kinds.length); expect(new Set(kinds.map(k => k.sign + k.hue)).size).toBe(kinds.length)
  for (const columns of [60, 74, 84, 90, 130, 200]) {
    const tree = draw(terminalUi(easel().ui), model(3), columns, 'dock', acts)
    // Every row of cells: where each begins and ends, counted from the first.
    const rows = all(tree).filter(x => x.t === 'Box' && x.p.flexDirection === 'row' && x.p.columnGap === 1 && Array.isArray(x.c) && x.c.length > 0 && x.c.every((y: any) => y?.t === 'Box' && typeof y.p.width === 'number' && y.p.flexDirection === 'column'))
    expect([columns, rows.length > 8]).toEqual([columns, true])
    const cuts = new Map<number, Set<number>>()
    for (const r of rows) { let at = 0; const own: number[] = []; for (const y of r.c) { own.push(at); at += y.p.width + 1 } for (const o of own) cuts.set(r.c[0].p.width, (cuts.get(r.c[0].p.width) ?? new Set()).add(o)) }
    const widths = [...cuts.keys()].sort((a, b) => a - b); for (const w of widths.slice(1)) expect([columns, [...cuts.get(w)!].every(o => o % (widths[0]! + 1) === 0)]).toEqual([columns, true])
  }
})
test('a paused card offers Resume with the sign and colour of Resume all, and Pause keeps its own', () => {
  const { ui } = easel(), u = terminalUi(ui), face = (key: string, text: string) => textOf(u.Button({ key, label: text, plain: true, onPress: () => 0, children: [u.Box({ flexDirection: 'row', justifyContent: 'center', borderStyle: 'round', children: [u.Text({ children: ['║'] }), u.Text({ children: [text] })] })] }))
  expect(face('hold-a', 'Pause')).toContain('║'); expect(face('hold-a', 'Resume')).toContain('►'); expect(face('hold-a', 'Resume')).not.toContain('║'); expect(face('hold-a', 'Resuming…')).toContain('►'); expect(face('all', 'Resume all 3')).toContain('►')
})
