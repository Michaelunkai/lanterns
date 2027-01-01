// Pictures in the orange box of a session: named in the text or taken from the clipboard, they go with the demand.
import { expect, test } from 'bun:test'
import { demandText } from '../hooks/demand'
import { picturesIn } from '../hooks/pictures'
import { World } from './world'
import { terminalUi } from '../hooks/term'
import { draw } from '../hooks/view'
import { model } from './drawn'

const el = (t: string) => (p: any) => ({ t, p, c: p.children ?? [] })
const kit = { Box: el('Box'), Text: el('Text'), Button: el('Button'), Svg: el('Svg'), Input: el('Input'), Select: el('Select') }
const all = (n: any, out: any[] = []): any[] => { if (n && typeof n === 'object') { out.push(n); for (const x of n.c ?? []) all(x, out) } return out }
const says = (n: any): string => (typeof n === 'string' ? n : (n?.c ?? []).map(says).join(' '))

test('picture files in a text are found as a terminal writes them, and nothing else is', () => {
  expect(picturesIn('look at "C:\\Users\\x y\\shot 1.PNG" and C:\\a\\b.jpeg please')).toEqual({ text: 'look at [Image #1] and [Image #2] please', paths: ['C:\\Users\\x y\\shot 1.PNG', 'C:\\a\\b.jpeg'] })
  expect(picturesIn("'D:/p/q.heic'", 2)).toEqual({ text: '[Image #3]', paths: ['D:/p/q.heic'] })
  expect(picturesIn('C:\\a.bmp C:\\a.bmp').paths).toEqual(['C:\\a.bmp'])
  for (const t of ['make the logo.png smaller', 'see https://x.y/a.png', 'C:\\src\\png', 'C:\\a\\b.png.ts', 'no picture']) expect(picturesIn(t)).toEqual({ text: t, paths: [] })
})
test('the session is told of each and where it lies', () => {
  const d = { id: 'x', text: 'Fix this', pics: [{ path: 'C:/p/1.png', name: 'a' }, { path: 'C:/p/2.jpg', name: 'b' }] } as any, t = demandText(d)
  for (const w of ['Fix this', 'attached 2 pictures', '[Image #1] C:/p/1.png', '[Image #2] C:/p/2.jpg', 'Read tool']) expect(t).toContain(w)
  expect(demandText({ ...d, pics: undefined })).not.toContain('picture')
})
for (const isTerm of [true, false]) test(`${isTerm ? 'terminal' : 'desktop'}: no image button in any orange box, only the word that Alt+V works; it shows what waits there and takes one off`, () => {
  for (const n of [1, 3, 5]) for (const cols of [60, 90, 200]) {
    const did: any[] = [], acts = new Proxy({}, { get: (_, k) => (...a: any[]) => void did.push([k, ...a]) }) as any
    const m = model(n), b = m.beats[0]; m.pics = new Map([[b.id, { has: [{ path: 'C:/p/1.png', name: '800 x 600' }, { path: 'C:/p/2.png', name: 'x.png' }] }]])
    const tree = draw(isTerm ? terminalUi(kit) : kit, m, cols, 'dock', acts), at = (k: string) => all(tree).find(x => x.p?.key === k)
    for (const x of m.beats.filter((x: any) => at(`field-${x.id}`))) { expect(at(`pic-${x.id}`)).toBeUndefined(); expect(says(at(`field-${x.id}`))).not.toContain('+ Im'); if (cols > 60) expect(says(at(`field-${x.id}`))).toContain('Alt+V') }
    expect(says(at(`field-${b.id}`))).toContain('Image #1 800 x 600'); expect(says(at(`field-${b.id}`))).toContain('Image #2 x.png')
    at(`pic-off-${b.id}-1`).p.onPress()
    expect(did.map(x => [x[0], x[1].id, x[2]])).toEqual([['picture', b.id, 1]])
    // With a picture beside it, Enter in an empty field sends it.
    const field = all(at(`field-${b.id}`)).find(x => x.t === 'Input'); did.length = 0; field.p.onSubmit(''); expect(did.length).toBe(1)
    // The box that sent to a picked session is gone: the lines lead to the cards.
    expect(all(tree).filter(x => /^q-add-/.test(String(x.p?.key)))).toEqual([]); expect(all(tree).filter(x => /^q-/.test(String(x.p?.key))).length).toBeGreaterThanOrEqual(1)
  }
})
test('Alt+V in a box: the newest picture shows in that very box at once, the same one twice is one, and it goes with the demand', async () => {
  const w = new World() as any, panel = await w.boot('panel'), a = await w.boot('a'); void a.say('Do it', 1e9, undefined, true); await w.advance(3000)
  const own_ = w.isOwn; w.isOwn = (f: string) => own_.call(w, f) || f.includes('/lanterns/new/')
  let asked = 0; w.onRun = (argv: string[]) => (argv.some(x => /picture\.ps1$/.test(x)) ? (asked++, { exitCode: 0, stdout: JSON.stringify({ pics: [{ path: 'C:/p/1.png', name: '800 x 600', sum: 'AA' }], why: '' }), stderr: '' }) : undefined)
  const keysIn = (x: any): any[] => [x, ...(x?.children ?? []).flatMap?.(keysIn) ?? []], at = (t: any, k: string) => keysIn(t).find(x => String(x?.props?.key ?? '') === k), text = (x: any): string => (typeof x === 'string' ? x : (x?.children ?? []).map(text).join(''))
  const field = (t: any, k: string) => String(keysIn(t).find(x => String(x?.props?.key ?? '').startsWith(k))?.props.key)
  for (const [box, own, other] of [['first', 'first-box-a', 'field-a'], ['add', 'field-a', 'first-box-a']] as const) {
    await panel.fire('ui.focus', { element: field(await panel.term(150), box + '-a-'), component: 'Pane' }, async () => ({}))
    for (let i = 0; i < 2; i++) { await panel.fire('ui.key', { key: 'v', alt: true, component: 'Pane' }, async () => ({ isPassed: true })); await w.advance(800) }
    const t = await panel.term(150); expect([box, text(at(t, own)).includes('Image #1 800 x 600'), text(at(t, other)).includes('Image #'), text(at(t, own)).includes('Image #2')]).toEqual([box, true, false, false])
    await panel.type('a', 'Make it look like this ' + box, box); await w.advance(1000)
    expect(text(at(await panel.term(150), own))).not.toContain('Image #1')
  }
  expect(asked).toBe(4); await w.advance(20_000)
  const got = [...a.messages, ...a.notes].map((x: any) => String(x?.text ?? x)).filter((x: string) => x.includes('C:/p/1.png')); expect(got.length).toBe(2)
  // Alt+V elsewhere stays what it is.
  await panel.fire('ui.focus', { element: 'dd-model-a', component: 'Pane' }, async () => ({})); expect(await panel.fire('ui.key', { key: 'v', alt: true, component: 'Pane' }, async () => ({ isPassed: true }))).toEqual({ isPassed: true })
})
