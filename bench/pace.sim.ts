// The quickest full way, nothing skipped, nothing stops by itself.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { FINE_ALL, longStep, ruleSteps, type Demand } from '../hooks/demand'
import type { Step } from '../hooks/estimate'
import { counted, decide, fresh, goText, isWanted, MOST, type Facts, type Going } from '../hooks/going'
import { asksLeave, droppedLine, missing, putBack, track, untold } from '../hooks/pace'
import { World } from './world'
setDefaultTimeout(60_000)

const step = (id: number, text: string, status: Step['status'] = 'todo'): Step => ({ id, text, status })
const demand = (text: string, state: Demand['state'] = 'taken'): Demand => ({ v: 2, id: 'd', sid: 'a', title: 'a', text, at: 0, state, since: 0, ms: 1, plan: 'none' })
const facts: Facts = { isOn: true, isAwaited: false, limits: [] }
const open = [step(1, 'Build the parser'), step(2, 'Write the report', 'now')]
const card = (steps = open, state = 'rest') => ({ id: 'a', steps, state }) as any
const ended = (why: any, more: Partial<Going> = {}, error?: string): Going => ({ ...fresh(), ...more, end: { at: 0, why, ...(error ? { error } : {}) } })
const word = (g: Going, b = card(), f = facts) => decide(b, g, f, 1e7)

test('every session is told: quickest full way, side by side, long waits in the background; no rule lost and no longer', () => {
  for (const t of ['quickest way that fully meets the demand', 'say which', 'side by side', 'in the background', 'fine-grained', 'none skipped', 'final check', 'Do not stop, pause or hand off', 'needing no permission', 'Never end a reply only to wait', 'only a start', 'Split coarse steps', 'on top when they come first', 'tick it only once done', 'never merge or drop']) expect(FINE_ALL).toContain(t)
  expect(FINE_ALL.length).toBeLessThan(1508 + 60 * 4)
  expect(longStep('Build it', 40)).toContain('why it takes longer')
  expect(longStep('Build it', 40)).toContain('quicker way')
})

test('dropped steps and unlisted demands are found; marked, renamed and split ones are not', () => {
  const before = [step(1, 'Build the parser', 'done'), step(2, 'Write the report'), step(3, 'Test the upload of large files', 'now')]
  expect(missing(before, [before[0]!, before[1]!])).toEqual(['Test the upload of large files'])
  expect(missing(before, [before[0]!, before[1]!, step(3, 'Test the upload of large files', 'skip')])).toEqual([])
  expect(missing(before, [before[0]!, before[1]!, step(3, 'Uploads checked')])).toEqual([])
  expect(missing(before, [before[0]!, before[1]!, step(4, 'Make large files'), step(5, 'Test the upload of them')])).toEqual([])
  // Cut finer in other words, as the mod itself asks.
  const big = [step(1, 'Read it', 'done'), step(2, 'Run the full test suite', 'now'), step(3, 'Write notes')]
  expect(missing(big, [big[0]!, step(4, 'Unit checks'), step(5, 'Integration pass'), big[2]!])).toEqual([])
  expect(missing(big, [big[0]!, step(4, 'Something else'), big[2]!])).toEqual(['Run the full test suite'])
  // A list never ticked, replaced by a full one, was only a start.
  expect(missing([step(1, 'Do what was asked', 'now')], [step(2, 'Read the task'), step(3, 'Fix login')])).toEqual([])
  expect(missing(before, before, [demand('Add a dark theme to settings')])).toEqual(['Add a dark theme to settings'])
  expect(missing(before, [...before, step(4, 'Dark theme in settings')], [demand('Add a dark theme to settings')])).toEqual([])
  expect(missing(before, before, [demand('Add a dark theme', 'listed')])).toEqual([])
})

test('a planned demand is not listed by a generic final check', () => {
  const text = 'Add a dark theme to the settings page. Remember the choice after a restart.'
  const d = { ...demand(text), steps: ruleSteps(text).map(t => ({ text: t, ms: 1 })) }
  const other = [step(1, 'Alpha engine', 'done'), step(2, 'Test the parser in a real run', 'done'), step(3, 'Final check of every demand', 'done')]
  expect(missing([], other, [d])).toEqual([text])
  expect(missing([], [...other, step(4, 'Add a dark theme to the settings page'), step(5, 'Remember the choice after a restart')], [d])).toEqual([])
})

test('a dropped step stays noted until it is back, and is told once', () => {
  const a = [step(1, 'Alpha engine', 'done'), step(2, 'Bravo mirror'), step(3, 'Charlie gate', 'now')]
  const one = track(undefined, a, [a[0]!, a[2]!])
  expect(one).toEqual(['Bravo mirror'])
  expect(untold(one, undefined)).toEqual(one!)
  expect(untold(one, ['Bravo mirror'])).toEqual([])
  expect(track(one, [a[0]!, a[2]!], [a[0]!, a[2]!])).toEqual(one!)
  expect(track(one, [a[0]!, a[2]!], [a[0]!, a[2]!, step(4, 'Bravo mirror', 'done')])).toBeUndefined()
  expect(putBack(one!)).toContain('- Bravo mirror')
  expect(droppedLine(3)).toBe('3 steps were dropped from the list: put back')
})

test('a finished list with something missing sends the session on once, with the exact words', () => {
  const done = [step(1, 'Build the parser', 'done')]
  expect(word(ended('answer'), card(done, 'done')).do).toBe('none')
  const g = ended('answer', { miss: ['Write the report'] })
  expect(word(g, card(done)).do).toBe('go')
  expect(isWanted(card(done), g)).toBe(true)
  expect(goText(card(done), g)).toContain('- Write the report')
  expect(goText(card(done), g)).toContain('approves nothing')
  expect(word(g, card(done, 'ask')).do).toBe('none')
})

test('every way a reply can end with steps open', () => {
  expect(word(ended('answer')).do).toBe('go')
  expect(word(ended('cut')).do).toBe('go')
  expect(word(ended('quiet')).do).toBe('go')
  for (const e of ['rate_limit', 'overloaded', 'server_error', 'unknown', 'max_output_tokens']) expect([e, word(ended('error', { tried: 1 }, e)).do]).toEqual([e, 'go'])
  // Real blocks are yours.
  for (const e of ['authentication_failed', 'billing_error', 'invalid_request', 'model_not_found', 'account_on_hold']) expect([e, word(ended('error', {}, e)).do]).toEqual([e, 'stop'])
  expect(word(ended('refusal')).do).toBe('stop')
  expect(word(ended('stopped')).do).toBe('none')
  // A question is left to you for two minutes; then it goes on once with what needs no answer.
  expect(word(ended('answer'), card(open, 'ask'))).toMatchObject({ kind: 'ask' }); expect(word(ended('answer', { asked: 1 }), card(open, 'ask')).do).toBe('none')
  // Never in circles.
  expect(word(ended('answer', { idle: MOST })).do).toBe('stop')
  let g: Going = { ...fresh(), isOn: true, open: 2 }
  for (let i = 0; i < MOST; i++) g = { ...counted(g, open, 0), isOn: true }
  expect(g.idle).toBeGreaterThanOrEqual(MOST)
})

test('a question that only asks leave to go on is no question; a real one is', () => {
  for (const t of ['Shall I continue?', 'Two parts are done.\n\nShould I go on with the next step?', 'Do you want me to keep going?', 'Would you like me to proceed with the remaining steps?', 'Want me to continue with step 4 (the scanner)?', 'Continue?', 'Let me know if you want me to continue.', 'Let me know whether I should carry on.', '**May I proceed?**']) expect([t, asksLeave(t)]).toEqual([t, true])
  for (const t of ['Shall I delete the old backup?', 'Which drive should I use?', 'Should I use drive D or E? Shall I continue?', 'Next I would delete the folder.\n\nShall I proceed?', 'I need your approval for this. Shall I continue?', 'I am waiting for you. Shall I go on?', 'Shall I continue with the purchase?', 'Shall I proceed to push it?', 'I will continue later.', 'Is this what you wanted?', 'Do you want me to continue using the old format?', 'Shall I continue with the next step, deleting the old backup?', 'Shall I proceed with step 4: dropping the table?', 'Want me to continue with the next part, installing the driver?']) expect([t, asksLeave(t)]).toEqual([t, false])
})

const on = (w: World): World => { w.store.set('goon', { v: true, n: 1 }); return w }
const list = (p: any, items: [string, string][]) => p.tool('TodoWrite', { todos: items.map(([content, status]) => ({ content, status })) })
const begin = async (w: World) => { await w.boot('panel'); const a = await w.boot('a'); void a.say('Do it', 1e9, undefined, true); await w.advance(2000); return a }

test('in the app: "Shall I continue?" and "I will continue later" are sent on; a real question is left', async () => {
  for (const [words, goes] of [['Shall I continue?', true], ['I will continue later.', true], ['Which of the two drives?', false], ['Shall I delete the old backup?', false], ['I will not erase the disk without your approval.', false], ['Please confirm which drive to use.', false], ['The old files stay until you say so.', false]] as const) {
    const a0 = on(new World()); const a = await begin(a0); await list(a, [['Alpha engine', 'in_progress'], ['Bravo mirror', 'pending']]); await a.finish(words); await a0.advance(5000)
    expect([words, a.prompts.length > 1]).toEqual([words, goes]); if (!goes) expect([words, a0.val('s:a').state]).toEqual([words, 'ask'])
  }
})
test('in the app: it asks leave again and again and does nothing: not sent on in circles', async () => {
  const w = on(new World()); const a = await begin(w); await list(a, [['Alpha engine', 'in_progress'], ['Bravo mirror', 'pending']])
  for (let i = 0; i < 20; i++) { if (a.turn) await a.finish('Shall I continue?'); await w.advance(10_000) }
  expect(a.prompts.length).toBeLessThanOrEqual(8); expect(w.val('s:a').state).toBe('ask')
})
test('in the app: a dropped step is told at once, shows on the card, and a finished list without it goes on', async () => {
  const w = on(new World()); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Do it', 1e9, undefined, true); await w.advance(2000)
  await list(a, [['Alpha engine', 'completed'], ['Bravo mirror', 'in_progress'], ['Charlie gate', 'pending']])
  await list(a, [['Alpha engine', 'completed'], ['Charlie gate', 'in_progress']])
  expect(a.notes.join('')).toContain('- Bravo mirror'); await w.advance(5000)
  expect(w.val('s:a').dropped).toEqual(['Bravo mirror']); expect(w.val('s:a').droppedTold).toEqual(['Bravo mirror'])
  await w.advance(2000); expect(await panel.text()).toContain('1 step was dropped from the list: put back')
  await list(a, [['Alpha engine', 'completed'], ['Charlie gate', 'completed']]); await a.finish('All done.'); await w.advance(5000)
  // Told while it worked, so the end does not tell it again.
  expect(a.prompts.length).toBe(1)
})
test('in the app: a demand from the panel with no step when the list is finished sends it on once', async () => {
  const w = on(new World()); const a = await begin(w); await list(a, [['Alpha engine', 'in_progress']])
  w.store.set('a:d1', { v: { ...demand('Add a dark theme to settings'), id: 'd1', at: w.now, since: w.now }, n: 1 }); await w.advance(20_000)
  await list(a, [['Alpha engine', 'completed']]); await a.finish('All done.'); await w.advance(5000)
  expect(a.prompts.length).toBe(2); expect(a.prompts[1]).toContain('- Add a dark theme to settings')
  await a.finish('It is done already.'); await w.advance(600_000); expect([a.prompts.length, ...a.prompts.slice(2)]).toEqual([2])
})
test('in the app: a demand never given a step is found at a later end too, with steps still open', async () => {
  const w = on(new World()); const a = await begin(w); await list(a, [['Alpha engine', 'in_progress'], ['Bravo mirror', 'pending']])
  w.store.set('a:d2', { v: { ...demand('Add a dark theme to settings'), id: 'd2', at: w.now, since: w.now }, n: 1 }); await w.advance(20_000)
  await a.finish('Part one is under way.'); await w.advance(5000)
  expect(a.prompts.at(-1)).toContain('- Add a dark theme to settings'); expect(w.val('s:a').droppedTold).toEqual(['Add a dark theme to settings'])
})
