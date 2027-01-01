// Model and effort: the exact name on every card, one press to change, live. All in a made-up world.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { choicesIn, offer } from '../hooks/models'
import { World } from './world'
setDefaultTimeout(60_000)
// A panel reads the others only once it has been drawn.
const open = async (w: World) => { const p = await w.boot('panel'); await p.tree(); return p }
const at = async (p: any, key: string) => (await p.offers(key)).value
const buttons = async (p: any, key: string) => {
  const f = (x: any): any[] => [...(String(x?.props?.key ?? '').startsWith(key + '=') ? [x.props.key.slice(key.length + 1)] : []), ...(x?.children ?? []).flatMap?.(f) ?? []]
  return f(await p.tree())
}

test('model and effort are dropdowns: closed they name what is on, one press opens one and shuts the other, one press picks and closes, in the app and in a terminal', async () => {
  const w = new World(); const panel = await open(w); const a = await w.boot('a'); void a.say('Do it'); await w.advance(16_000)
  const has = (t: any, k: string): any => (t?.props?.key === k ? t : (t?.children ?? []).map((y: any) => has(y, k)).find(Boolean)), says = (x: any): string => (typeof x === 'string' ? x : (x?.props?.alt ?? '') + (x?.children ?? []).map(says).join(''))
  for (const t of [await panel.tree(200), await panel.term(150)]) for (const k of ['all-model', 'all-effort', 'model-a', 'effort-a']) { expect([k, !!has(t, 'dd-' + k), !!has(t, 'menu-' + k)]).toEqual([k, true, false]) }
  expect(await buttons(panel, 'effort-a')).toEqual([]); expect(says(has(await panel.tree(200), 'dd-effort-a'))).toContain('Medium ▾')
  await panel.press('dd-model-a'); await panel.press('dd-effort-a')
  for (const t of [await panel.tree(200), await panel.term(150)]) expect([!!has(t, 'menu-model-a'), !!has(t, 'menu-effort-a')]).toEqual([false, true])
  expect(await buttons(panel, 'effort-a')).toEqual(['low', 'medium', 'high', 'xhigh', 'max'])
  await panel.press('effort-a=max'); await w.advance(16_000)
  expect(!!has(await panel.tree(200), 'menu-effort-a')).toBe(false); expect(says(has(await panel.term(150), 'dd-effort-a'))).toContain('Max ▾')
  await panel.press('dd-all-effort'); await panel.press('all-effort=low'); await w.advance(16_000)
  expect(await at(panel, 'effort-a')).toBe('Low')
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
  // With many sessions each stands in one line, and its model in its open card.
  for (let i = 0; i < 15; i++) { await panel.press('card-app:local_p' + i); expect(await at(panel, 'model-app:local_p' + i)).toBe('Sonnet 5.6') }
})

test('a 1M context model is named as such', async () => {
  const w = new World(); const panel = await open(w); const p = w.plain('p'); p.set = { model: 'claude-opus-5-6[1m]', effort: 'high' }; void p.say('x'); await w.advance(20_000)
  expect(await at(panel, 'model-app:local_p')).toBe('Opus 5.6 (1M)')
})

test('the app menu that only names families, some twice, gives one button per model with its exact name', () => {
  const said = choicesIn({ models: ['sonnet', 'opus', 'haiku', 'fable', 'sonnet[1m]', 'opus[1m]', 'fable[1m]', 'opusplan'] })
  const got = offer(said, ['claude-opus-5-6'], [])
  expect(got.map(c => c.label).sort()).toEqual(['Fable 5.2', 'Haiku 5.5', 'Opus 5.6', 'Sonnet 5.6'])
  expect(got.map(c => c.id).sort()).toEqual(['fable', 'haiku', 'opus', 'sonnet'])
})

test('a session at rest is set in the app at once, from the panel too, and its card says so', async () => {
  const w = new World(); const panel = await open(w); const a = await w.boot('a'); void a.say('Do it'); await w.advance(8_000); await a.finish('Which way do you want it?'); await w.advance(10_000)
  await panel.press('effort-a=max'); await w.advance(3_000)
  expect(w.sets.some((x: any[]) => x[0] === 'a' && x[1] === 'effort' && x[2] === 'max' && x[3] !== 'self')).toBe(true)
  expect(a.set.effort).toBe('max'); expect(await at(panel, 'effort-a')).toBe('Max'); expect(await panel.text()).not.toContain('Now on')
})
