// A step file of any length is read whole, also by a copy of the mod that has just been loaded over an older one.
import { expect, test } from 'bun:test'
import { fileItems } from '../hooks/plan'
import { applyTool } from '../hooks/plan'
test('790 steps in a file are 790 steps, quickly', () => {
  const text = Array.from({ length: 790 }, (_, i) => `- [${i < 90 ? 'x' : i === 90 ? '~' : ' '}] Step ${i} · CLI: what it is about (~3 min)`).join('\n')
  const items = fileItems(text)!; expect(items.length).toBe(790)
  const at = performance.now(); let s = applyTool([], 'TodoWrite', { todos: items }, undefined, 0); s = applyTool(s, 'TodoWrite', { todos: items.map((x, i) => (i === 90 ? { ...x, status: 'completed' } : x)) }, undefined, 1000)
  expect(s.length).toBe(790); expect(s.filter(x => x.status === 'done').length).toBe(91); expect(performance.now() - at).toBeLessThan(400)
})
