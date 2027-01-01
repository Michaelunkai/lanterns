// A session that has finished and does nothing any more has no card.
import { expect, test } from 'bun:test'
import { roster, type World } from '../hooks/roster'
import type { Beat } from '../hooks/beat'
const NOW = 10_000_000
const beat = (more: Partial<Beat>) => ({ v: 1, id: 'a', lid: 'local_a', title: 'A', folder: '', at: NOW, moved: NOW, startedAt: 0, ms: 0, turn: 0, steps: [{ id: 1, text: 'x', status: 'done' }], first: 0, helpers: 0, state: 'rest', ...more }) as Beat
const shows = (b: Beat, row = { lid: 'local_a', title: 'A', label: 'A', cwd: '', state: 'idle', isRunning: false, at: NOW }) => roster({ now: NOW, self: 'me', beats: [b], rows: [row], idle: new Map([['local_a', NOW - 60_000]]), busy: new Map(), verdicts: new Map(), orders: new Map(), holds: new Map() } as World).show.length
test('finished: reply over or list through, nothing of its own running', () => {
  expect(shows(beat({}))).toBe(0)
  expect(shows(beat({ state: 'done' }))).toBe(0)
  expect(shows(beat({ next: { at: NOW + 1000, why: 'Going on' } }))).toBe(0)
  expect(shows(beat({ steps: [{ id: 1, text: 'x', status: 'now' }], next: { at: NOW - 120_000, why: 'Going on' } } as any))).toBe(0)
  expect(shows(beat({ state: 'work', moved: NOW - 20_000 }))).toBe(0)
})
test('not finished: at work, a job of its own, a go-on about to happen, a question', () => {
  expect(shows(beat({ state: 'work' }))).toBe(1)
  expect(shows(beat({ jobs: [{ id: 'j' }] as any }))).toBe(1)
  expect(shows(beat({ steps: [{ id: 1, text: 'x', status: 'now' }], next: { at: NOW + 1000, why: 'Going on' } } as any))).toBe(1)
  expect(shows(beat({ state: 'ask' }))).toBe(1)
})
