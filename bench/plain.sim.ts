// Nothing on the panel that only a program can read, and nothing taken for a demand that nobody typed.
import { expect, test } from 'bun:test'
import { isNotice, plain, plainStep, typedIn } from '../hooks/plain'
import { World } from './world'
const DONE = '<task-notification>\n<task-id>bmaoro8v8</task-id>\n<tool-use-id>toolu_01UQBZ2gbsUvZR5sDUwPT5aW</tool-use-id>\n<output-file>C:\\Temp\\claude\\838757565bfd39b2\\tasks\\bmaoro8v8.output</output-file>\n<status>completed</status>\n<summary>Background command "Read the reruns" completed (exit code 0)</summary>\n</task-notification>'
const PEER = 'Another Claude session sent a message while you were working:\n<cross-session-message from="uds:x">Please merge my branch and install it. Then tell me.</cross-session-message>'
test('words for a reader: no tags, no ids, a path by its last part, and a sentence stays a sentence', () => {
  expect(plain('[Image #3] Also, find out why <b>it</b> stops')).toBe('Also, find out why it stops')
  expect(plain('Fix C:\\Temp\\claude\\838757565bfd39b2\\tasks\\view.ts, then test')).toBe('Fix view.ts, then test')
  expect(plain('Read /f/study/app/hooks/rows.ts and https://x.dev/a/b')).toBe('Read rows.ts and https://x.dev/a/b')
  expect(plain(DONE)).toBe(''); expect(plainStep('toolu_01UQBZ2gbsUvZR5sDUwPT5aW', 4)).toBe('Step 4')
  for (const t of ['Make the title blue', 'Is a < b and c > d?', 'Use 50% less / more', 'npm run build && npm test']) expect(plain(t)).toBe(t)
  expect(isNotice(DONE)).toBe(true); expect(isNotice(PEER)).toBe(true); expect(isNotice('Fix the task-notification bug')).toBe(false)
})
test('the end of a job, another session’s message and a reminder are no demand; what you type is', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Do a', 1e9, undefined, true); await w.advance(2000)
  await a.tool('TodoWrite', { todos: [{ content: 'One', status: 'in_progress' }, { content: 'Two', status: 'pending' }] }); await w.advance(2000)
  const told: string[] = []
  for (const [text, kind] of [[DONE, 'task-notification'], [DONE, undefined], [PEER, 'peer'], [PEER, undefined], ['<system-reminder>\nRead the list again and then write it down.\n</system-reminder>', undefined]] as const) { await a.fire('prompt.submit', { text, ...(kind ? { origin: { kind } } : {}) }, async (e: any) => { told.push(...(e.context ?? [])); return { text: e.text } }); await w.advance(3000) }
  const t = await panel.text()
  for (const bad of ['task-notification', 'toolu_', 'bmaoro8v8', 'cross-session', 'merge my branch', 'system-reminder', 'C:\\Temp']) expect([bad, t.includes(bad)]).toEqual([bad, false])
  // Nor is the session asked to put them in its list.
  expect(told.filter(t => t.includes('add every step this message needs'))).toEqual([])
  await a.fire('prompt.submit', { text: 'Make the title blue and then check it in a test', origin: { kind: 'composer' } }, async (e: any) => ({ text: e.text })); await w.advance(3000)
  expect(await panel.text()).toContain('Make the title blue')
})
test('the orange box takes what you typed, and never its own line copied back', () => {
  expect(typedIn('  \u2502  \u2502 + Add : Type a demand or step for lanterns                         + Image  \u2502  \u2502')).toBe('')
  expect(typedIn('| + Add : Type a demand or step for boB     + Image |')).toBe('')
  expect(typedIn('\u2502 \u2502 Make the title blue \u2502')).toBe('Make the title blue')
  for (const t of ['Make the title blue', 'Type a demand or step for the cook, then test it', 'a\n\n  b']) expect(typedIn(t)).toBe(t)
})
