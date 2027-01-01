// Background work leaves the card soon after it ends, whoever started it and however the end is heard of.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { endedIn } from '../hooks/bg'
import { bareCmd, kidName } from '../hooks/kids'
import { World } from './world'
setDefaultTimeout(60_000)
const out = (id: string) => `/c/tasks/${id}.output`
const run = async (p: any, w: World, id: string, more: Record<string, unknown> = {}) => {
  p.bg.set(id, 'sleep 100 ' + id)
  w.outputs.set(out(id), 'working\n')
  await p.tool('Bash', { command: 'sleep 100 ' + id, run_in_background: true, ...more }, { backgroundTaskId: id, backgroundOutputPath: out(id) })
}
const ends = (p: any, w: World, id: string, line = '[exited with code 0]') => { p.bg.delete(id); w.outputs.set(out(id), `working\n\n${line}`) }
/** A session in the middle of a long reply. */
const long = async () => {
  const w = new World(); await w.boot('panel'); const p = await w.boot('a')
  void p.say('Do it', 1e9, undefined, true)
  await w.advance(2000)
  return { w, p }
}
const jobs = (w: World) => w.val('s:a').jobs ?? []
/** What the card says is shown at most every few seconds. */
const SHOWN = 5000

test('a notice in the middle of a reply takes the job off', async () => {
  const { w, p } = await long()
  await run(p, w, 'b1'); await run(p, w, 'b2'); await w.advance(SHOWN)
  expect(jobs(w).length).toBe(2)
  p.bg.delete('b1'); await p.notify('b1'); await w.advance(SHOWN)
  expect(jobs(w)).toEqual(['sleep 100 b2'])
  expect(p.turn).toBeDefined()
})
test('with no notice at all the closing line of the output takes it off', async () => {
  for (const line of ['[exited with code 1]', '[killed]']) {
    const { w, p } = await long()
    await run(p, w, 'b1'); await w.advance(30_000)
    expect(jobs(w).length).toBe(1)
    ends(p, w, 'b1', line); await w.advance(SHOWN)
    expect([line, jobs(w)]).toEqual([line, []])
    expect(w.val('s:a').trail.jobs[0].state).toBe('ended')
  }
})
test('ten of eleven that ended in a long reply leave one', async () => {
  const { w, p } = await long()
  for (let i = 0; i < 11; i++) await run(p, w, 'c' + i)
  for (let i = 0; i < 10; i++) { ends(p, w, 'c' + i); if (i % 2) await p.notify('c' + i) }
  await w.advance(SHOWN)
  expect(jobs(w)).toEqual(['sleep 100 c10'])
})
test('a command of a sub-agent is never the session\'s own, also at a stop that lists it', async () => {
  const { w, p } = await long()
  await run(p, w, 's1', { agentId: 'ag1' }); await w.advance(SHOWN)
  expect(jobs(w)).toEqual([])
  p.isEnding = true; p.saying = 'All of it is done.'; await w.advance(20_000)
  expect(p.turn).toBeUndefined(); expect(jobs(w)).toEqual([])
})
test('TaskStop, also of one already over, and TaskOutput take it off', async () => {
  const { w, p } = await long()
  await run(p, w, 'b1'); await run(p, w, 'b2'); await run(p, w, 'b3'); await w.advance(SHOWN)
  await p.tool('TaskStop', { task_id: 'b1' }, { task_id: 'b1' })
  await p.fire('tool.call', { tool: 'TaskStop', task_id: 'b2', tool_use_id: 't' }, async () => ({ isError: true, text: 'No task found with ID: b2' }))
  await p.tool('TaskOutput', { task_id: 'b3' }, { retrieval_status: 'success', task: { task_id: 'b3', status: 'completed' } })
  await w.advance(SHOWN)
  expect(jobs(w)).toEqual([])
})
test('after a reload: one that ended stays off, one that ends later leaves, a sub-agent\'s stays foreign', async () => {
  const { w, p } = await long()
  await run(p, w, 'b1'); await run(p, w, 'b2'); await run(p, w, 's1', { agentId: 'ag1' }); await w.advance(SHOWN)
  await p.update('../hooks'); await w.advance(1000)
  ends(p, w, 'b1'); await w.advance(SHOWN)
  expect(jobs(w)).toEqual(['sleep 100 b2'])
  p.isEnding = true; p.saying = 'One still runs.'; await w.advance(20_000)
  expect(jobs(w)).toEqual(['sleep 100 b2'])
})
test('a watch\'s event is no end of it', () => {
  expect(endedIn('<task-notification>\n<task-id>m1</task-id>\n<summary>Monitor event</summary>\n<event>line</event>\n</task-notification>')).toEqual([])
  expect(endedIn('<task-notification>\n<task-id>m1</task-id>\n<tool-use-id>t</tool-use-id>\n<status>completed</status>\n</task-notification>')).toEqual(['m1'])
})
test('a row is named by the description, else by the command without the way to its folder', async () => {
  expect(kidName('cd F:/a/b && git stash -q', 'job').toLowerCase()).toBe('git stash -q')
  expect(kidName('cd "C:/x y" && bun test', 'job').toLowerCase()).toBe('bun test')
  expect(kidName("Cd /d 'C:\\x y'; bun test", 'job').toLowerCase()).toBe('bun test')
  expect(kidName('until grep -q done out.txt; do sleep 5; done', 'job').toLowerCase()).toStartWith('until grep')
  expect(bareCmd('cd F:/a/b\nbun test')).toBe('bun test')
  const { w, p } = await long()
  await p.tool('Bash', { command: 'cd "C:/x y" && bun test', run_in_background: true }, { backgroundTaskId: 'n1' })
  await p.tool('Bash', { command: 'cd /x && make', description: 'Build the thing', run_in_background: true }, { backgroundTaskId: 'n2' })
  await w.advance(SHOWN)
  expect(jobs(w)).toEqual(['bun test', 'Build the thing'])
})
test('as on 2027-01-01: woken by one part of a long wait it ticks a step, and the hours of the rest stay in the time left', async () => {
  const { w, p } = await long()
  const list = (n: number) => ({ todos: Array.from({ length: 12 }, (_, i) => ({ content: `Check ${i + 1} (~1 min)`, status: i < n ? 'completed' : i === n ? 'in_progress' : 'pending' })) })
  await p.tool('TodoWrite', list(0)); await w.advance(30_000); await p.tool('TodoWrite', list(1))
  await run(p, w, 'run2'); await run(p, w, 'chain')
  const say = async () => { p.isEnding = true; p.saying = 'Every open step needs the test chain, about 2.5 hours left in all.'; await w.advance(20_000); p.isEnding = false }
  const left = () => w.val('s:a').shown.total / 3_600_000
  await say(); await w.advance(60_000); const a = left(); expect(a).toBeGreaterThan(2.3)
  ends(p, w, 'run2'); await p.notify('run2'); void p.say('run2 is over', 1e9, undefined, true); await w.advance(3000)
  await p.tool('TodoWrite', list(2)); await w.advance(90_000)
  expect(w.val('s:a').shown.target / 3_600_000).toBeGreaterThan(2.2); expect(left()).toBeGreaterThan(a - 0.15)
  // The chain is over too: now only the steps are left.
  ends(p, w, 'chain'); await p.notify('chain'); await w.advance(8000); await p.tool('TodoWrite', list(3)); await w.advance(8000)
  expect(w.val('s:a').shown.target / 3_600_000).toBeLessThan(0.5)
})
