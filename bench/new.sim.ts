// A session just opened has a card on every panel within two seconds, before anything is asked of it.
import { expect, test } from 'bun:test'
import { World } from './world'

const card = (p: any, id: string) => p.has('card-' + id)

test('opened beside a slow, crowded panel: its card is there within two seconds, and stays', async () => {
  const w = new World() as any; w.isNewlyOpened = true
  const a = await w.boot('a')
  // Five at work make every panel read the records seldom.
  for (const id of ['a', 'b', 'c', 'd', 'e']) void (id === 'a' ? a : await w.boot(id)).say('work')
  await w.advance(60_000)
  await w.boot('fresh')
  await w.advance(2000)
  expect(await card(a, 'fresh')).toBe(true)
  await w.advance(200_000)
  expect(await card(a, 'fresh')).toBe(true)
}, 60_000)

test('once it has replied and finished, it has no card', async () => {
  const w = new World() as any; w.isNewlyOpened = true
  const a = await w.boot('a')
  const b = await w.boot('b')
  await w.advance(2000)
  expect(await card(a, 'b')).toBe(true)
  void b.say('hello', 2)
  await w.advance(60_000)
  expect(await card(a, 'b')).toBe(false)
}, 60_000)

test('closed unused: its card goes', async () => {
  const w = new World() as any; w.isNewlyOpened = true
  const a = await w.boot('a')
  const b = await w.boot('b')
  await w.advance(2000)
  await b.quit()
  await w.advance(30_000)
  expect(await card(a, 'b')).toBe(false)
}, 60_000)
