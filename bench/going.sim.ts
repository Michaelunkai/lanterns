// Sessions that go on by themselves until every step is done, and are brought back when they broke off.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { decide, fresh, goText, waitsForYou } from '../hooks/going'
import { World } from './world'
// Going on is off until you turn it on: these tests turn it on, as your press does.
const on = (w: World): World => { w.store.set("goon", { v: true, n: 1 }); return w }
setDefaultTimeout(60_000)
type Plan = { steps: number; perStep?: number; perTurn?: number; words?: string; isLazy?: boolean; /** Every open step needs the background job: none is finished while one runs. */ needsJob?: boolean }
const names = (n: number) => Array.from({ length: n }, (_, i) => `Part ${i + 1}`)
const list = (p: any, n: number, done: number) => p.tool('TodoWrite', { todos: names(n).map((content, i) => ({ content, status: i < done ? 'completed' : i === done ? 'in_progress' : 'pending' })) })
/** Works like a model does: some actions a step, a tick after each, and it ends its reply whenever it likes. */
export function works(p: any, plan: Plan) {
  let acts = 0, inTurn = 0
  p.done ??= 0
  p.brain = async () => {
    if (p.asked0 === undefined) { p.asked0 = true; await list(p, plan.steps, p.done) }
    acts++; inTurn++
    if (acts >= (plan.perStep ?? 2) && !plan.isLazy && !(plan.needsJob && p.bg.size > 0) && p.done < plan.steps) { acts = 0; p.done++; await list(p, plan.steps, p.done) }
    if (p.done >= plan.steps || inTurn >= (plan.perTurn ?? 3)) { inTurn = 0; p.isEnding = true; p.saying = p.done >= plan.steps ? 'All of it is done.' : plan.words ?? `${p.done} parts are done. Next comes part ${p.done + 1}.` }
  }
}
const start = async (w: World, id: string, plan: Plan) => { const p = await w.boot(id); works(p, plan); void p.say('Do ' + id, 1e9, undefined, true); return p }
const has = (p: any, t: string) => p.text().then((x: string) => x.includes(t))
const steps = (w: World, id: string) => w.val('s:' + id).steps.map((s: any) => s.status)

test('28: a session that ends its reply with steps left goes on until every one is done, then stops', async () => {
  const w = on(new World()); const panel = await w.boot('panel'), a = await start(w, 'a', { steps: 14 })
  for (let i = 0; i < 40 && a.done < 14; i++) { await w.advance(10_000); if (a.done < 14) expect(await has(panel, 'Session a')).toBe(true) }
  await w.advance(20_000)
  expect(a.done).toBe(14); expect(new Set(steps(w, 'a'))).toEqual(new Set(['done'])); expect(a.turn).toBeUndefined()
  const n = a.requests; await w.advance(3_600_000); expect(a.requests).toBe(n)
  // The terms are given once, the short form after that, and it says outright that it approves nothing.
  const goes = a.prompts.slice(1); expect(goes.length).toBeGreaterThan(5); expect(goes.filter((t: string) => t.includes('approves nothing')).length).toBe(1); expect(goes[1].length).toBeLessThan(260)
  expect(w.val('proof').goon.ok).toBeGreaterThan(0)
})
test('28: your Stop, Pause, handoff, alloff and archive end it', async () => {
  for (const how of ['stop', 'stop between', 'pause', 'handoff', 'archive', 'alloff']) {
    const w = on(new World()); const panel = await w.boot('panel'), a = await start(w, 'a', { steps: 60 }); await w.advance(61_000)
    if (how === 'stop between') { for (let i = 0; i < 300 && a.turn; i++) await w.advance(100); expect(a.turn).toBeUndefined(); await a.stop() }
    if (how === 'stop') { for (let i = 0; i < 300 && !a.turn; i++) await w.advance(100); await a.stop() }
    if (how === 'pause') await panel.press('hold-a')
    if (how === 'archive') await panel.press('arch-a')
    if (how === 'handoff') { a.brain = undefined; await panel.press('hand-a') }
    if (how === 'alloff') { a.brain = undefined; await panel.press('all-alloff'); await w.advance(1000); await panel.press('all-alloff') }
    await w.advance(60_000); const n = a.requests; await w.advance(3 * 3_600_000)
    expect([how, a.requests - n, a.turn]).toEqual([how, 0, undefined])
    if (how === 'pause') { await panel.press('hold-a'); await w.advance(30_000); expect(a.requests).toBeGreaterThan(n) }
    // After your Stop, your next message is what sets it going, and from then on it keeps going again.
    if (how.startsWith('stop')) { const m = a.prompts.length; void a.say('Go on then', 1e9, undefined, true); await w.advance(200_000); expect(a.prompts.length).toBeGreaterThan(m + 1) }
  }
// Eighteen simulated hours: past a minute of real time on a busy computer.
}, 240_000)
test('28: a question, an open permission, a plan and words that wait for you are left to you', async () => {
  for (const words of ['Shall I delete the old backup?', 'I will not erase the disk without your approval.', 'Please confirm which drive to use.', 'The old files stay until you say so.']) {
    const w = on(new World()); const panel = await w.boot('panel'), a = await start(w, 'a', { steps: 9, words, isLazy: true }); await w.advance(60_000)
    const n = a.prompts.length; expect([words, n]).toEqual([words, 1]); await w.advance(3_600_000)
    // After two minutes it is sent on once with what needs no answer. That message answers and approves nothing.
    expect([words, a.prompts.length, w.val('s:a').state]).toEqual([words, 2, 'ask']); expect(a.prompts[1]).toContain('this is no answer and no approval')
    // The card asks you, takes the answer itself and offers the session. "Answer it" is only for what the app alone can answer.
    expect(await has(panel, 'Asks you')).toBe(true); expect(JSON.stringify(await panel.tree())).toContain('"own-'); expect(await panel.has('go-a')).toBe(true)
    void a.say('Yes', 1e9, undefined, true); await w.advance(1000); expect(w.val('s:a').state).toBe('work')
  }
  const w = on(new World()); await w.boot('panel'); const a = await w.boot('a'); void a.say('Do it'); await w.advance(2000); await list(a, 4, 1); a.ask('Which one?'); await w.advance(3_600_000); expect(a.prompts.length).toBe(1)
})
test('28: one that can work beside its open question does all of it, each go without an answer given for you', async () => {
  const w = on(new World()); await w.boot('panel'); const a = await start(w, 'a', { steps: 9, words: 'Shall I delete the old backup?' }); await w.advance(3_600_000)
  expect(a.done).toBe(9); expect(a.prompts[1]).toContain('this is no answer and no approval')
})
test('28: words that only sound like it do not stop a session', () => {
  for (const t of ['Three of nine parts are done. Next comes the scanner.', 'Once the build is over I go on.', 'I am waiting for the tests.', 'Let me know if you want anything changed.', 'It works on your machine now.', 'When you open it, the list is sorted.']) expect([t, waitsForYou(t)]).toEqual([t, undefined])
  for (const t of ['I am waiting for your go-ahead.', 'Done so far.\n\nI need your password for the server.', "I won't push this before you have read it.", 'Tell me which of the two you want.']) expect(waitsForYou(t)).toBeTruthy()
})
test('28: a turned-down action stays turned down while the other steps go on; a refusal and errors only you can mend are not pushed past', async () => {
  const w = on(new World()); const panel = await w.boot('panel'), a = await w.boot('a'); void a.say('Do it', 1e9, undefined, true); await w.advance(2000); await list(a, 6, 1)
  await a.fire('tool.call', { tool: 'Bash', command: 'rm -r x', tool_use_id: 'no' }, async () => ({ deny: 'Not allowed by the rules' })); a.isEnding = true; a.saying = 'That was turned down.'; await w.advance(4100); a.brain = undefined
  // The action the stand-in runs by itself after a request comes first, so the refusal is set again right at the end.
  expect(decide({ id: 'a', steps: [{ id: 1, text: 'x', status: 'todo' }], state: 'rest' } as any, { ...fresh(), end: { at: 0, why: 'answer', denied: 'no' } }, { isOn: true, isAwaited: false, limits: [] }, 1e6).do).toBe('go')
  expect(goText({ steps: [{ id: 1, text: 'x', status: 'todo' }] } as any, { ...fresh(), end: { at: 0, why: 'answer', denied: 'not by the rules' } })).toContain('do not try it again or work around it')
  for (const error of ['refusal', 'billing_error', 'authentication_failed']) {
    const w = on(new World()); const panel = await w.boot('panel'), a = await start(w, 'a', { steps: 30 }); await w.advance(30_000); a.failure = { error, times: 1 }; await w.advance(20_000)
    const n = a.requests; await w.advance(3_600_000); expect([error, a.requests]).toEqual([error, n]); expect(w.val('s:a').state).toBe('ask'); expect(await has(panel, 'Go on')).toBe(true)
    await panel.press('more-a'); await w.advance(30_000); expect(a.requests).toBeGreaterThan(n)
  }
  void panel
})
test('28: a usage limit is waited out to the minute it resets, a server error a little longer each time', async () => {
  const w = on(new World()); const panel = await w.boot('panel'), a = await start(w, 'a', { steps: 12 }); await w.advance(30_000)
  const reset = w.now + 2 * 3_600_000; a.limits = [{ kind: 'five_hour', percentUsed: 100, resetsAt: new Date(reset).toISOString() }]; a.failure = { error: 'rate_limit', times: 1 }; await w.advance(20_000)
  const n = a.requests; expect(await has(panel, 'It goes on when that resets')).toBe(true); expect(await has(panel, 'Session a')).toBe(true)
  await w.advance(reset - w.now - 1000); expect(a.requests).toBe(n)
  a.limits = [{ kind: 'five_hour', percentUsed: 1, resetsAt: new Date(reset + 5 * 3_600_000).toISOString() }]; await w.advance(60_000); expect(a.requests).toBeGreaterThan(n)
  a.failure = { error: 'server_error', times: 4 }; await w.advance(30 * 60_000); expect(a.failure).toBeUndefined(); expect(a.done).toBe(12); expect(a.requests).toBeLessThan(80)
})
test('28: a limit is waited out through a restart of the app', async () => {
  const w = on(new World()); await w.boot('panel'); const a = await start(w, 'a', { steps: 12 }); await w.advance(30_000)
  const reset = w.now + 3_600_000; a.limits = [{ kind: 'seven_day', percentUsed: 100, resetsAt: new Date(reset).toISOString() }]; a.failure = { error: 'rate_limit', times: 1 }; await w.advance(20_000)
  for (const p of [...w.procs.values()]) p.kill()
  await w.advance(600_000); await w.boot('panel'); const b = await w.boot('a'); works(b, { steps: 12 }); b.done = a.done; b.asked0 = true
  await w.advance(reset - w.now - 1000); expect(b.requests).toBe(0); await w.advance(60_000); expect(b.requests).toBeGreaterThan(0)
})
test('28: a background job is left alone, and the session goes on when it ends', async () => {
  const w = on(new World()); const panel = await w.boot('panel'), a = await start(w, 'a', { steps: 8, needsJob: true }); await w.advance(3000); await a.shell('s1', 'cargo run --bin full_run'); await w.advance(120_000)
  // Sent on once to work on the steps that do not need the job. It finds none, and from then on it waits.
  expect(a.turn).toBeUndefined(); expect(a.done).toBeLessThan(8); const n = a.prompts.length; expect(n).toBe(2); expect(a.prompts[1]).toContain('a background job of yours is still running')
  await w.advance(8 * 60_000); expect(a.prompts.length).toBe(n); expect(await has(panel, 'Waits for its background job')).toBe(true)
  // Then it looks at the job itself, seldom: after 10, 15, 20 and 30 minutes. Waiting on is no failure, so it never gives up.
  await w.advance(180 * 60_000); const looks = a.prompts.slice(n); expect(looks.length).toBeGreaterThanOrEqual(5); expect(looks.length).toBeLessThanOrEqual(8)
  expect(looks.every((t: string) => t.includes('check that it still moves'))).toBe(true); expect(await has(panel, 'Waits for its background job')).toBe(true); expect(await has(panel, 'without finishing a step')).toBe(false)
  // The app tells the session itself.
  a.bg.clear(); void a.say('<task-notification>done</task-notification>'); await w.advance(200_000); expect(a.done).toBe(8)
})
test('28: with a background job and one open step it is not sent on; with other steps that can be done it does them', async () => {
  const w = on(new World()); await w.boot('panel'); const a = await w.boot('a'); void a.say('Do it'); await w.advance(2000); await list(a, 4, 3); await a.shell('s1', 'cargo run --bin full_run'); await a.finish('The last one waits for the job.'); await w.advance(500_000); expect(a.prompts.length).toBe(1); await w.advance(3_600_000); expect(a.prompts.length).toBeGreaterThan(1); expect(a.prompts[1]).toContain('check that it still moves')
  const x = on(new World()); await x.boot('panel'); const b = await start(x, 'b', { steps: 8 }); await x.advance(3000); await b.shell('s1', 'cargo run --bin full_run'); await x.advance(600_000); expect(b.bg.size).toBe(1); expect(b.done).toBe(7); expect(b.turn).toBeUndefined()
})
test('28: after three goes that finish nothing it stops, says why, and one button sets it going again', async () => {
  const w = on(new World()); const panel = await w.boot('panel'), a = await start(w, 'a', { steps: 5, isLazy: true, words: 'The server at the other end does not answer.' }); await w.advance(900_000)
  expect(a.prompts.length).toBeLessThanOrEqual(8); expect(a.prompts.length).toBeGreaterThan(3); const n = a.requests; await w.advance(240_000); expect(a.requests).toBe(n)
  const t = await panel.text(); expect(t).toContain('went on several times without finishing a step'); expect(t).toContain('The server at the other end does not answer.')
  // Nobody presses: it tries another way by itself, seldom, and works again once that is possible.
  const p = a.prompts.length; await w.advance(6 * 3_600_000); expect(a.prompts.length).toBeGreaterThan(p); expect(a.prompts.length - p).toBeLessThanOrEqual(8); expect(a.prompts[p]).toContain('take another way')
  works(a, { steps: 5 }); await panel.press('more-a').catch(() => 0); await w.advance(5 * 3_600_000); expect(a.done).toBe(5)
})
test('28: steps ticked with nothing done behind them are looked at once', async () => {
  const w = on(new World()); await w.boot('panel'); const a = await w.boot('a'); void a.say('Do it', 1e9, undefined, true); await w.advance(2000); await list(a, 6, 1); await a.finish('One is done.')
  await w.advance(1600); expect(a.turn).toBeDefined(); await list(a, 6, 6); await a.finish('All done.'); await w.advance(5000)
  expect(a.prompts.at(-1)).toContain('ticked steps in your last reply without doing anything'); await a.finish('They are really done.'); const n = a.prompts.length; await w.advance(600_000); expect(a.prompts.length).toBe(n)
})
test('28: the switch turns it off everywhere, and what a go costs is counted', async () => {
  const w = on(new World()); const panel = await w.boot('panel'), a = await start(w, 'a', { steps: 60 }); await panel.press('goon'); await w.advance(120_000); expect(a.prompts.length).toBe(1)
  await panel.press('goon'); await w.advance(60_000); expect(a.prompts.length).toBeGreaterThan(1)
})
test('28: it takes no turn from you: your message and an added demand go first', async () => {
  const w = on(new World()); const panel = await w.boot('panel'), a = await start(w, 'a', { steps: 20 }); await w.advance(12_000)
  for (let i = 0; i < 60 && a.turn; i++) await w.advance(500)
  await panel.type('a', 'Add a map'); await w.advance(20_000); expect(a.file.filter((x: any) => JSON.stringify(x).includes('Add a map') && x.type !== 'queue-operation').length).toBe(1)
  await w.advance(600_000); expect(a.done).toBe(20)
})

test('29: a session whose process closes in the middle is opened again by another one, once, and goes on where it was', async () => {
  for (const at of [3000, 9500, 14_000, 21_300]) {
    const w = on(new World()); await w.boot('panel'); await w.boot('other'); const a = await start(w, 'a', { steps: 9 }); await w.advance(at); const done = a.done; a.kill(); await w.advance(200_000)
    const b = w.procs.get('a'); expect([at, b.alive, b === a]).toEqual([at, true, false]); expect(w.revived).toEqual(['a'])
    expect(b.prompts.length).toBe(2); expect(b.prompts[1]).toContain('cut off'); works(b, { steps: 9 }); b.done = done; b.asked0 = true; await w.advance(200_000); expect(steps(w, 'a').every((s: string) => s === 'done')).toBe(true); expect(w.revived.length).toBe(1)
  }
})
test('29: never one that you paused, stopped, archived or finished, and not one that keeps closing', async () => {
  for (const how of ['paused', 'stopped', 'archived', 'done', 'asks', 'closing']) {
    const w = on(new World()); const panel = await w.boot('panel'), a = await start(w, 'a', { steps: how === 'done' ? 1 : 40, words: how === 'asks' ? 'Which one?' : undefined }); await w.advance(how === 'done' || how === 'asks' ? 60_000 : 9000)
    if (how === 'paused') { await panel.press('hold-a'); await w.advance(5000) }
    if (how === 'stopped') { await a.stop(); await w.advance(5000) }
    if (how === 'archived') { a.isArchived = true }
    if (how === 'closing') { const boot = w.boot.bind(w); w.boot = async (id: any, o: any) => { const p = await boot(id, o); if (id === 'a') w.after(5000, () => p.kill()); return p } }
    w.procs.get('a').kill(); await w.advance(3 * 3_600_000)
    expect([how, w.revived.length]).toEqual([how, how === 'closing' ? 3 : 0])
    if (how === 'closing') { expect(await has(panel, 'It was opened again several times')).toBe(true); expect(await has(panel, 'Restart')).toBe(true); await panel.press('more-a'); await w.advance(8000); expect(w.revived.length).toBe(4) }
  }
})
test('29: a computer that slept wakes up with everything still in place, and nothing is started twice', async () => {
  const w = on(new World()); const panel = await w.boot('panel'), a = await start(w, 'a', { steps: 6, perStep: 40, perTurn: 1000 }); await w.advance(20_000)
  // Asleep: the clock jumps and no timer ran.
  w.now += 5 * 3_600_000; for (const t of w.timers) t.at += 5 * 3_600_000; await w.advance(120_000)
  expect(w.revived).toEqual([]); expect(a.prompts.length).toBe(1); expect(a.turn).toBeDefined(); expect(await has(panel, 'Session a')).toBe(true)
})
test('29: a request that never gets an answer is given up after fifteen minutes; a long command never is', async () => {
  const w = on(new World()); await w.boot('panel'); const a = await start(w, 'a', { steps: 6 }); await w.advance(5000)
  w.toolMs = 5 * 3_600_000; await w.advance(4 * 3_600_000); expect(a.prompts.length).toBe(1); expect(a.turn).toBeDefined()
  w.toolMs = 5000; await w.advance(2 * 3_600_000); expect(a.done).toBe(6)
  const b = await start(w, 'b', { steps: 6 }); w.stepMs = 1e9; await w.advance(14 * 60_000); expect(b.prompts.length).toBe(1); w.stepMs = 4000; await w.advance(10 * 60_000); expect(b.prompts[1]).toContain('the last request got no answer'); expect(b.done).toBe(6)
})
test('29: a job whose process has gone without a word wakes its session; one that only is quiet does not', async () => {
  const w = on(new World()); w.processes = []; await w.boot('panel'); const a = await start(w, 'a', { steps: 8, needsJob: true }); await w.advance(3000); await a.shell('s1', 'cargo run --bin full_run'); await w.advance(120_000)
  // The one time it is sent on to work beside the job is behind it now.
  const n = a.prompts.length; expect(n).toBe(2); expect(a.turn).toBeUndefined(); await w.advance(8 * 60_000); expect(a.prompts.length).toBe(n); await w.advance(3 * 3_600_000)
  // A quiet one is only looked at now and then; nothing says it has ended.
  expect(a.prompts.slice(n).every((t: string) => t.includes('check that it still moves'))).toBe(true); const n2 = a.prompts.length
  const c = a.bg.get('s1'); a.bg.delete('s1'); await w.advance(480_000); expect(a.prompts.length).toBeGreaterThan(n2); expect(a.prompts[n2]).toContain('ended and nothing told you so'); expect(a.prompts[n2]).toContain(c); expect(a.done).toBe(8)
})
test('29: an ending that nobody told of is noticed by what the app says, not by silence', async () => {
  const w = on(new World()); await w.boot('panel'); const a = await start(w, 'a', { steps: 6 }); await w.advance(6000); a.isUntold = true; a.turn.isAborted = true; a.turn.stop?.(); a.turn = undefined; await w.advance(1000); a.isUntold = false; await w.advance(30_000); expect(a.prompts.length).toBeGreaterThan(1)
})
for (const from of [7, 41, 977]) test(`28, 29: crashes, errors and restarts at random moments, from ${from}: every session ends with all its steps done, each done once`, async () => {
  let seed = from; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  let crashes = 0
  for (let round = 0; round < 5; round++) {
    const w = on(new World()); await w.boot('panel'); const ids = ['a', 'b', 'c'], done: Record<string, number> = {}
    const boot = w.boot.bind(w)
    w.boot = async (id: any, o: any) => { const old = w.procs.get(id); const p = await boot(id, o); if (ids.includes(id)) { p.done = old?.done ?? 0; p.asked0 = old?.asked0; works(p, { steps: 7, perStep: 1 + (round % 3), perTurn: 2 + (round % 4) }) } return p }
    for (const id of ids) void (await w.boot(id)).say('Do ' + id, 1e9, undefined, true)
    for (let i = 0; i < 14; i++) {
      await w.advance(3000 + rnd() * 25_000); const p = w.procs.get(ids[Math.floor(rnd() * 3)]!), x = rnd()
      if (x < 0.3) { if (p.alive) { p.kill(); crashes++ } } else if (x < 0.45) p.failure = { error: 'server_error', times: 1 }
      else if (x < 0.55) p.failure = { error: 'unknown', times: 2 }
    }
    // Looked at after one hour: the record of a finished session with no process left goes after two.
    await w.advance(3_600_000)
    for (const id of ids) { expect([round, id, w.procs.get(id).done, steps(w, id).filter((s: string) => s === 'done').length]).toEqual([round, id, 7, 7]); done[id] = w.procs.get(id).requests }
    await w.advance(3_600_000); for (const id of ids) expect(w.procs.get(id).requests).toBe(done[id]!)
  }
  expect(crashes).toBeGreaterThan(10)
}, 240_000)
