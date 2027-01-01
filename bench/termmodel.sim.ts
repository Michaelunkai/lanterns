// A terminal has no app: a model you press there goes in with the request itself, under its full name.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { fullId } from '../hooks/models'
import { World } from './world'
setDefaultTimeout(60_000)
const CLI = { env: { CLAUDE_CODE_ENTRYPOINT: 'cli' } }

test('a bare family name becomes the full one, a full one stays', () => {
  expect(fullId('haiku')).toBe('claude-haiku-5-5')
  expect(fullId('claude-sonnet-4-5-20250929')).toBe('claude-sonnet-4-5-20250929')
})

test('a model that never ran here is taken: own card, another working one, one at rest, and all at once', async () => {
  const w = new World() as any; w.noSet = true
  const panel = await w.boot('panel', CLI); await panel.tree()
  const a = await w.boot('a', CLI), b = await w.boot('b', CLI), c = await w.boot('c', CLI)
  for (const p of [a, b]) void p.say('Do it', 1e9)
  void c.say('Do it'); await w.advance(8_000); await c.finish('Which way?'); await w.advance(10_000)
  const last = (p: any) => p.ranOn.at(-1)?.model
  await panel.press('model-a=haiku'); await w.advance(16_000)
  expect(last(a)).toBe('claude-haiku-5-5')
  await panel.press('card-b'); await panel.press('model-b=claude-haiku-5-5'); await w.advance(16_000)
  expect(last(b)).toBe('claude-haiku-5-5')
  await panel.press('card-c'); await panel.press('model-c=claude-haiku-5-5'); await w.advance(5_000); void c.say('Go on'); await w.advance(16_000)
  expect(last(c)).toBe('claude-haiku-5-5')
  await panel.press('fold-set'); await panel.press('all-model=fable'); await w.advance(16_000)
  expect([last(a), last(b)]).toEqual(['claude-fable-5-2', 'claude-fable-5-2'])
  expect(await panel.text()).not.toContain('was not set')
})
