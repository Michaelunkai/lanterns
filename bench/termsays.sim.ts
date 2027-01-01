// A terminal keeps your place by rows from the top, so the box with a session's own words is as tall with its first
// message as with its fifth: nothing under it moves while you are scrolled down.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
const CLI = { env: { CLAUDE_CODE_ENTRYPOINT: 'cli' } }
const find = (x: any, key: string): any => (x?.props?.key === key ? x : (x?.children ?? []).reduce?.((got: any, y: any) => got ?? find(y, key), undefined))

test('the box of what a terminal session says is as tall from the start as when it is full', async () => {
  const w = new World() as any; const panel = await w.boot('panel', CLI), p = await w.boot('t1', CLI)
  void p.say('Do it', 1e9); await w.advance(800)
  await p.tool('TodoWrite', { todos: [{ content: 'Build', status: 'in_progress' }, { content: 'Test', status: 'pending' }] }); await w.advance(6000)
  const tall = async () => find(await panel.term(100), 'live-t1')?.children[0]?.props?.height
  const first = await tall()
  expect(first).toBeGreaterThan(3)
  for (let i = 1; i <= 7; i++) { await p.speak(`Message number ${i}: reading the numbers and checking them one by one, then writing down what was found.`); await w.advance(3000) }
  expect(await tall()).toBe(first)
})
