// The minutes: learned from your own files, counting down, never rising by themselves, never less than the steps left.
import { expect, test } from 'bun:test'
import { emptyLearned, estimate, estimateTurn, learnSteps, type Learned, type Step } from '../hooks/estimate'
import { leftOf, nextList, startReply, type Due } from '../hooks/due'
import { firstFigure, timePlan } from '../hooks/demand'
import { pastReader, voiceOf } from '../hooks/past'
import { askedOf, learnTalk } from '../hooks/talks'
import { agree } from '../hooks/view'
import { statedIn } from '../hooks/stated'
import { forget, steady } from '../hooks/steady'
import type { Beat } from '../hooks/beat'
import { World } from './world'

const T0 = Date.parse('2026-12-01T10:00:00Z')
const line = (sec: number, type: string, content: unknown, more = {}) => JSON.stringify({ type, timestamp: new Date(T0 + sec * 1000).toISOString(), entrypoint: 'claude-desktop', message: { role: type, content }, ...more })
const say = (sec: number, text: string, more = {}) => line(sec, 'user', text, more)
const answer = (sec: number, more = {}) => line(sec, 'assistant', [{ type: 'text', text: 'Done.' }], more)
const call = (sec: number, id: string, name = 'Bash', input: unknown = {}) => line(sec, 'assistant', [{ type: 'tool_use', id, name, input }])
const back = (sec: number, id: string, content = 'ok') => line(sec, 'user', [{ type: 'tool_result', tool_use_id: id, content }])
const read = (lines: string[], l: Learned = emptyLearned(), id = 'x') => { const r = pastReader(l, id); lines.forEach(r.feed); return r.learned() }
const secs = (l: Learned) => (l.talks ?? []).map(t => Math.round(Math.exp(t.y) / 1000))

test('a reply runs from your message to its answer, through summaries, notes, command output and what you add meanwhile', () => {
  expect(secs(read([
    say(0, 'Build it'), call(60, 'a'), back(120, 'a'), say(121, 'This session is being continued from a previous conversation.'),
    say(122, '<system-reminder>note</system-reminder>'), call(180, 'b'), say(200, 'also the icon'), back(240, 'b'), answer(300),
    say(5000, '<command-name>/compact</command-name>'), say(5001, '<local-command-stdout>Compacted</local-command-stdout>'), say(9000, 'Next thing'), answer(9060),
  ]))).toEqual([300, 60])
})
test('one that you stopped, a run started by a script and a copy of a session teach nothing', () => {
  expect(secs(read([say(0, 'Go'), call(60, 'a'), say(61, '[Request interrupted by user for tool use]'), say(100, 'Other'), answer(150)]))).toEqual([50])
  expect(secs(read([say(0, 'Go', { entrypoint: 'sdk-cli' }), answer(60, { entrypoint: 'sdk-cli' })]))).toEqual([])
  const plan = (id: string, sec: number, ...st: string[]) => [call(sec, id, 'TodoWrite', { todos: st.map((status, i) => ({ content: 'Step ' + i, status })) }), back(sec, id)]
  const file = [say(0, 'Go'), ...plan('p', 1, 'in_progress', 'pending', 'pending'), call(50, 'w'), back(100, 'w'), ...plan('q', 100, 'completed', 'in_progress', 'pending'), call(150, 'v'), back(200, 'v'), ...plan('r', 200, 'completed', 'completed', 'in_progress'), answer(260)]
  const once = read(file)
  // The last step ends with the answer, though nothing ticked it.
  expect(once.steps.map(s => Math.round(Math.exp(s.y) / 1000))).toEqual([99, 100, 60])
  expect(once.scores.length).toBeGreaterThan(0)
  const twice = read(file, once, 'copy')
  expect([twice.steps.length, twice.talks!.length, twice.scores.length]).toEqual([once.steps.length, once.talks!.length, once.scores.length])
  // Steps are learned from a list that was never finished, too.
  expect(read(file.slice(0, 7)).steps.length).toBe(1)
  expect(read([say(0, 'Go'), ...plan('z', 5, 'completed', 'completed'), answer(30)]).talks!.length).toBe(1)
})
test('what the app writes is not taken for your words', () => {
  expect(['[Request interrupted by user]', '<task-notification>x', '<system-reminder>x</system-reminder>', '<system-reminder>x</system-reminder> Fix it', '<command-message>go</command-message> now'].map(x => voiceOf(x).is)).toEqual(['stop', 'back', 'none', 'prompt', 'prompt'])
})
test('replies are told apart by the command, the words and the length of the message', () => {
  let l = emptyLearned()
  for (let i = 0; i < 40; i++) {
    l = learnTalk(l, 20 * 60_000 * (1 + (i % 5) / 10), askedOf('<command-message>big</command-message> <command-args>do all of it ' + i, false, 60_000))
    l = learnTalk(l, 30_000 * (1 + (i % 5) / 10), askedOf('ok thanks ' + i, false, 60_000))
  }
  const mid = (t: string) => estimateTurn(0, l, askedOf(t, false, 60_000)).total!.mid / 60_000
  expect(mid('<command-message>big</command-message> <command-args>do all of it now')).toBeGreaterThan(12)
  expect(mid('ok thanks')).toBeLessThan(2)
})

let seed = 1
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const names = (n: number) => Array.from({ length: n }, (_, i) => `${['Read', 'Fix', 'Test', 'Build'][i % 4]} thing ${i}`)
test('read again and again, a countdown falls by itself and never rises, also long past its time; its total is never less than its steps', () => {
  for (let k = 1; k <= 60; k++) {
    seed = k * 7919
    const n = 2 + Math.floor(rnd() * 25)
    let t = 0
    let steps: Step[] = names(n).map((text, i) => ({ id: i + 1, text, status: i ? 'todo' : 'now', ...(i ? {} : { a: 0 }) }))
    let due: Due = nextList(undefined, [], steps, estimate(steps, 0, emptyLearned()), 0)
    let last = Infinity
    for (let i = 0; i < n; i++) {
      let isFirst = true
      for (const end = t + 60_000 * Math.exp(2.4 * rnd() - 0.6) * (rnd() < 0.1 ? 20 : 1); t < end; t += 13_000) {
        const time = leftOf(due, t)
        expect(time.total).toBeLessThanOrEqual(last)
        // Falls by the clock until the step under way has used all its time and what was saved.
        if (!time.isHeld && !time.isAbout && !time.isOver && !isFirst) expect(last - time.total).toBeGreaterThan(0)
        last = time.total
        isFirst = false
        const drawn = agree(time, steps, [])
        const open = steps.filter(s => s.status === 'now' || s.status === 'todo')
        if (time.total > 60_000) expect(drawn.total).toBeGreaterThanOrEqual(open.reduce((a, s) => a + (drawn.of.get(String(s.id)) ?? 0), 0))
        expect(time.total + 1).toBeGreaterThanOrEqual(Object.values(time.steps).reduce((a, v) => a + v, 0))
      }
      const before = steps
      steps = steps.map((s, j): Step => (j === i ? { ...s, status: 'done', b: t } : j === i + 1 ? { ...s, status: 'now', a: t } : s))
      due = nextList(due, before, steps, estimate(steps, t, emptyLearned()), t)
      expect(leftOf(due, t).total).toBeLessThanOrEqual(last + 1)
      last = leftOf(due, t).total
    }
  }
}, 60_000)
test('what outlasts its time holds at a figure that never rises, and never reads as nothing', () => {
  const d = startReply(estimateTurn(0, emptyLearned()), 0)
  const first = leftOf(d, 0).total
  const held = leftOf(d, d.end + 5 * 60_000)
  expect(held).toMatchObject({ isAbout: true, isOver: false, isHeld: false })
  expect(held.total).toBeGreaterThanOrEqual(60_000)
  expect(held.total).toBeLessThan(first / 2)
  expect(leftOf(d, d.end + 5 * 3_600_000).total).toBe(held.total)
})
test('a tiny demand is a few minutes at most, whatever the ones before it came to, and more things take more', () => {
  const big: Learned = { ...emptyLearned(), asks: Array(12).fill(Math.log(12 * 60_000)) }
  const own = learnSteps(big, names(60).map((text, i): Step => ({ id: i + 1, text, status: 'done', a: 0, b: 70_000 + (i % 7) * 10_000 })), 1)
  for (const l of [emptyLearned(), big, own]) {
    for (const x of ['fix a typo', 'Make the button blue', 'rename it to Notes please']) expect(firstFigure(x, l)).toBeLessThanOrEqual(3 * 60_000)
    const four = firstFigure('- add an export to csv\n- write the docs\n- test it on the phone\n- publish the release', l)
    expect(four).toBeGreaterThan(firstFigure('add an export to csv', l))
    // A plan that names each little check does not blow it up.
    const plan = timePlan(['Find the word', 'Change the word', 'Run its test', 'Look at the result'], [], 0, l, 'fix a typo').reduce((a, s) => a + s.ms, 0)
    expect(plan).toBeLessThanOrEqual(6 * 60_000)
  }
})
const words = (x: any): string => (typeof x === 'string' ? x : (x?.children ?? []).map(words).join('\n'))
test('in the panel: hours past its time nothing has risen, and no card says it runs over', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Go'); await w.advance(1000)
  await a.tool('TodoWrite', { todos: names(3).map((content, i) => ({ content, status: i < 2 ? 'completed' : 'in_progress' })) }); await w.advance(3000)
  const big = async () => { const t = words(await panel.tree(60)); return Number(/^in (\d+) min$/m.exec(t)?.[1] ?? 0) }
  let last = await big()
  expect(last).toBeGreaterThan(0)
  for (let i = 0; i < 90; i++) { await w.advance(60_000); const n = await big(); expect(n).toBeLessThanOrEqual(last); last = n }
  const t = words(await panel.tree(60))
  expect(t).toMatch(/^\d+ min\nabout$/m); expect(t).not.toMatch(/past its time|running over|longer than|Not done yet|No sign of life|under 1 min|Finishing now/)
}, 60_000)

test('a length a step states is the least it is given, and a limit or a rhythm is not one', () => {
  expect(['sleep 100, then append line b', 'sleep 5m', 'Watch it for 10 minutes', 'Run a 40-minute soak', 'sleep 10 then sleep 20'].map(x => statedIn(x) / 1000)).toEqual([100, 300, 600, 2400, 30])
  expect(['Check it runs under 5 minutes', 'Run tests every 10 minutes', 'Fix 3 tests', 'Reply within 10 min'].map(statedIn)).toEqual([0, 0, 0, 0])
  // Seen in the real panel: "sleep 100" stood at under a minute, after steps that had taken seconds.
  const l = learnSteps(emptyLearned(), names(60).map((text, i): Step => ({ id: i + 1, text, status: 'done', a: 0, b: 6000 })), 1)
  let steps: Step[] = ['Write line a', 'Step 2: sleep 100, then append line b', 'Step 3: sleep 100, then append line c', 'Look at the file'].map((text, i) => ({ id: i + 1, text, status: i ? 'todo' : 'now', ...(i ? {} : { a: 0 }) }))
  let due = nextList(undefined, [], steps, estimate(steps, 0, l), 0)
  const check = (t: number, ids: number[]) => { const time = leftOf(due, t), of = agree(time, steps, []).of; for (const id of ids) { expect(time.steps[id]!).toBeGreaterThanOrEqual(99_000); expect(of.get(String(id))!).toBeGreaterThanOrEqual(60_000) } }
  check(0, [2, 3])
  const before = steps
  steps = steps.map((s, i): Step => (i === 0 ? { ...s, status: 'done', b: 4000 } : i === 1 ? { ...s, status: 'now', a: 4000 } : s))
  due = nextList(due, before, steps, estimate(steps, 4000, l), 4000)
  check(4000, [2, 3])
})
test('with its steps unchanged no card rises, whatever its session writes; a shown reason still counts', () => {
  forget()
  const steps = names(16).map((text, i): Step => ({ id: i + 1, text, status: i < 5 ? 'done' : i === 5 ? 'now' : 'todo', ...(i === 5 ? { a: 0 } : {}) }))
  const b = (ms: number, s = steps) => ({ id: 'a', state: 'work', steps: s, ms, turn: 0, since: undefined }) as unknown as Beat
  const clock = (total: number, t: number, more = {}): Due => ({ kind: 'list', end: t + total * 60_000, now: { id: 6, end: t + 60_000 }, todo: Object.fromEntries(steps.slice(6).map(s => [s.id, ((total - 1) * 60_000) / 10])), close: 0, lo: t, hi: t + 9e6, basis: 'session', isRough: false, finished: 5, history: 9, ...more })
  const drawn = (t: number, d: Due, s = steps) => leftOf(steady(b(t, s), d, t)!, t).total / 60_000
  const M = 60_000
  expect(drawn(0, clock(8, 0))).toBeCloseTo(8)
  // Seen in the real panel: 8 min, a minute later 19, still 5 of 16 done. An older version gave the running step a longer time.
  expect(drawn(M, clock(19, M, { plus: { ms: 11 * M, n: 1, at: M, why: 'long' } }))).toBeCloseTo(7)
  // A clock made anew, without a word why.
  expect(drawn(M + 5000, clock(14, M + 5000))).toBeLessThanOrEqual(7)
  // A tick does not raise it either, and its parts still add up.
  const ticked = steps.map((s, i): Step => (i === 5 ? { ...s, status: 'done', b: M } : i === 6 ? { ...s, status: 'now', a: M } : s))
  const d = steady(b(M + 6000, ticked), clock(12, M + 6000), M + 6000)!
  const l = leftOf(d, M + 6000)
  expect(l.total).toBeLessThanOrEqual(7 * M)
  expect(l.total + 1).toBeGreaterThanOrEqual(Object.values(l.steps).reduce((a, v) => a + v, 0))
  // Added steps say so, and count.
  expect(drawn(M + 7000, clock(15, M + 7000, { plus: { ms: 6 * M, n: 3, at: M + 7000, why: 'steps' } }), [...ticked, { id: 17, text: 'More', status: 'todo' }])).toBeCloseTo(15)
  // Less is always taken.
  expect(drawn(M + 8000, clock(4, M + 8000), ticked)).toBeCloseTo(4)
})
test('in the panel: a session that goes on by itself with the same steps starts no longer count; your request may', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Go'); await w.advance(1000)
  await a.tool('TodoWrite', { todos: names(3).map((content, i) => ({ content, status: i < 2 ? 'completed' : 'in_progress' })) }); await w.advance(20 * 60_000)
  const total = () => leftOf(w.val('s:a').due, w.val('s:a').ms + (w.now - (w.val('s:a').since ?? w.now))).total
  const held = total()
  expect(held).toBeLessThanOrEqual(2 * 60_000)
  await a.finish('More to come.'); await w.advance(500)
  void a.say('<task-notification>a job is done</task-notification>'); await w.advance(3000)
  expect(total()).toBe(held); expect(w.val('s:a').due.plus?.why).not.toBe('message')
  await a.finish('Waiting.'); await w.advance(500)
  void a.say('Now do it all over again please'); await w.advance(3000)
  expect(total()).toBeGreaterThan(held); expect(w.val('s:a').due.plus.why).toBe('message')
})
test('as on 2027-01-01: an hour of tests, then forty steps ticked in bunches: 550 open steps are hours, not one and a half', () => {
  const M = 60_000, steps: Step[] = []; let t = 0, id = 0
  const done = (n: number, ms: number) => { for (let i = 0; i < n; i++) { steps.push({ id: ++id, text: 'Part ' + id, status: 'done', h: 3 * M, a: t, b: t + ms, isBatch: n > 1 }); t += ms } }
  for (let i = 0; i < 12; i++) done(1, 4 * M)
  for (let i = 0; i < 4; i++) { done(1, 3 * M); done(10, 12_000) }
  for (let i = 0; i < 550; i++) steps.push({ id: ++id, text: 'Part ' + id, status: i ? 'todo' : 'now', h: 3 * M, ...(i ? {} : { a: t }) })
  const h = estimate(steps, t, emptyLearned()).total!.mid / 3_600_000; console.log('hours', h.toFixed(1))
  // 52 steps in 68 minutes: 550 more at that pace are 12 hours.
  expect(h).toBeGreaterThan(7); expect(h).toBeLessThan(18)
})
