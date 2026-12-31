// The line of each session under "Who finishes when", looked at every second while sessions work: it only goes
// forward, goes back for added work alone, stays under 100 until the end, and is the same count as the card's minutes.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
import { leftOf } from '../hooks/due'
import { reading } from '../hooks/beat'
setDefaultTimeout(60_000)

const find = (x: any, key: string): any => (x?.props?.key === key ? x : (x?.children ?? []).map((y: any) => find(y, key)).find(Boolean))
const words = (x: any): string[] => (typeof x === 'string' ? [x] : (x?.children ?? []).flatMap(words))
const svgs = (x: any): any[] => (x?.type === 'Svg' ? [x] : (x?.children ?? []).flatMap(svgs))
type Look = { p: number; said: number; ring: number; plus: string; left: number; steps: number } | undefined
async function look(w: World, panel: any, id: string, cols = 60): Promise<Look> {
  const tree = await panel.tree(cols), lane = find(tree, 'lane-' + id)
  if (!lane) return undefined
  const b = w.val('s:' + id), plus = b.due?.plus
  return {
    p: find(lane, 'gone').props.flexGrow, said: parseInt(words(lane).find(t => /^\d+%$/.test(t))!), ring: parseInt(/(\d+)% done/.exec(svgs(find(tree, 'card-' + id))[0].props.alt)![1]!),
    plus: plus ? plus.why + Math.round(plus.at) + '/' + (b.due.adds ?? []).length : '', left: leftOf(b.due, reading(b, w.now)).total, steps: b.steps.length,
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
        const now = await look(w, panel, id, [30, 60, 120][looks % 3])
        if (!now) continue
        looks++
        expect(now.p).toBeLessThanOrEqual(99); expect(now.said).toBe(Math.floor(now.p + 1e-9)); expect(Math.abs(now.ring - now.p)).toBeLessThanOrEqual(1)
        if (last && now.p < last.p - 1e-6) { falls++; expect(now.plus).not.toBe(last.plus) }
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

test('it is the same count as the minutes on the card', async () => {
  const { w, panel, a, id } = await begin(), from = w.val('s:' + id).turn
  await todo(a, 0, NAMES)
  let checked = 0
  for (let i = 0; i < 4; i++) {
    await todo(a, i, NAMES); await w.advance(1000)
    const first = (await look(w, panel, id))!, b = w.val('s:' + id), spent = reading(b, w.now) - from
    if (Math.abs(first.p - (100 * spent) / (spent + first.left)) < 0.05) checked++
    await w.advance(40_000)
  }
  expect(checked).toBe(4)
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
  expect(words(lane).join(' ')).toContain('Needs you')
})

test('added steps take it back once, and it goes on from there', async () => {
  const { w, panel, a, id } = await begin(), names = NAMES.slice(0, 3)
  await todo(a, 0, names); await w.advance(60_000); await todo(a, 1, names); await w.advance(60_000); await todo(a, 2, names); await w.advance(125_000)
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
