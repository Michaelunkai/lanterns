import { expect, test } from 'claude-code/testing'
import { emptyLearned, estimate, estimateTurn, lastOf } from '../hooks/estimate'
import { replayAll } from '../hooks/history'
import { applyTool } from '../hooks/plan'

test('no evidence: a number at once, marked as a first guess', async () => {
  const e = estimate([{ id: 1, text: 'Build', status: 'now', a: 0 }, { id: 2, text: 'Test', status: 'todo' }], 60_000, emptyLearned())
  expect(e.basis).toBe('guess'); expect(e.isRough).toBe(true); expect(e.total!.mid).toBeGreaterThan(60_000); expect(Object.keys(e.steps).length).toBe(2)
  for (const spent of [0, 60_000, 3_600_000, 40 * 3_600_000]) expect(estimateTurn(spent, emptyLearned()).total!.mid).toBeGreaterThan(20_000)
  for (const m of [5, 60, 600]) expect(estimate([{ id: 1, text: 'Build', status: 'now', a: 0 }], m * 60_000, emptyLearned()).total!.mid).toBeGreaterThan(60_000)
  expect(estimateTurn(60_000, emptyLearned()).basis).toBe("guess")
})
test('less is left as steps finish, and a range is in order', async () => {
  let s = applyTool([], 'TodoWrite', { todos: ['Read a', 'Fix b', 'Test c', 'Test d'].map((content, i) => ({ content, status: i ? 'pending' : 'in_progress' })) }, '', 0)
  let last = Infinity
  for (let i = 1; i < 4; i++) {
    s = applyTool(s, 'mcp__ccd_turn__update_plan', { advance: true }, '', i * 300_000)
    const t = estimate(s, i * 300_000, emptyLearned()).total!
    expect(t.lo <= t.mid && t.mid <= t.hi).toBe(true)
    expect(t.mid).toBeLessThan(last)
    last = t.mid
  }
})
test('steps ticked off together share their time and are not learned from', async () => {
  let s = applyTool([], 'TodoWrite', { todos: [{ content: 'A1', status: 'in_progress' }, { content: 'B2', status: 'pending' }] }, '', 0)
  s = applyTool(s, 'TodoWrite', { todos: [{ content: 'A1', status: 'completed' }, { content: 'B2', status: 'completed' }] }, '', 100_000)
  expect(s.map(x => x.b! - x.a!)).toEqual([50_000, 50_000])
  expect(s.every(x => x.isBatch)).toBe(true)
})
test('tasks made one by one become a list', async () => {
  let s = applyTool([], 'TaskCreate', { subject: 'First' }, 'Task #1 created successfully: First', 0)
  s = applyTool(s, 'TaskCreate', { subject: 'Second' }, { task: { id: '2' } }, 0)
  s = applyTool(s, 'TaskUpdate', { taskId: '2', status: 'in_progress' }, '', 10)
  expect(s.map(x => x.status)).toEqual(['todo', 'now'])
})
test('past sessions are read with the waiting left out', async () => {
  const T0 = Date.parse('2026-12-01T10:00:00Z')
  const line = (sec: number, type: string, content: unknown) => JSON.stringify({ type, timestamp: new Date(T0 + sec * 1000).toISOString(), message: { role: type, content } })
  const plan = (id: string, ...st: string[]) => [{ type: 'tool_use', id, name: 'TodoWrite', input: { todos: st.map((status, i) => ({ content: 'Step ' + i, status })) } }]
  const ok = (id: string) => [{ type: 'tool_result', tool_use_id: id, content: 'ok' }]
  const text = [
    line(0, 'user', 'go'), line(1, 'assistant', plan('a', 'in_progress', 'pending')), line(1, 'user', ok('a')),
    line(120, 'assistant', [{ type: 'tool_use', id: 'q', name: 'AskUserQuestion', input: {} }]), line(4000, 'user', [{ type: 'tool_result', tool_use_id: 'q', content: 'yes' }]),
    line(4061, 'assistant', plan('b', 'completed', 'in_progress')), line(4061, 'user', ok('b')),
    'not json "timestamp"',
    line(4200, 'assistant', plan('c', 'completed', 'completed')), line(4200, 'user', ok('c')),
  ].join('\n')
  const l = replayAll([{ id: 'x', text }])
  expect(l.steps.length).toBe(2)
  expect(Math.round(Math.exp(l.steps[0]!.y) / 1000)).toBe(180)
  expect(l.first).toBe(2)
})
test('the last of several is never earlier than the longest one alone', async () => {
  const a = { lo: 5, mid: 10, hi: 20 }
  expect(lastOf([a, a, a])!.mid).toBeGreaterThan(lastOf([a])!.mid)
})

// The bound was 2.5 minutes a step. Over 111 real lists a session's own pace says more about its next steps than that
// (bench/truth.ts), so now it is only: never as quick as the quick ones.
test('four quick first steps do not set the whole pace for the ones after them', async () => {
  const names = ['Read the notes', 'Check the folders', 'Commit the notes', 'Fill the test disk', 'Undo the stray copy', 'Make the help text safe', 'Final test runs, fix every fail', 'Prove the one-line start', 'Refresh the image', 'Update the change log', 'Remove the test machines', 'Final report']
  const quick = [0.6, 1, 0.5, 2]
  let t = 0
  const steps: any[] = names.map((text, i) => { if (i < 4) { const a = t; t += quick[i]! * 60_000; return { id: i + 1, text, status: 'done', a, b: t } } return { id: i + 1, text, status: i === 4 ? 'now' : 'todo', a: i === 4 ? t : undefined } })
  const e = estimate(steps, t + 9 * 60_000, emptyLearned())
  for (const s of steps.slice(5)) expect(e.steps[s.id]!.mid).toBeGreaterThan(1.1 * 60_000)
  expect(e.total!.mid).toBeGreaterThan(8 * 60_000)
})
