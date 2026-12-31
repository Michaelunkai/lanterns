// Model and effort: the exact name on every card, one press to change, live. All in a made-up world.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
// A panel reads the others only once it has been drawn.
const open = async (w: World) => { const p = await w.boot('panel'); await p.tree(); return p }
const at = async (p: any, key: string) => (await p.offers(key)).value
const buttons = async (p: any, key: string) => {
  const f = (x: any): any[] => [...(String(x?.props?.key ?? '').startsWith(key + '=') ? [x.props.key.slice(key.length + 1)] : []), ...(x?.children ?? []).flatMap?.(f) ?? []]
  return f(await p.tree())
}

test('every offered model and level is a button of its own: one press changes it', async () => {
  const w = new World(); const panel = await open(w); const a = await w.boot('a'); void a.say('Do it'); await w.advance(16_000)
  expect(await buttons(panel, 'effort-a')).toEqual(['low', 'medium', 'high', 'xhigh', 'max'])
  await panel.press('effort-a=max'); await w.advance(16_000)
  expect(await at(panel, 'effort-a')).toBe('Max')
})

test('a paused session whose model is changed in the app shows it by itself', async () => {
  const w = new World(); const panel = await open(w); const a = await w.boot('a'); void a.say('Do it'); await w.advance(16_000)
  await panel.press('hold-a'); await w.advance(10_000)
  a.set = { model: 'claude-opus-5-6', effort: 'low' }; await w.advance(45_000)
  expect(await at(panel, 'model-a')).toBe('Opus 5.6'); expect(await at(panel, 'effort-a')).toBe('Low')
})

test('every session without the mod gets its model, also the thirteenth and later', async () => {
  const w = new World(); const panel = await open(w)
  const all = Array.from({ length: 15 }, (_, i) => w.plain('p' + i)); for (const p of all) { p.set = { model: 'claude-sonnet-5-6', effort: 'high' }; void p.say('x') }
  await w.advance(60_000)
  for (let i = 0; i < 15; i++) expect(await at(panel, 'model-app:local_p' + i)).toBe('Sonnet 5.6')
})

test('a 1M context model is named as such', async () => {
  const w = new World(); const panel = await open(w); const p = w.plain('p'); p.set = { model: 'claude-opus-5-6[1m]', effort: 'high' }; void p.say('x'); await w.advance(20_000)
  expect(await at(panel, 'model-app:local_p')).toBe('Opus 5.6 (1M)')
})
