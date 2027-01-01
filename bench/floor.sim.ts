// A list whose steps were ticked in bunches must not claim the other steps take seconds.
import { expect, test } from 'bun:test'
import { floored, leftOf, paceOf, type Due } from '../hooks/due'
import type { Step } from '../hooks/estimate'
const MIN = 60_000
const step = (id: number, status: string, h: number, more: Partial<Step> = {}) => ({ id, text: 'step ' + id, status, h, ...more }) as Step
const steps = [step(1, 'done', MIN, { a: 0, b: 500, isBatch: true }), step(2, 'now', 5 * MIN, { a: 1000 }), step(3, 'todo', 10 * MIN), step(4, 'todo', 20 * MIN)]
const due: Due = { kind: 'list', basis: 'session', isRough: false, finished: 1, history: 9, end: 5000, now: { id: 2, end: 2000 }, todo: { 3: 850, 4: 1700 }, close: 500, lo: 5000, hi: 5000 }
test('each open step shows at least the session’s own guess', () => {
  const left = leftOf(floored(due, steps, 1000), 1000)
  expect(left.steps[3]).toBe(10 * MIN); expect(left.steps[4]).toBe(20 * MIN); expect(left.steps[2]).toBe(5 * MIN)
  expect(left.total).toBeGreaterThanOrEqual(35 * MIN)
})
test('a clock that is already long enough is left as it is; the pace comes from measured steps, within bounds', () => {
  const good = floored(due, steps, 1000); expect(floored(good, steps, 1000)).toBe(good)
  expect(paceOf(steps)).toBe(1)
  const slow = [1, 2, 3, 4, 5, 6, 7, 8].map(i => step(i, 'done', MIN, { a: 0, b: 9 * MIN }))
  expect(paceOf(slow)).toBe(2)
})
test('a step far past its guess shows a figure that grows with its overrun', () => {
  const at = (ran: number) => leftOf(floored({ ...due, now: { id: 2, end: 2000 } }, steps, 1000 + ran), 1000 + ran).steps[2]!
  expect(at(60 * MIN)).toBeGreaterThanOrEqual(15 * MIN)
  expect(at(60 * MIN)).toBeGreaterThan(at(10 * MIN))
})
