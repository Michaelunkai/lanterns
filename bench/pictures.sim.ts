// Pictures in the orange box of a session: named in the text or taken from the clipboard, they go with the demand.
import { expect, test } from 'bun:test'
import { demandText } from '../hooks/demand'
import { picturesIn } from '../hooks/pictures'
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
for (const isTerm of [true, false]) test(`${isTerm ? 'terminal' : 'desktop'}: every session has the image button in its orange box, shows what waits there, and takes one off`, () => {
  for (const n of [1, 3, 5]) for (const cols of [60, 90, 200]) {
    const did: any[] = [], acts = new Proxy({}, { get: (_, k) => (...a: any[]) => void did.push([k, ...a]) }) as any
    const m = model(n), b = m.beats[0]; m.pics = new Map([[b.id, { has: [{ path: 'C:/p/1.png', name: '800 x 600' }, { path: 'C:/p/2.png', name: 'x.png' }] }]])
    const tree = draw(isTerm ? terminalUi(kit) : kit, m, cols, 'dock', acts), at = (k: string) => all(tree).find(x => x.p?.key === k)
    for (const x of m.beats.filter((x: any) => at(`field-${x.id}`))) expect(at(`pic-${x.id}`)).toBeDefined()
    expect(says(at(`field-${b.id}`))).toContain('Image #1 800 x 600'); expect(says(at(`field-${b.id}`))).toContain('Image #2 x.png')
    at(`pic-${b.id}`).p.onPress(); at(`pic-off-${b.id}-1`).p.onPress()
    expect(did.map(x => [x[0], x[1].id, x[2]])).toEqual([['picture', b.id, undefined], ['picture', b.id, 1]])
    // With a picture beside it, Enter in an empty field sends it.
    const field = all(at(`field-${b.id}`)).find(x => x.t === 'Input'); did.length = 0; field.p.onSubmit(''); expect(did.length).toBe(1)
    // The box that sent to a picked session is gone: the lines lead to the cards.
    expect(all(tree).filter(x => /^q-add-/.test(String(x.p?.key)))).toEqual([]); expect(all(tree).filter(x => /^q-/.test(String(x.p?.key))).length).toBeGreaterThanOrEqual(1)
  }
})
