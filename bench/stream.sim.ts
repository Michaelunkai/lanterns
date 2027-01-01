// A card moves while a reply is still being written, and every call says what it does.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
import { newStream, streamed } from '../hooks/stream'
import { doing } from '../hooks/words'
setDefaultTimeout(60_000)
test('a piece of the reply is shown at once, and again as it grows', () => {
  const s = newStream()
  expect(streamed(s, { kind: 'thinking', text: 'Look at the file' })).toBe('Thinking: Look at the file')
  expect(streamed(s, { kind: 'text', text: 'Found it.' })).toBe('Found it.')
  expect(streamed(s, { kind: 'text', text: ' a' })).toBe('')
  expect(streamed(s, { kind: 'text', text: 'b'.repeat(80) })).toContain('bbbb')
  expect(streamed(s, { kind: 'tool', name: 'mcp__fastsh__run' })).toContain('fastsh: run')
  expect(streamed(s, { kind: 'input', json: 'x'.repeat(200) })).toContain('200 characters')
})
test('a call of a tool server says what it was asked', () => {
  expect(doing('mcp__fastsh__run', { cmd: 'bun test ./bench\nmore' })).toBe('fastsh: run: bun test ./bench')
})
test('the words of a reply under way reach the card before the request ends, and only the final ones stay', async () => {
  const w = new World() as any
  const panel = await w.boot('panel'); const a = await w.boot('a')
  w.stepMs = 30_000; a.stream = 'I am reading the log of the app now.'
  void a.say('Do it'); await w.advance(8000)
  expect(await panel.text()).toContain('I am reading the log of the app now.')
  expect(w.val('s:a').says.filter((x: any) => x.isLive).length).toBe(1)
})
