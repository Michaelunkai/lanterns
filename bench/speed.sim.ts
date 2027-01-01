import { expect, test } from 'bun:test'
import { heed, heldUp, newHeed, SPEED } from '../hooks/speed'
test('a foreground wait with other steps open is told once; in the background it is not', () => {
  const h = newHeed()
  expect(heed(h, 'Bash', { command: 'sleep 300' }, 3)).toContain('only waited')
  for (let i = 0; i < 4; i++) expect(heed(h, 'Bash', { command: 'sleep 4' + i + '0' }, 3)).toBeUndefined()
  expect(heed(h, 'Bash', { command: 'sleep 500' }, 3)).toContain('only waited')
  expect(heed(newHeed(), 'Bash', { command: 'sleep 300', run_in_background: true }, 3)).toBeUndefined()
  expect(heed(newHeed(), 'Bash', { command: 'sleep 300' }, 0)).toBeUndefined()
  expect(heed(newHeed(), 'Bash', { command: 'until grep -q x f; do sleep 5; done' }, 1)).toBeDefined()
})
test('the third run of the same call with nothing changed is told; an edit starts over', () => {
  const h = newHeed(); heed(h, 'Edit', { file_path: 'a' }, 0); const run = () => heed(h, 'Bash', { command: 'bun test' }, 0)
  expect(run()).toBeUndefined(); expect(run()).toBeUndefined(); expect(run()).toContain('three times')
  const g = newHeed(); heed(g, 'Edit', { file_path: 'b' }, 0); const t = () => heed(g, 'Bash', { command: 'bun test' }, 0)
  t(); t(); heed(g, 'Edit', { file_path: 'a' }, 0); expect(t()).toBeUndefined()
  expect(SPEED).toContain('never sit idle')
})
test('a long command in the foreground is told, and counted as time held up', () => {
  const h = newHeed()
  expect(heed(h, 'Bash', { command: 'bun test' }, 2, 300_000)).toContain('held this session for 5 min')
  expect(heed(newHeed(), 'Bash', { command: 'bun test', run_in_background: true }, 2, 300_000)).toBeUndefined()
  expect(heldUp('Bash', { command: 'bun test' }, 300_000)).toBe(300_000)
  expect(heldUp('Bash', { command: 'sleep 30' }, 30_000)).toBe(30_000)
  expect(heldUp('Bash', { command: 'ls' }, 900)).toBe(0)
  expect(heldUp('Read', {}, 90_000)).toBe(0)
})
