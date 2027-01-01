// The panel never gets shorter for a moment and long again: that is what threw the view back to the top while scrolling.
import { expect, test, setDefaultTimeout } from 'bun:test'
import { cardsIn, HOLD, still as steady } from '../hooks/still'
import { World } from './world'
setDefaultTimeout(60_000)
const tree = (ids: string[]) => ({ type: 'Box', props: {}, children: ids.map(id => ({ type: 'Box', props: { key: 'box-' + id }, children: [] })) })

test('a card that is gone for a moment stays drawn; one that is gone for good leaves after the hold', () => {
  let r = steady(undefined, tree(['a', 'b', 'c']), 0, 's'); expect(cardsIn(r.draw)).toBe(3)
  r = steady(r.held, tree(['a']), 1000, 's'); expect(cardsIn(r.draw)).toBe(3)
  r = steady(r.held, tree(['a', 'b', 'c']), 2000, 's'); expect(cardsIn(r.draw)).toBe(3)
  r = steady(r.held, tree(['a', 'b']), 3000, 's'); expect(cardsIn(r.draw)).toBe(3)
  r = steady(r.held, tree(['a', 'b']), 2000 + HOLD + 1, 's'); expect(cardsIn(r.draw)).toBe(2)
})
test('what you do yourself shows at once: an archive, an opened card, another width', () => {
  let r = steady(undefined, tree(['a', 'b', 'c']), 0, 'open=|arch=0'); r = steady(r.held, tree(['a', 'b']), 300, 'open=|arch=1'); expect(cardsIn(r.draw)).toBe(2)
})
test('more cards show at once', () => {
  let r = steady(undefined, tree(['a']), 0, 's'); r = steady(r.held, tree(['a', 'b']), 100, 's'); expect(cardsIn(r.draw)).toBe(2)
})
test('60 drawings of 20 running sessions: the same cards, in the same order, every time', async () => {
  const w = new World() as any
  const panel = await w.boot('panel'); const all: any[] = []
  for (let i = 0; i < 19; i++) { const p = await w.boot('s' + String(i).padStart(2, '0')); void p.say('work'); all.push(p); await w.advance(300) }
  // In its first seconds a session is drawn from the app's list, then from its own record: after that nothing moves.
  await w.advance(25_000)
  const keys = async () => { const out: string[] = []; const f = (x: any): void => { const k = x?.props?.key; if (typeof k === 'string' && /^box-/.test(k)) out.push(k); (x?.children ?? []).forEach?.(f) }; f(await panel.tree(120)); return out.join(' ') }
  const first = await keys(); expect(first.split(' ').length).toBeGreaterThanOrEqual(19)
  for (let i = 0; i < 60; i++) { await w.advance(1000); expect(await keys()).toBe(first) }
})
