// Finding one's way on the panel: groups, families, the search, the steps however many, and that nothing moves by
// itself. The drawing is held against the app's own rules, for one broken rule leaves the whole panel empty.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
import { agents, made, model, NOW } from '../handover/stand-in/nav'
import { draw, type Model } from '../hooks/view'
import type { Beat } from '../hooks/beat'
import { APART, groupOf, HELD, isHit, isWaiting, kidsOf, newPlaces, rootsOf, settle, STILL, topsOf, waitsFor, type Group } from '../hooks/groups'
import { distinct, kidIcon, kidName, MOST_KIDS, shownKids, sumUp, type Kid } from '../hooks/kids'
import { fromSaved, navActs, newNav, toSave, toggleCard, type Nav } from '../hooks/nav'
import { around, cellsOf, chaptersOf, strip, totalsOf, whereOf, type Mark } from '../hooks/stepsview'
import { rowsOf } from '../hooks/roster'
import { easel, hang } from '../hooks/relay'
setDefaultTimeout(60_000)

// ---- the app's rules, as its program states them ----
const HOVER = new Set(['scope', 'borderStyle', 'borderColor', 'borderDimColor', 'backgroundColor', 'display', 'top', 'left', 'right', 'bottom'])
function check(n: any, at = { inButton: false, keyed: false, path: '' }): string[] {
  if (typeof n === 'string') return []
  const p = n.props ?? {}, bad: string[] = [], path = `${at.path}/${n.type}${p.key ? `(${p.key})` : ''}`
  const say = (t: string) => bad.push(`${path}: ${t}`)
  if (n.type === 'Button') {
    if (at.inButton) say('a Button in a Button')
    if (typeof p.key !== 'string' || p.key === '') say('no key')
    if (typeof p.label !== 'string' || p.label === '') say('no label')
    if (typeof p.onPress !== 'function') say('no press')
  }
  if ((n.type === 'Input' || n.type === 'Select') && at.inButton) say('a field in a Button')
  if (n.type === 'Input' && (typeof p.key !== 'string' || typeof p.onSubmit !== 'function')) say('an Input without key or submit')
  if (n.type === 'Svg') {
    if (typeof p.source !== 'string' || typeof p.alt !== 'string') say('no source or alt')
    if (p.source.length > 131072) say('too long')
    if (/NaN|undefined|Infinity|width="-|r[xy]="-/.test(p.source)) say('a bad number: ' + /.{30}(NaN|undefined|Infinity|width="-|r[xy]="-)/.exec(p.source)?.[0])
    // A mark with one attribute twice is no picture at all: the app then draws a broken one.
    for (const tag of p.source.match(/<\w[^>]*>/g) ?? []) { const names = [...tag.matchAll(/\s([\w:-]+)="/g)].map((x: any) => x[1]); if (new Set(names).size !== names.length) say('an attribute twice: ' + tag) }
    if (p.isInteractive && at.inButton) say('an interactive Svg in a Button')
    if ('key' in p) say('a key')
  }
  if (n.type === 'Text' && (n.children ?? []).some((c: any) => typeof c !== 'string')) say('a child that is no text')
  let keyed = at.keyed
  if (n.type === 'Box') {
    if (at.inButton && (p.position === 'absolute' || ['top', 'left', 'right', 'bottom'].some(k => p[k] !== undefined) || p.overflowY)) say('placed in a Button')
    if (p.key !== undefined && p.display !== 'none') keyed = true
    if (p.hover) {
      if (!keyed && !p.hover.scope) say('a hover with no keyed Box around it')
      if (p.hover.display && (p.display !== 'none' || p.hover.display !== 'flex')) say('a hover that reveals what is shown')
      if (p.hover.display && p.position !== 'absolute') say('a reveal that moves what is around it')
      if (p.hover.display && at.inButton) say('a reveal in a Button')
      for (const k of Object.keys(p.hover)) if (!HOVER.has(k)) say('hover ' + k)
    }
    for (const k of ['width', 'height']) if (p[k] !== undefined && !(typeof p[k] === 'number' ? Number.isFinite(p[k]) && p[k] > 0 : /^\d+%$/.test(p[k]))) say(`${k} ${p[k]}`)
    if ('flexBasis' in p) say('flexBasis')
  }
  const kids = n.children ?? [], keys = kids.map((c: any) => c?.props?.key).filter((k: any) => k !== undefined)
  if (new Set(keys).size !== keys.length) say('two of one key: ' + keys.join(' '))
  for (const c of kids) { if (c === null || c === undefined || typeof c === 'boolean') say('an empty child'); else bad.push(...check(c, { inButton: at.inButton || n.type === 'Button', keyed, path })) }
  return bad
}
const el = (type: string) => (q: any) => ({ type, props: q, children: q.children ?? [] })
const kit = { Box: el('Box'), Text: el('Text'), Button: el('Button'), Svg: el('Svg'), Input: el('Input'), Select: el('Select') }
const find = (x: any, key: string): any => (x?.props?.key === key ? x : (x?.children ?? []).map((y: any) => find(y, key)).find(Boolean))
const every = (x: any, f: (n: any) => boolean): any[] => (typeof x === 'string' ? [] : [...(f(x) ? [x] : []), ...(x.children ?? []).flatMap((y: any) => every(y, f))])
const says = (x: any): string => (typeof x === 'string' ? x : x?.type === 'Svg' ? x.props.alt : (x?.children ?? []).map(says).join('\n'))
const keysOf = (x: any, start: string) => every(x, n => String(n.props?.key ?? '').startsWith(start)).map(n => n.props.key.slice(start.length))
/** A panel on a desk: it draws, and a press changes what the next drawing shows. */
function desk(beats: Beat[], more: Partial<Model> = {}) {
  const nav: Nav = newNav(), scrolled: string[] = [], done: [string, any][] = []
  // Seen from a session that is none of these, unless a test says otherwise: the own one stands above the groups.
  const m = model(beats, { nav, self: 'nobody', ...more })
  const acts: any = new Proxy({ ...navActs(nav, { redraw: () => {}, save: () => {}, scroll: k => scrolled.push(k) }), toggle: (id: string) => toggleCard(nav, id) }, { get: (t: any, k: string) => t[k] ?? ((...a: any[]) => void done.push([k, a])) })
  const tree = (cols = 255) => draw(kit, m, cols, 'dock', acts)
  return { m, nav, scrolled, done, tree, press: (key: string, cols = 255) => { const b = find(tree(cols), key); if (!b) throw new Error('no ' + key); nav.pressedAt = m.now; b.props.onPress() } }
}
const lines = (n: number, steps = 20) => Array.from({ length: n }, (_, i) => made(i, steps))

test('the app takes every drawing: 1 to 60 sessions, 5 to 150 steps, every width, both looks, open and folded', () => {
  for (const look of ['dark', 'light'] as const) for (const cols of [30, 44, 60, 92, 120, 160, 255, 320]) for (const [n, steps] of [[0, 0], [1, 0], [1, 5], [1, 150], [3, 40], [5, 0], [12, 40], [60, 5]] as const) {
    if ((n === 60 || look === 'light') && ![60, 120, 255].includes(cols)) continue
    const beats = lines(n, steps)
    if (n > 3) { beats[1] = { ...beats[1]!, kids: agents(10) }; beats[4] = { ...beats[4]!, parent: 'local_1' }; beats[3] = { ...beats[3]!, parent: 'local_1' } }
    const d = desk(beats, { look })
    expect(check(d.tree(cols))).toEqual([])
    for (const b of beats.slice(0, 5)) d.nav.cards.add(b.id)
    for (const v of ['near', 'open', 'all'] as const) { for (const b of beats) d.nav.views.set(b.id, v); expect(check(d.tree(cols))).toEqual([]) }
    d.nav.folds.set('box:queue', true); d.nav.folds.set('box:set', true); expect(check(d.tree(cols))).toEqual([])
    d.nav.find = 'site'; expect(check(d.tree(cols))).toEqual([])
  }
})

test('groups: each with its count, the empty ones not drawn, folded and unfolded with one press', () => {
  const d = desk(lines(12)); let t = d.tree()
  expect(keysOf(t, 'grp-')).toEqual(['ask', 'work', 'wait', 'hold'])
  expect(says(find(t, 'group-ask'))).toContain('Needs you  2'); expect(says(find(t, 'group-work'))).toContain('Working  8')
  d.press('group-work'); t = d.tree()
  expect(keysOf(find(t, 'grp-work'), 'box-')).toEqual([]); expect(says(find(t, 'group-work'))).toContain('Working  8'); expect(says(find(t, 'group-work'))).toContain('Recipe site')
  // Kept: another panel, begun from what was written, shows it so.
  const later = newNav(); fromSaved(later, JSON.parse(JSON.stringify(toSave(d.nav)))); expect(later.folds.get('g:work')).toBe(false)
  d.press('group-work'); expect(keysOf(find(d.tree(), 'grp-work'), 'box-')).toHaveLength(8)
  expect(keysOf(desk(lines(3)).tree(), 'grp-')).toEqual([])
  // A figure on top leads to its group and opens it.
  d.press('group-hold'); d.press('to-hold'); expect(d.scrolled).toEqual(['grp-hold']); expect(keysOf(find(d.tree(), 'grp-hold'), 'box-')).toHaveLength(1)
})

test('one line for each from four sessions on; a press opens a card in its place and no other line moves', () => {
  const d = desk(lines(12)), order = () => keysOf(d.tree(), 'box-'), before = order()
  d.press('card-s2'); d.press('card-s8')
  expect(order()).toEqual(before); expect(find(d.tree(), 'steps-s2')).toBeDefined(); expect(find(d.tree(), 'steps-s8')).toBeDefined(); expect(find(d.tree(), 'steps-s1')).toBeUndefined()
  d.press('shut-all'); expect(find(d.tree(), 'steps-s2')).toBeUndefined()
})

test('every line and every card names the step under way and its number, in every state', () => {
  for (const n of [3, 12]) for (const cols of [60, 120, 255]) for (const steps of [5, 40, 150]) {
    const beats = lines(n, steps), t = desk(beats).tree(cols)
    for (const b of beats) { const w = whereOf(b.steps), said = says(find(t, 'box-' + b.id)); expect(said).toMatch(new RegExp(`[Ss]tep ${w.n} of ${steps}: `)); expect(said).toContain(w.name) }
  }
  expect(whereOf([])).toMatchObject({ word: 'No step list yet', of: 0 })
  const s = (l: string) => [...l].map((x, i) => ({ id: i, text: 'S' + (i + 1), status: ({ d: 'done', n: 'now', t: 'todo', s: 'skip' } as any)[x] }))
  expect(whereOf(s('dsdnt'))).toMatchObject({ n: 3, of: 4, name: 'S4', done: 2, open: 2 })
  expect(whereOf(s('ddt'))).toMatchObject({ word: 'Next is step 3 of 3', name: 'S3' }); expect(whereOf(s('dd')).word).toBe('All 2 steps done'); expect(whereOf(s('dn'), 2).of).toBe(4)
})

test('all lines are of one height, whatever is said in them', () => {
  // Drawn, by the height of every picture; in the app's own text, by having the same elements in the same places.
  const tall = (x: any): number => (x.type === 'Svg' ? x.props.height ?? 0 : ((l: number[]) => (l.length === 0 ? 0 : x.props.flexDirection === 'column' ? l.reduce((n, y) => n + y, 0) : Math.max(...l)))((x.children ?? []).map(tall)))
  const form = (x: any): any => (typeof x === 'string' ? 0 : [x.type, ...(x.children ?? []).map(form)])
  for (const cols of [60, 120, 255]) {
    const beats = [...lines(8), made(8, 0), made(9, 5, { state: 'work', doing: undefined, says: undefined })], t = desk(beats).tree(cols)
    const forms = new Set(beats.map(b => JSON.stringify([tall(find(t, 'card-' + b.id)), form(find(t, 'card-' + b.id))])))
    expect(forms.size).toBe(1)
  }
})

test('the order holds still: a new state moves a line only once it has held, never right after a press, and together', () => {
  const p = newPlaces(), item = (id: string, group: Group, startedAt = 0) => ({ id, group, startedAt })
  let t = 1_000_000
  const at = (l: ReturnType<typeof item>[], now: number, pressed = 0) => { const m = settle(p, l, now, pressed); return l.map(x => `${m.get(x.id)!.group}${m.get(x.id)!.place}`).join(' ') }
  expect(at([item('b', 'work', 2), item('a', 'work', 1)], t)).toBe('work1 work0')
  // Its start time moves, as that of a session known from the app alone does: its place does not.
  expect(at([item('b', 'work', 2), item('a', 'work', 99)], (t += 1000))).toBe('work1 work0')
  // A permission that is answered at once moves nothing.
  t += APART; expect(at([item('b', 'ask'), item('a', 'work')], t)).toBe('work1 work0'); expect(at([item('b', 'work'), item('a', 'work')], (t += HELD - 500))).toBe('work1 work0'); expect(at([item('b', 'ask'), item('a', 'work')], (t += 600))).toBe('work1 work0')
  expect(at([item('b', 'ask'), item('a', 'work')], (t += HELD))).toBe('ask1 work0')
  // Pressed Pause: it stays under the pointer.
  const press = (t += APART); at([item('b', 'ask'), item('a', 'hold')], t, press); expect(at([item('b', 'ask'), item('a', 'hold')], press + STILL - 1, press)).toBe('ask1 work0'); expect(at([item('b', 'ask'), item('a', 'hold')], press + STILL, press)).toBe('ask1 hold0')
  // Gone for a moment and back: the same place. A new one goes to the end.
  t = press + STILL; at([item('a', 'hold')], (t += 5000)); expect(at([item('b', 'ask'), item('a', 'hold'), item('c', 'work')], (t += 5000))).toBe('ask1 hold0 work2')
})

test('parts that come and go have names that stay, so the app keeps your place', () => {
  const d = desk(lines(12)), parts = () => d.tree().children.map((c: any) => c.props.key), a = parts()
  expect(a.every((k: any) => typeof k === 'string')).toBe(true)
  d.m.note = { text: 'Done', isBad: false }; d.m.broken = ['Pause: x']; const b = parts()
  expect(b.filter((k: string) => a.includes(k))).toEqual(a); expect(d.scrolled).toEqual([])
})

test('the search leaves the matching sessions only, under any fold, and empties with one press', () => {
  const d = desk(lines(12)); d.press('group-work'); find(d.tree(), 'find-0').props.onInput('SITE rec')
  expect(keysOf(d.tree(), 'box-')).toEqual(['s0']); expect(says(d.tree())).toContain('1 of 12 with "SITE rec"')
  d.press('unfind'); expect(keysOf(d.tree(), 'box-').length).toBe(4); expect(find(d.tree(), 'find-1')).toBeDefined()
  expect(isHit('Café: menu', 'cafe')).toBe(true); expect(isHit('Café', 'x')).toBe(false)
  expect(find(desk(lines(3)).tree(), 'find-0')).toBeUndefined()
})

test('the queue and the settings are one line each until opened', () => {
  const d = desk(lines(5)); let t = d.tree()
  for (const k of ['line', 'fine', 'goon', 'updates', 'all-model=claude-opus-5-6']) expect(find(t, k)).toBeUndefined()
  d.press('fold-queue'); d.press('fold-set'); t = d.tree(); for (const k of ['line', 'fine', 'goon', 'updates']) expect(find(t, k)).toBeDefined()
  expect(toSave(d.nav).folds).toEqual([['box:queue', true], ['box:set', true]])
})

test('the figures of all steps add up', () => {
  const s = (l: string) => ({ steps: [...l].map(x => ({ status: ({ d: 'done', n: 'now', t: 'todo', s: 'skip' } as any)[x] })) })
  expect(totalsOf([s('ddnts'), { ...s('nt'), added: 3 }])).toEqual({ of: 9, done: 2, now: 2, open: 5 })
  expect(says(desk(lines(60, 150)).tree())).toMatch(/9,000 steps in all: [\d,]+ done, 60 under way, [\d,]+ open/)
})

test('the strip fits any width: one mark a step, or an even number of steps in each', () => {
  const marks = (n: number, at: number): Mark[] => Array.from({ length: n }, (_, i) => (i < at ? 'done' : i === at ? 'now' : 'todo'))
  expect(cellsOf(marks(5, 2), 100)).toHaveLength(5)
  for (const n of [1, 5, 40, 150, 1000]) for (const w of [40, 200, 700, 1900]) {
    const cells = cellsOf(marks(n, Math.floor(n / 2)), (w + 1) / 5)
    expect(cells[0]!.from).toBe(0); expect(cells.at(-1)!.to).toBe(n - 1); expect(cells.filter(c => c.isNow)).toHaveLength(1); for (let i = 1; i < cells.length; i++) expect(cells[i]!.from).toBe(cells[i - 1]!.to + 1)
    const source = strip(marks(n, Math.floor(n / 2)), '#fff', 'dark', w, 12)
    for (const [, x, ww] of source.matchAll(/<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)"/g)) expect(Number(x) + Number(ww)).toBeLessThanOrEqual(w + 0.6)
  }
  const named = strip(marks(3, 1), '#fff', 'dark', 200, 12, ['Read <a>', 'Build', 'Test']); expect(named).toContain('<title>1. Read &lt;a&gt;</title>'); expect(named).toContain('<title>2. Build</title>')
  // Only a step moves it, never the clock.
  expect(strip(marks(9, 3), '#fff', 'dark', 300, 12)).toBe(strip(marks(9, 3), '#fff', 'dark', 300, 12))
})

test('steps fall into groups by the word before the colon, each with its own count', () => {
  const s = (text: string, status = 'todo') => ({ id: Math.random(), text, status }) as any
  const c = chaptersOf([s('Read all', 'done'), s('DEAD: one', 'done'), s('DEAD: two', 'done'), s('NAV: a', 'now'), s('Dead: three'), s('NAV: b'), s('Alone: x'), s('Ship')])
  expect(c.map(x => [x.name, x.done, x.of, x.isNow])).toEqual([['', 1, 1, false], ['DEAD', 2, 3, false], ['NAV', 0, 2, true], ['', 0, 2, false]])
  expect(c[1]!.rows.map(r => [r.n, r.text])).toEqual([[2, 'one'], [3, 'two'], [5, 'three']]); expect(c[3]!.rows[0]!.text).toBe('Alone: x')
  // Words that each stand once make no groups, and a path or a time is no group either.
  expect(chaptersOf([s('Step 1: a'), s('Step 2: b')])).toHaveLength(1); expect(chaptersOf([s('at 10:30 a'), s('at 10:30 b')])).toHaveLength(1)
})

test('many steps: the one under way in the middle, the finished ones folded above it with a count', () => {
  const rows = Array.from({ length: 150 }, (_, i) => ({ s: { id: i, text: 'S' + i, status: i < 70 ? 'done' : i === 70 ? 'now' : 'todo' } as any, n: i + 1, text: 'S' + i }))
  const a = around(rows, 'near', 11); expect(a.above).toHaveLength(65); expect(a.shown).toHaveLength(11); expect(a.shown[5]!.s.status).toBe('now'); expect(a.below).toHaveLength(74)
  expect(around(rows, 'open').shown.some(r => r.s.status === 'done')).toBe(false); expect(around(rows, 'open').above).toHaveLength(70); expect(around(rows, 'all').shown).toHaveLength(150)
  // Drawn: without groups, then with them.
  const plain = desk([made(0, 150, { steps: rows.map(r => r.s) })]); plain.press('card-s0'); expect(keysOf(find(plain.tree(), 'steps-s0'), 's-')).toHaveLength(149); plain.press('steps-all-s0'); let t = says(plain.tree())
  expect(t).toContain('65 finished steps above'); expect(t).toContain('74 more steps'); plain.press('up-s0-'); expect(says(plain.tree())).toContain('S3\n')
  const d = desk([made(0, 150)]); d.press('card-s0'); d.press('steps-all-s0'); t = says(d.tree()); expect(t).toMatch(/READ\n✓ 19 of 19/); expect(t).toMatch(/BUILD\n3 of 19/); expect(keysOf(d.tree(), 'chap-s0-')).toHaveLength(8)
  d.press('chap-s0-ship'); expect(keysOf(find(d.tree(), 'steps-s0'), 's-').length).toBeGreaterThan(12)
})

test('one press leads to the step under way, one shows only the open ones, one shows all', () => {
  const d = desk([made(0, 150)]); d.press('card-s0'); d.press('chap-s0-build'); expect(find(d.tree(), 'now-s0')).toBeUndefined()
  d.press('jump-s0'); expect(d.scrolled).toEqual(['now-s0']); expect(find(d.tree(), 'now-s0')).toBeDefined()
  d.press('only-s0'); expect(every(find(d.tree(), 'steps-s0'), n => n.type === 'Svg').some(n => /^✓ \d+$/.test(n.props.alt))).toBe(false); expect(says(d.tree())).toContain('1 group finished: READ')
  d.press('only-s0'); d.press('steps-all-s0'); d.press('steps-all-s0'); d.press('jump-s0'); expect(keysOf(find(d.tree(), 'steps-s0'), 's-')).toHaveLength(149); d.press('steps-all-s0'); expect(keysOf(find(d.tree(), 'steps-s0'), 's-').length).toBeLessThan(20)
})

test('the steps stand beside the live words where there is room, and under them where there is not', () => {
  const d = desk([made(0, 40)]); const both = find(d.tree(255), 'work-s0'); expect(both.props.flexDirection).toBe('row'); expect(find(both.children[0], 'steps-s0')).toBeDefined(); expect(find(both.children[1], 'live-s0')).toBeDefined()
  expect(find(d.tree(60), 'work-s0')).toBeUndefined(); expect(find(d.tree(60), 'live-s0')).toBeDefined()
})

// ---- what a session started ----
const kid = (more: Partial<Kid>): Kid => ({ id: 'k', kind: 'agent', name: 'K', state: 'work', ...more })
test('names are a few clear words, never a cut prompt and never an id', () => {
  const T: [string, Kid['kind'], string][] = [
    ['Helper 3: panel layout', 'agent', 'Helper 3: panel layout'], ['You are helper 2 of 10 on the Lanterns mod. First read `F:\\a\\B.md` in full and obey it.', 'agent', 'Helper 2: Lanterns mod'],
    ['Please review the login code in /srv/app/login.ts and tell me what is wrong', 'agent', 'Review the login code'], ['# Task\nFind every place that reads the settings', 'agent', 'Find every place that reads'],
    ['local_00000000-0000-4000-8000-000000000001', 'agent', 'Helper'], ['a1b2c3d4e5f6a7b8c9', 'run', 'Helper run'], ['', 'job', 'Background job'],
    ['cd /f/app && npm run build -- --prod > out.log 2>&1', 'job', 'npm run build -- --prod'], ['"C:\\Program Files\\nodejs\\node.exe" F:/a/b/watch.mjs', 'job', 'node.exe watch.mjs'],
  ]
  for (const [raw, kind, name] of T) expect(kidName(raw, kind)).toBe(name)
  for (const raw of ['x '.repeat(400), 'Investigate why the nightly backup of the photo server fails on Sundays when nobody is around to look at it', 'A'.repeat(300)]) { const n = kidName(raw); expect(n.length).toBeLessThanOrEqual(56); expect(n).not.toContain('…') }
  expect(distinct([kid({ name: 'Review' }), kid({ name: 'Test' }), kid({ name: 'Review' })]).map(k => k.name)).toEqual(['Review 1', 'Test', 'Review 2'])
})
test('they are summed up in words', () => {
  expect(sumUp([...Array(7).fill(kid({})), ...Array(3).fill(kid({ state: 'done' }))])).toBe('10 sub-agents: 7 working, 3 done')
  expect(sumUp([kid({ kind: 'session', state: 'wait' }), kid({ kind: 'session', state: 'stopped' }), kid({ kind: 'job' })])).toBe('2 started sessions and 1 background job: 1 needs you, 1 working, 1 paused')
  const many = Array.from({ length: 30 }, (_, i) => kid({ id: 'k' + i, state: i < 20 ? 'done' : 'work' })), s = shownKids(many); expect(s.list).toHaveLength(MOST_KIDS); expect(s.list.filter(k => k.state === 'work')).toHaveLength(10); expect(s.more.every(k => k.state === 'done')).toBe(true)
  const icons = new Set((['agent', 'session', 'run', 'job'] as const).map(k => kidIcon(k, 'work', 'dark', 24))); expect(icons.size).toBe(4)
})
test('the app says who started whom, by any of its words, and two that name each other are not lost', () => {
  const row = (id: string, more: any) => ({ sessionId: id, title: id, state: 'working', isRunning: true, lastActivityAt: '2026-12-31T12:00:00Z', ...more })
  const rows = rowsOf(JSON.stringify([row('l1', {}), row('l2', { nestedUnder: 'l1' }), row('l3', { startedBy: 'l1' }), row('l4', { parentSessionId: 'l2' }), row('l5', { nestedUnder: 'l5' })]))!
  expect(rows.map(r => r.parent)).toEqual([undefined, 'l1', 'l1', 'l2', undefined])
  const b = (id: string, parent?: string) => ({ id, lid: id, parent })
  expect([...rootsOf([b('a'), b('b', 'a'), b('c', 'b'), b('d', 'gone')])]).toEqual([['b', 'a'], ['c', 'a']]); expect(topsOf([b('x', 'y'), b('y', 'x')])).toHaveLength(2)
})
test('a started session is a row under its parent, with its step and its own small buttons, and no session of its own in any count', () => {
  const beats = lines(6); beats[3] = { ...beats[3]!, parent: 'local_0', state: 'work' }; beats[4] = { ...beats[4]!, parent: 'local_3' }
  const d = desk(beats); let t = d.tree(); const fam = find(t, 'fam-s0')
  expect(keysOf(t, 'box-')).toEqual(['s0', 's1', 's2', 's5']); expect(keysOf(fam, 'kid-')).toEqual(['s3', 's4']); expect(says(find(fam, 'kids-s0'))).toBe('\n2 started sessions: 2 working')
  expect(says(find(fam, 'kid-s3'))).toContain(`Step ${whereOf(beats[3]!.steps).n} of 20`); for (const k of ['hold-s3', 'arch-s3', 'card-s3']) expect(find(fam, k)).toBeDefined()
  expect(says(find(t, 'all'))).toContain('Pause all 4 sessions'); expect(says(find(t, 'sec-top'))).toContain('3 working')
  // Pause all takes them along: nothing of a family runs on.
  d.press('all'); expect(d.done.at(-1)![1][0].map((b: Beat) => b.id)).toEqual(beats.map(b => b.id))
  d.press('kids-s0'); expect(keysOf(find(d.tree(), 'fam-s0'), 'kid-')).toEqual([]); expect(d.nav.folds.get('k:s0')).toBe(false); d.press('kids-s0')
  d.press('card-s3'); t = d.tree(); expect(find(find(t, 'kid-s3'), 'box-s3')).toBeDefined(); d.press('shut-s3'); expect(find(d.tree(), 'box-s3')).toBeUndefined()
  d.press('fold-queue'); expect(keysOf(d.tree(), 'line-row-').sort()).toEqual(['s0', 's1', 's2'])
  // One of them asks: the whole family stands with those that need you.
  const asks = desk(beats.map((b, i) => (i === 3 ? { ...b, state: 'ask' as const, ask: 'Asks: go on?' } : b))); expect(keysOf(find(asks.tree(), 'grp-ask'), 'box-')).toEqual(['s0']); expect(says(find(asks.tree(), 'kid-s3'))).toContain('Asks: go on?')
})
test('helpers, runs and jobs are rows too, also where a record only counts them', () => {
  const base = { id: 'p', helpers: 2, jobs: ['npm run dev'] }
  expect(kidsOf(base).map(k => [k.kind, k.name])).toEqual([['agent', 'Sub-agent 1'], ['agent', 'Sub-agent 2'], ['job', 'npm run dev']])
  expect(kidsOf({ ...base, kids: agents(3) }, [{ id: 'r', under: 'p', name: 'Sum up', state: 'work', at: 1, since: 1 }, { id: 'q', under: 'other', name: 'No', state: 'work', at: 1, since: 1 }]).map(k => k.kind)).toEqual(['agent', 'agent', 'agent', 'run', 'job'])
})
test('a session whose reply is over while its job runs waits, and is not called stopped', () => {
  const rest = (more: Partial<Beat>) => made(0, 5, { state: 'rest', jobs: undefined, ...more })
  for (const more of [{ jobs: ['npm run test:long'] }, { helpers: 2 }, { wakes: 1 }, { kids: [kid({ kind: 'job', name: 'Long test' })] }] as Partial<Beat>[]) for (const isNow of [true, false]) for (const n of [1, 5]) {
    const b = rest(more); if (!isNow) b.steps = b.steps.map(s => (s.status === 'now' ? { ...s, status: 'todo' as const } : s))
    const t = desk([b, ...lines(n).slice(1)]).tree(), said = says(find(t, 'box-s0')); expect(isWaiting(b)).toBe(true); expect(said).toContain('Waits for'); expect(said).not.toContain('Stopped with'); if (n === 5) expect(keysOf(find(t, 'grp-wait'), 'box-')).toContain('s0')
  }
  expect(waitsFor({ jobs: ['cd /x && bun test a.ts', 'b'], helpers: 0 }, 'about 12 min left')).toBe('Waits for its background job: bun test a.ts and 1 more, about 12 min left')
  const b = rest({}); b.steps = b.steps.map(s => (s.status === 'now' ? { ...s, status: 'todo' as const } : s)); expect(says(find(desk([b]).tree(), 'box-s0'))).toContain('Stopped with 5 steps left'); expect(groupOf('rest')).toBe('rest'); expect(groupOf('work', true)).toBe('ask')
})

test('a panel drawn for an older session carries all of it, and its search and presses come back', () => {
  const nav = newNav(), { ui, on } = easel(), acts: any = new Proxy(navActs(nav, { redraw: () => {}, save: () => {} }), { get: (t: any, k: string) => t[k] ?? (() => undefined) })
  const sent: any[] = [], tree = JSON.parse(JSON.stringify(draw(ui, model(lines(12), { nav }), 120, 'dock', acts)))
  const there = hang(tree, kit, (key, f, args) => { sent.push([key, f]); return on.get(`${key}|${f}`)!(...args) })
  expect(check(there)).toEqual([]); find(there, 'find-0').props.onInput('blog', { some: 'event' }); expect(nav.find).toBe('blog'); find(there, 'group-ask').props.onPress(); expect(nav.folds.get('g:ask')).toBe(false); expect(sent).toHaveLength(2)
})

// ---- in the simulated app ----
const plan = (p: any) => p.tool('TodoWrite', { todos: [{ content: 'Read it', status: 'completed' }, { content: 'Build it', status: 'in_progress' }, { content: 'Test it', status: 'pending' }] })
test('whole sessions: folds outlive an update, are written once, and pressing a line does not reorder', async () => {
  const w = new World(), panel = await w.boot('navp'); for (const id of ['nv1', 'nv2', 'nv3', 'nv4', 'nv5']) { const p = await w.boot(id); void p.say('Do ' + id); await w.advance(500); await plan(p) }
  await w.advance(9000); const boxes = async () => keysOf(await panel.tree(255), 'box-'), before = await boxes(); expect(before).toHaveLength(5); expect(check(await panel.tree(255))).toEqual([])
  const n0 = w.store.get('nav')!.n; await panel.press('card-nv2'); await panel.press('hold-nv3'); await w.advance(5000); expect((await boxes()).map(k => k.replace('app:local_', ''))).toEqual(before.map(k => k.replace('app:local_', '')))
  await w.advance(12_000); expect(keysOf(find(await panel.tree(255), 'grp-hold'), 'box-')).toEqual(['nv3'])
  await panel.press('group-work'); await panel.press('group-hold'); await panel.press('group-hold'); await w.advance(6000)
  expect(w.val('nav').folds).toContainEqual(['g:work', false]); expect(w.store.get('nav')!.n - n0).toBe(1)
  const again = await w.boot('navq'); await w.advance(6000); expect(keysOf(find(await again.tree(255), 'grp-work'), 'box-')).toEqual([])
})
test('whole sessions: one that another started has its row there, takes no place in the queue, and a helper run shows and goes', async () => {
  const w = new World(), panel = await w.boot('kpanel'), dad = await w.boot('kidsdaddy'), son = await w.boot('kson'), other = await w.boot('kother')
  for (const p of [dad, son, other]) { void p.say('Do ' + p.id); await w.advance(500); await plan(p) }
  son.set = { startedBy: dad.lid }; await w.advance(15_000)
  let t = await panel.tree(255); expect(keysOf(t, 'box-').sort()).toEqual(['kidsdaddy', 'kother']); expect(says(find(find(t, 'fam-kidsdaddy'), 'kid-kson'))).toContain('Step 2 of 3: Build it'); expect(says(find(t, 'all'))).toContain('Pause all 2 sessions'); expect(check(t)).toEqual([])
  // Its own buttons work from the row.
  await panel.press('hold-kson'); await w.advance(3000); expect(says(find(await panel.tree(255), 'kid-kson'))).toContain('paused'); await panel.press('hold-kson'); await w.advance(3000); expect(son.turn).toBeDefined()
  // A run inside a session, as `claude -p` from one of its commands: a row while it lives, never a card.
  const run = await w.boot('krun', { env: { LANTERNS_PROCESS: 'kidsdaddy:abc', CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' }, noSelf: true }); run.isArchived = true; void run.say('Sum up the test log in a few lines'); await w.advance(25_000)
  t = await panel.tree(255); expect(keysOf(t, 'box-').sort()).toEqual(['kidsdaddy', 'kother']); expect(says(find(find(t, 'fam-kidsdaddy'), 'kid-krun'))).toContain('Sum up the test log'); expect(says(find(t, 'kids-kidsdaddy'))).toContain('1 started session and 1 helper run')
  run.kill(); await w.advance(200_000); expect(find(await panel.tree(255), 'kid-krun')).toBeUndefined(); expect(w.store.has('u:krun')).toBe(false)
  // The queue counts and holds sessions, not what they started: that runs beside its parent.
  await panel.press('line'); await w.advance(5000); t = await panel.tree(255)
  expect(keysOf(t, 'line-row-').sort()).toEqual(['kidsdaddy', 'kother']); expect(w.val('s:kson').hold).toBeUndefined(); expect(son.turn).toBeDefined(); await panel.press('line')
})
void NOW
test('a session opened from another one’s shell, with a screen of its own, has a card of its own', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await w.boot('parent00'); void a.say('Do a'); await w.advance(3000)
  const b = await w.boot('opened', { env: { LANTERNS_PROCESS: 'parent00:abc' } }); void b.say('Do b'); await w.advance(6000)
  expect(w.val('s:opened')?.under).toBeUndefined(); expect(await panel.has('card-opened')).toBe(true)
  const r = await w.boot('headless', { env: { LANTERNS_PROCESS: 'parent00:abc', CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' } }); void r.say('Sum up'); await w.advance(6000)
  expect(w.val('s:headless')).toBeUndefined()
})
test('steps done and steps left stand beside the time of every session, on a card and on a line, at every width', () => {
  for (const cols of [60, 120, 255]) for (const n of [2, 8]) {
    const beats = [...lines(n - 1), made(20, 5)], t = desk(beats).tree(cols)
    for (const b of beats) { const live = b.steps.filter((s: any) => s.status !== 'skip'), done = live.filter((s: any) => s.status === 'done').length; expect([cols, n, JSON.stringify(find(t, 'card-' + b.id))]).toEqual([cols, n, expect.stringContaining(`${done}/${live.length} · ${live.length - done || 'none'} left`)]) }
  }
})
test('the session a panel stands in comes first, with its own steps, on its card and among the lines on top', () => {
  for (const n of [3, 12]) for (const cols of [85, 255]) {
    const d = desk(lines(n), { self: 's2' }), t = d.tree(cols), keys = keysOf(t, 'box-')
    expect(keys[0]).toBe('s2'); expect(keys.filter(k => k === 's2')).toHaveLength(1); expect(keys).toHaveLength(n)
    expect(keysOf(t, 'run-').filter(k => /^s\d/.test(k))[0]).toBe('s2')
  }
})
