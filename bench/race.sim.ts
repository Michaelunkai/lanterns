// The line of each session under "Who finishes when", looked at every second while sessions work: it only goes
// forward, goes back for added work alone, stays under 100 until the end, and is the same count as the card's minutes.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
import { leftOf } from '../hooks/due'
import { reading } from '../hooks/beat'
import { breadth, fit, letters, lined } from '../hooks/letters'
setDefaultTimeout(60_000)

const find = (x: any, key: string): any => (x?.props?.key === key ? x : (x?.children ?? []).map((y: any) => find(y, key)).find(Boolean))
const words = (x: any): string[] => (typeof x === 'string' ? [x] : (x?.children ?? []).flatMap(words))
/** What a line says, also where its letters are drawn as a picture. */
const says = (x: any): string[] => [...words(x), ...svgs(x).map(s => s.props.alt)]
const svgs = (x: any): any[] => (x?.type === 'Svg' ? [x] : (x?.children ?? []).flatMap(svgs))
type Look = { p: number; said: number; ring: number; plus: string; left: number; steps: number; done: number; total: number; says: boolean } | undefined
async function look(w: World, panel: any, id: string, cols = 60): Promise<Look> {
  const tree = await panel.tree(cols), lane = find(tree, 'lane-' + id)
  if (!lane) return undefined
  const b = w.val('s:' + id), plus = b.due?.plus
  return {
    p: find(lane, 'gone').props.flexGrow, said: parseInt(says(lane).find(t => /^\d+%$/.test(t))!), ring: parseInt(/(\d+)% done/.exec(svgs(find(tree, 'card-' + id))[0].props.alt)![1]!),
    plus: plus ? plus.why + Math.round(plus.at) + '/' + (b.due.adds ?? []).length : '', left: leftOf(b.due, reading(b, w.now)).total, steps: b.steps.length, says: /steps? added/.test(says(lane).join(' ')),
    ...(([, d, t]) => ({ done: Number(d ?? 0), total: Number(t ?? 0) }))(/(\d+) of (\d+) steps done/.exec(says(lane).join(' ')) ?? []),
  }
}
const todo = (p: any, done: number, names: string[]) => p.tool('TodoWrite', { todos: names.map((content, i) => ({ content, status: i < done ? 'completed' : i === done ? 'in_progress' : 'pending' })) })
const NAMES = ['Read the scanner', 'Build the scanner', 'Fix the retry', 'Test it', 'Update the docs', 'Commit and push']
let made = 0
/** Each world has names of its own, since they all share one loaded copy of the code. */
async function begin() {
  const id = 's' + ++made, w = new World(), panel = await w.boot('panel' + made), a = await w.boot(id)
  void a.say('Build the scanner'); await w.advance(3000)
  return { w, panel, a, id }
}
/** A seeded die, so a failure can be looked at again. */
const die = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }

test('over many sessions it only goes forward, but for added work, and stays under 100', async () => {
  let looks = 0, falls = 0
  await Promise.all(Array.from({ length: 16 }, async (_, seed) => {
    const roll = die(seed + 1), { w, panel, a, id } = await begin()
    const names = NAMES.slice(0, 2 + Math.floor(roll() * 5)); let last: Look
    const watch = async (ms: number) => {
      for (let t = 0; t < ms; t += 1000) {
        await w.advance(1000)
        const now = await look(w, panel, id, [30, 60, 120, 240][looks % 4])
        if (!now) continue
        looks++
        expect(now.p).toBeLessThanOrEqual(99); expect(now.said).toBe(Math.floor(now.p + 1e-9)); expect(Math.abs(now.ring - now.p)).toBeLessThanOrEqual(1)
        if (last && now.p < last.p - 1e-6) { falls++; expect(now.total).toBeGreaterThan(last.total); expect(now.says).toBe(true) }
        // The figure and the steps beside it never contradict each other.
        if (now.total) { expect(now.p).toBeGreaterThanOrEqual(Math.min(99, (100 * now.done) / now.total) - 0.01); expect(now.p).toBeLessThan((100 * (now.done + 1)) / now.total) }
        last = now
      }
    }
    await watch(5000 + roll() * 20_000)
    for (let i = 0; i < names.length; i++) {
      await todo(a, i, names); await watch(4000 + roll() * roll() * 240_000)
      if (roll() < 0.15 && names.length < 9) names.push('Also do number ' + names.length)
    }
    await todo(a, names.length, names); await watch(6000)
  }))
  console.log(`the lines looked at ${looks} times: ${falls} steps back, each with added work on the card`)
  expect(looks).toBeGreaterThan(2000)
})

test('it fits the steps done, however long each of them takes', async () => {
  const { w, panel, a, id } = await begin()
  await todo(a, 0, NAMES); await w.advance(20 * 60_000)
  const long = (await look(w, panel, id))!
  expect([long.done, long.total]).toEqual([0, 6]); expect(long.p).toBeLessThan(100 / 6)
  for (let i = 1; i < 4; i++) { await todo(a, i, NAMES); await w.advance(1000); const now = (await look(w, panel, id))!; expect(now.done).toBe(i); expect(Math.abs(now.p - (100 * i) / 6)).toBeLessThan(2) }
})

test('it moves by itself between two steps, and stands still while paused or waiting for you', async () => {
  const { w, panel, a, id } = await begin()
  await todo(a, 1, NAMES); await w.advance(2000)
  const seen: number[] = []
  for (let i = 0; i < 20; i++) { await w.advance(1000); seen.push((await look(w, panel, id))!.p) }
  for (let i = 1; i < seen.length; i++) expect(seen[i]!).toBeGreaterThan(seen[i - 1]!)
  a.ask('Which one?'); await w.advance(3000)
  const still = (await look(w, panel, id))!.p; await w.advance(60_000)
  expect((await look(w, panel, id))!.p).toBe(still)
  const lane = find(await panel.tree(), 'lane-' + id)
  expect(says(lane).join(' ')).toContain('Needs you')
})

test('added steps take it back once, and it goes on from there', async () => {
  const { w, panel, a, id } = await begin(), names = NAMES.slice(0, 3)
  await todo(a, 0, names); await w.advance(60_000); await todo(a, 1, names); await w.advance(60_000); await todo(a, 2, names); await w.advance(25_000)
  const before = (await look(w, panel, id))!
  await todo(a, 2, [...names, 'Build the second scanner', 'Test the second scanner', 'Write its docs']); await w.advance(1000)
  const after = (await look(w, panel, id))!
  expect(after.p).toBeLessThan(before.p); expect(after.plus).toStartWith('steps')
  await w.advance(5000); expect((await look(w, panel, id))!.p).toBeGreaterThan(after.p)
})

test('background work after the reply moves it on at its own pace', async () => {
  const { w, panel, a, id } = await begin()
  await w.advance(30_000); await a.shell('j1', 'npm run build'); await a.finish('The build runs.')
  await w.advance(2000)
  expect(w.val('s:' + id).due.kind).toBe('jobs')
  const one = (await look(w, panel, id))!; await w.advance(60_000); const two = (await look(w, panel, id))!
  expect(two.p).toBeGreaterThan(one.p); expect(two.p - one.p).toBeLessThan(60)
})

test('its letters grow with the panel, and no line sticks out or loses its words', async () => {
  const { w, panel, a, id } = await begin()
  await todo(a, 1, NAMES); await w.advance(2000)
  const drawn = async (cols: number) => {
    const lane = find(await panel.tree(cols), 'lane-' + id), pct = svgs(lane).find(s => /^\d+%$/.test(s.props.alt)).props
    // What cannot shrink beside each other, so without the small line under the name, has to leave room for the line itself.
    expect(svgs(lane).filter(s => !/ left/.test(s.props.alt) || / done, /.test(s.props.alt)).reduce((n, s) => n + s.props.width, 0)).toBeLessThan(cols * 8 * (cols < 160 ? 1.05 : 0.6))
    expect(says(lane).some(t => /^\d\d:\d\d$/.test(t))).toBe(true)
    return Number(/font-size="(\d+)"/.exec(pct.source)![1])
  }
  const sizes: number[] = []
  for (const cols of [30, 62, 160, 240, 320]) sizes.push(await drawn(cols))
  for (let i = 1; i < sizes.length; i++) expect(sizes[i]!).toBeGreaterThan(sizes[i - 1]!)
  expect(sizes[3]!).toBeGreaterThanOrEqual(32)
})

test('large letters are cut to their room, and signs in a name stay signs', () => {
  expect(fit('Short', 30, 400)).toBe('Short')
  const cut = fit('A very long name that has no room here', 30, 200)
  expect(cut).toEndWith('…'); expect(breadth(cut, 30)).toBeLessThanOrEqual(200)
  const drawn = letters('<b> & "x"', { size: 20, width: 400, color: '#fff' })
  expect(drawn.source).toContain('&lt;b&gt; &amp; &quot;x&quot;'); expect(drawn.alt).toBe('<b> & "x"')
})

test('the texts on the cards grow on a very wide panel, wrap inside the card and lose no word', async () => {
  const { w, panel, a, id } = await begin(), long = 'Read every file that the scanner opens and write down which of them it reads more than once'
  await todo(a, 0, [NAMES[0]!, long, ...NAMES.slice(1)]); await w.advance(2000)
  for (const cols of [160, 240, 480]) {
    const tree = await panel.tree(cols), text = svgs(tree).find(s => s.props.alt === long).props
    expect(Number(/font-size="(\d+)"/.exec(text.source)![1])).toBeGreaterThanOrEqual(22)
    expect(text.width).toBeLessThan(cols * 4 - 100)
    expect(svgs(tree).some(s => /^Pause/.test(s.props.alt ?? ''))).toBe(true)
  }
  expect(lined(long, 30, 500, 60).join(' ')).toBe(long)
  for (const l of lined(`${long} F:/a/very/long/path/without/any/space/in/it/at/all.txt`, 30, 300, 60)) expect(breadth(l, 30)).toBeLessThanOrEqual(300)
  expect(lined(long, 30, 500, 2)).toHaveLength(2); expect(lined(long, 30, 500, 2)[1]).toEndWith('…')
  expect(svgs(await panel.tree(60)).some(s => s.props.alt === long)).toBe(false)
})

test('many sessions: one line each, in a place that stays, with every button, and one opens in its place', async () => {
  const w = new World(), panel = await w.boot('many'), ids = Array.from({ length: 11 }, (_, i) => 'm' + (i + 1))
  for (const id of ids) { const p = await w.boot(id); void p.say('Build number ' + id); await w.advance(500); await todo(p, 1, NAMES) }
  // As in the app, the panel is drawn again and again, and reads the records as it goes.
  for (let i = 0; i < 6; i++) { await panel.tree(255); await w.advance(2000) }
  const boxes = (x: any): string[] => (/^box-/.test(x?.props?.key ?? '') ? [x.props.key.slice(4)] : (x?.children ?? []).flatMap(boxes))
  for (const cols of [30, 62, 160, 255, 480]) {
    const tree = await panel.tree(cols)
    expect(boxes(tree).sort()).toEqual([...ids].sort())
    expect(find(tree, 'race')).toBeUndefined()
    for (const id of ids) {
      for (const key of ['hold-', 'hand-', 'arch-', 'card-']) expect(find(tree, key + id)).toBeDefined()
      const text = says(find(tree, 'box-' + id)).join(' ')
      expect(text).toContain('Step 2 of 6'); expect(text).toMatch(/\d+%/)
    }
  }
  const before = boxes(await panel.tree(255)); await w.advance(240_000); expect(boxes(await panel.tree(255))).toEqual(before)
  expect(says(await panel.tree(255)).join(' ')).not.toContain('Commit and push')
  await panel.press('card-m3'); expect(says(find(await panel.tree(255), 'box-m3')).join(' ')).toContain('Commit and push')
  await panel.press('card-m7')
  // The one opened before stays open: closing it by itself would move the one just pressed.
  expect(says(find(await panel.tree(255), 'box-m3')).join(' ')).toContain('Commit and push'); expect(says(find(await panel.tree(255), 'box-m7')).join(' ')).toContain('Commit and push')
  await panel.press('shut-m7'); expect(find(await panel.tree(255), 'shut-m7')).toBeUndefined()
})
