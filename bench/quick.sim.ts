// The buttons at the top of the panel and the field under them: pick a session, send to it, and stay with it.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
import { made, model } from '../handover/stand-in/nav'
import { draw, type Model } from '../hooks/view'
import type { Beat } from '../hooks/beat'
import { navActs, newNav, toggleCard, type Nav } from '../hooks/nav'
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
  const nav: Nav = newNav(), done: [string, any[]][] = [], scrolled: string[] = []
  const m = model(beats, { nav, ...more })
  const acts: any = new Proxy({ ...navActs(nav, { redraw: () => {}, save: () => {}, scroll: k => scrolled.push(k) }), toggle: (id: string) => toggleCard(nav, id) }, { get: (t: any, k: string) => t[k] ?? ((...a: any[]) => void done.push([k, a])) })
  const tree = (cols = 255) => draw(kit, m, cols, 'dock', acts)
  const quick = (cols = 255) => find(tree(cols), 'quick')
  const buttons = (cols = 255) => every(quick(cols), n => n.type === 'Button' && /^q-(?!card-|add-)/.test(n.props.key))
  const field = (cols = 255) => every(quick(cols), n => n.type === 'Input')[0]
  const press = (key: string, cols = 255) => { const b = find(tree(cols), key); if (!b) throw new Error('no ' + key); nav.pressedAt = m.now; b.props.onPress() }
  return { m, nav, done, scrolled, tree, quick, buttons, field, press, names: (cols = 255) => buttons(cols).map(b => idOf(b.props.key)), picked: () => buttons().filter(b => b.props.label.startsWith('Picked: ')).map(b => idOf(b.props.key)) }
}
/** A button is named by the app's id, which the stand-in numbers as the session. */
const idOf = (key: string) => key.replace('q-local_', 's')
const lines = (n: number) => Array.from({ length: n }, (_, i) => made(i, 7))

test('one button for each session, readable and accepted by the app at every count and width, above the sessions', () => {
  for (const n of [1, 5, 12, 25, 60]) for (const cols of [60, 120, 255]) {
    const d = desk(lines(n)), t = d.tree(cols), keys = t.children.map((c: any) => c.props.key)
    expect(check(t)).toEqual([])
    expect(d.buttons(cols)).toHaveLength(n); expect(new Set(d.names(cols)).size).toBe(n)
    expect(keys.indexOf('sec-quick')).toBe(keys.indexOf('sec-top') + 1)
    expect(d.field(cols).props.placeholder).toStartWith('Add a demand to ')
    for (const b of d.buttons(cols)) { const shown = says(b).split('\n'); expect(shown[1]!.length).toBeLessThanOrEqual(n >= 12 ? 16 : 28); expect(shown.at(-1)).toMatch(n >= 12 ? /^\d+\/\d+$/ : /^step \d+ of \d+$/) }
  }
  expect(desk([]).quick()).toBeUndefined()
})

test('none picked: the session you are in, else the first; a press picks, highlights and names it', () => {
  expect(desk(lines(5), { self: 's3' }).picked()).toEqual(['s3'])
  const d = desk(lines(5), { self: 'nobody' }); expect(d.picked()).toEqual([d.names()[0]!])
  d.press('q-local_4'); expect(d.picked()).toEqual(['s4']); expect(d.field().props.placeholder).toBe('Add a demand to ' + d.m.beats.find(b => b.id === 's4')!.title)
})

test('send: once, to the picked one, said at once, the field empties and the same stays picked', () => {
  const d = desk(lines(5)); d.press('q-local_2'); const key = d.field().props.key
  d.field().props.onSubmit('  '); expect(d.done).toEqual([])
  d.field().props.onSubmit('Add a map')
  expect(d.done.map(([k, a]) => [k, a[0].id, a[1]])).toEqual([['add', 's2', 'Add a map']])
  expect(says(d.quick())).toContain('Added to ' + d.m.beats.find(b => b.id === 's2')!.title)
  expect(d.picked()).toEqual(['s2']); expect(d.field().props.key).not.toBe(key)
  d.m.unsaved = [{ sid: 's2', text: 'Add a map', why: 'busy' }]; expect(says(d.quick())).toContain('Not saved yet')
  d.press('q-local_3'); expect(says(d.quick())).not.toContain('Added to')
})

test('the choice and the order survive redraws, new states and sessions coming and going', () => {
  const d = desk(lines(8)); d.press('q-local_5'); const order = d.names(), key = d.field().props.key
  d.m.beats = d.m.beats.map(b => ({ ...b, state: b.state === 'work' ? 'rest' as const : 'work' as const })); d.m.now += 100_000
  expect(d.names()).toEqual(order); expect(d.picked()).toEqual(['s5']); expect(d.field().props.key).toBe(key)
  const all = d.m.beats
  d.m.beats = [made(20, 7), ...all.filter(b => b.id !== 's2')].reverse()
  expect(d.names()).toEqual([...order.filter(x => x !== 's2'), 's20']); expect(d.picked()).toEqual(['s5'])
  // The picked one is gone: nothing is sent to another in its place, and it is picked again once it is back.
  d.m.beats = all.filter(b => b.id !== 's5'); expect(d.field()).toBeUndefined(); expect(d.picked()).toEqual([]); expect(says(d.quick())).toContain('is not running now')
  d.m.beats = all; expect(d.names()).toEqual(order); expect(d.picked()).toEqual(['s5'])
})

test('show its card: opens it and brings it into view, out of a folded group and a search; open session jumps', () => {
  const d = desk(lines(12), { canOpen: true }); d.press('q-local_3')
  d.nav.folds.set('g:work', false); d.nav.folds.set('g:ask', false); d.nav.folds.set('g:wait', false); d.nav.folds.set('g:hold', false); d.nav.find = 'no such name'
  d.press('q-card-s3')
  expect(d.nav.cards.has('s3')).toBe(true); expect(d.scrolled).toEqual(['box-s3']); expect(find(d.tree(), 'steps-s3')).toBeDefined()
  d.press('q-card-s3'); expect(d.nav.cards.has('s3')).toBe(true)
  d.press('go-q-s3'); expect(d.done.map(([k, a]) => [k, a[0].id])).toEqual([['jump', 's3']])
})

test('a press on none: the default follows what is there, and no session ever has two buttons', () => {
  const d = desk(lines(3), { self: 'nobody' }), first = d.picked()[0]
  d.m.beats = d.m.beats.filter(b => idOf('q-' + b.lid) !== first); expect(d.field()).toBeDefined(); expect(d.picked()).toEqual([d.names()[0]!])
  d.m.beats = [made(7, 7), made(8, 7)]; d.m.self = 's8'; expect(d.picked()).toEqual(['s8']); expect(d.field()).toBeDefined()
  // Known first from its record without the app's id, and beside it from the app alone: then the record gets that id.
  const own = { ...made(9, 7), lid: undefined }, far = { ...made(9, 7), id: 'app:local_9' }
  for (const after of [[made(9, 7), far], [made(9, 7)]]) {
    const e = desk([own, far]); expect(e.buttons()).toHaveLength(2)
    e.m.beats = after; expect(check(e.tree())).toEqual([]); expect(e.buttons()).toHaveLength(1)
  }
})

const LAG = 5000
const kids = (x: any): any[] => (Array.isArray(x?.children) ? x.children : [])
const nodes = (x: any): any[] => [x, ...kids(x).flatMap(nodes)]
const words = (x: any): string => (typeof x === 'string' ? x : kids(x).map(words).join('\n'))

test(`in the running mod, with every call to the store taking ${LAG / 1000} s: shown within a second, arrives exactly once`, async () => {
  const w = new World(), panel = await w.boot('panel')
  const ps: any[] = []
  for (const id of ['a', 'b']) { const p = await w.boot(id); void p.say('Do ' + id); ps.push(p) }
  await w.advance(8000)
  let tree = await panel.tree()
  const at = (key: string) => nodes(tree).find(x => String(x?.props?.key ?? '').startsWith(key))
  void at('q-local_b').props.onPress(); await w.advance(300); tree = await panel.tree()
  expect(at('q-local_b').props.label).toStartWith('Picked: Session b')
  w.lag = LAG
  at('q-add-local_b').props.onSubmit('Add a dark theme'); await w.advance(800); tree = await panel.tree()
  expect(words(at('quick'))).toContain('Added to Session b'); expect(words(at('box-b'))).toMatch(/dark theme/i)
  expect(at('q-local_b').props.label).toStartWith('Picked: Session b')
  w.lag = 0
  for (let i = 0; i < 60; i++) await w.advance(1000)
  const mine = [...w.store].filter(([k]) => k.startsWith('a:')).map(([, x]: any) => x.v).filter((v: any) => v.text === 'Add a dark theme')
  expect(mine.map((v: any) => v.sid)).toEqual(['b'])
  expect(['taken', 'listed', 'done']).toContain(mine[0].state)
  tree = await panel.tree(); expect(at('q-local_b').props.label).toStartWith('Picked: Session b')
})
