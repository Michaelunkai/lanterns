import { movesNow, newMoves } from '../hooks/moverun'
// Nothing faked, tokens and money, what a session changed, the day's history, and the rules for time.
import { expect, setDefaultTimeout, test } from 'bun:test'
import type { Beat } from '../hooks/beat'
import { dayBox, doneLine, doneOf, logged, logDay, today, type DayLog } from '../hooks/daylog'
import { leftOf, nextList, startReply, type Due } from '../hooks/due'
import { emptyLearned, estimate, estimateTurn, type Step } from '../hooks/estimate'
import { fromAnswer, fromApp } from '../hooks/limits'
import { percentOf } from '../hooks/percent'
import { priced, spend, spentWords, totalWords } from '../hooks/spent'
import { noteTool, short, trackJobs, trailLines, type Trail } from '../hooks/trail'
import { factLine, facts, oldWords, staleFor } from '../hooks/trust'
import { agree, draw } from '../hooks/view'
import { easel } from '../hooks/relay'
import { roster } from '../hooks/roster'
import { clock } from '../hooks/words'
import { withDemands, withJob } from '../hooks/due'
import { World } from './world'
setDefaultTimeout(60_000)

const now = 1_800_000_000_000
const beat = (id: string, over: Partial<Beat> = {}): Beat => ({ v: 1, ver: 3, id, title: id, folder: '', state: 'work', at: now, moved: now, startedAt: now - 60_000, ms: 0, turn: 0, steps: [], first: 0, helpers: 0, ...over })

test('a figure past its refresh is old, a final one never is', () => {
  expect(oldWords(beat('a', { at: now - 20_000 }), now)).toBe('')
  expect(oldWords(beat('a', { at: now - 185_000 }), now)).toBe('3 min old')
  expect(staleFor(beat('a', { at: now - 185_000, state: 'done' }), now)).toBeUndefined()
  // Without the mod, a resting session says nothing by nature.
  expect(staleFor(beat('a', { at: now - 999_000, state: 'rest', ver: undefined }), now)).toBeUndefined()
  expect(staleFor(beat('a', { at: now - 999_000, state: 'work', ver: undefined }), now)).toBeDefined()
})

test('every figure names its source, and a guess says it is one', () => {
  const b = beat('a', { model: 'claude-x', steps: [{ id: 1, text: 'x', status: 'now' }], at: now - 5000, spent: { in: 1, out: 1, cached: 0, n: 1, since: now, at: now - 9000 } })
  const due = startReply(estimateTurn(0, emptyLearned()), 0)
  const all = facts(b, { ...due, isRough: true }, fromApp({ plan: { windows: [{ label: 'Weekly', percentUsed: 26 }] } }, now - 4000)).map(f => factLine(f, now))
  expect(all.map(x => x.split(':')[0])).toEqual(['Time left', 'Percent', 'Model', 'Tokens', 'Weekly limit'])
  expect(all[0]).toContain('first guess')
  expect(all[4]).toBe("Weekly limit: the app's own figure, 4 s ago")
  expect(fromAnswer([{ kind: 'seven_day', percentUsed: 1 }], now)[0]!.src).toBe('answer')
})

test('tokens add up, the cost is the app\'s running total', () => {
  let s = spend(undefined, { input_tokens: 400, output_tokens: 60, cache_read_input_tokens: 9000, cache_creation_input_tokens: 100 }, now)
  s = spend(s, { input_tokens: 600, output_tokens: 40 }, now + 1)
  expect(spend(s, { model: 'x' }, now)).toBe(s)
  expect(spend(undefined, null, now)).toBeUndefined()
  s = priced(priced(s, { usd: 1 }, now), { usd: 1.5 }, now)
  expect(s).toMatchObject({ in: 1100, out: 100, cached: 9000, n: 2, usd: 1.5 })
  expect(spentWords(s)).toBe(`Tokens since ${clock(now)}: 1k in, 100 out, 9k read from cache. Cost of the whole session: about $1.50, as of ${clock(now)}`)
  expect(spentWords(undefined)).toContain('not known')
  const line = totalWords([{ spent: s }, {}], [{ kind: 'seven_day', pct: 26, resets: now + 86_400_000, at: now - 200_000 }], now)
  expect(line).toContain('(1 of 2 sessions)')
  expect(line).toContain('26% of this week used, resets ')
  expect(line).toContain('3 min old')
  expect(totalWords([{}], [], now)).toBe('')
})

test('what a session changed: short lists, no secrets, jobs with their state', () => {
  let t: Trail | undefined
  for (let i = 0; i < 40; i++) t = noteTool(t, 'Edit', { file_path: `C:\\work\\src\\f${i}.ts` }, false, now)
  t = noteTool(t, 'Write', { file_path: '/work/src/f39.ts' }, false, now)
  t = noteTool(t, 'Write', { file_path: '/work/src/bad.ts' }, true, now)
  expect(t!.files.length).toBe(30)
  expect(t!.more).toBe(10)
  expect(t!.files.at(-1)).toBe('src/f39.ts')
  for (let i = 0; i < 14; i++) t = noteTool(t, 'Bash', { command: `echo ${i}` }, i === 13, now)
  expect(t!.cmds.length).toBe(10)
  expect(t!.cmds.at(-1)).toMatchObject({ what: 'echo 13', isBad: true })
  expect(short('API_KEY=abc123 curl -H "Authorization: Bearer xyz.abc" --password hunter2 https://me:pw@host/x')).not.toMatch(/abc123|xyz|hunter2|:pw@/)
  t = trackJobs(t, new Map([['j1', { what: 'npm run dev' }], ['j2', { what: 'sleep 99' }]]), now)
  expect(trackJobs(t, new Map([['j1', { what: 'npm run dev' }], ['j2', { what: 'sleep 99' }]]), now)).toBe(t)
  t = noteTool(t, 'TaskStop', { task_id: 'j2' }, false, now)
  t = trackJobs(t, new Map(), now)
  expect(t!.jobs.map(j => j.state)).toEqual(['ended', 'stopped'])
  const running = trackJobs(undefined, new Map([['j', { what: 'x' }]]), now)
  expect(trailLines(running, false).at(-1)!.text).toBe('Running: x')
  expect(trailLines(running, true).at(-1)!.text).toBe('State not known: x')
})

test('the day: one entry per session, 50 at most, gone the next day', () => {
  let rec: DayLog | undefined
  for (let i = 0; i < 60; i++) rec = logged(rec, doneOf(beat('s' + i, { ms: 90_000, state: 'done' }), now + i, 'finished')!)
  expect(today(rec, now).length).toBe(50)
  expect(logged(rec, doneOf(beat('s59', { ms: 90_000 }), now + 99, 'archived')!)).toBe(rec!)
  expect(today(rec, now + 30 * 3_600_000)).toEqual([])
  // Archiving one that last worked on another day adds nothing to today.
  expect(doneOf(beat('old', { ms: 90_000, moved: now - 30 * 3_600_000 }), now, 'archived')).toBeUndefined()
  const d = doneOf(beat('z', { ms: 720_000, steps: [{ id: 1, text: 'a', status: 'done' }, { id: 2, text: 'b', status: 'todo' }], says: [{ at: now, text: 'All good.\n**Done** here' }], title: 'Fix it' }), now, 'archived')!
  expect(doneLine(d)).toContain('Fix it · worked 12 min · 1 of 2 steps · archived · Done here')
  const k = { T: (t: string) => t, col: (c: any[]) => c, pill: (key: string, label: string) => ({ key, label }), c: { soft: '', faint: '' } }
  expect(dayBox(k, [d], '', () => {})).toEqual([{ key: 'card-day:list', label: 'Finished today: 1' }])
  expect((dayBox(k, [d], 'day:list', () => {}) as any[]).length).toBe(2)
  expect(dayBox(k, [], '', () => {})).toBeUndefined()
})

test('two sessions finish at the same moment: neither is lost', async () => {
  let cell: { v?: unknown; n: number } = { n: 0 }
  const $ = { clock: { now: async () => now, sleep: async () => {} }, ui: { log: () => {} }, store: { get: async () => ({ value: cell.v, version: cell.n }), set: async (_k: string, v: unknown, o: any) => (o.ifVersion !== cell.n ? { isSet: false } : ((cell = { v, n: cell.n + 1 }), { isSet: true })) } }
  await Promise.all(['a', 'b'].map(id => logDay($, [beat(id, { ms: 5000 })], 'finished')))
  expect((cell.v as DayLog).list.map(x => x.id).sort()).toEqual(['a', 'b'])
})

test('in the running mod: tokens, files, commands and the finished list, shown only as history', async () => {
  const w = new World()
  const p = await w.boot('t1')
  void p.say('Do the thing', 3)
  await w.advance(1000)
  await p.tool('Edit', { file_path: '/x/src/a.ts' })
  await p.tool('Bash', { command: 'npm test' })
  await w.advance(30_000)
  const b = w.val('s:t1') as Beat
  expect(b.trail!.files).toEqual(['src/a.ts'])
  expect(b.trail!.cmds.map(c => c.what)).toContain('npm test')
  expect(b.state).toBe('done')
  expect((w.val('day') as DayLog).list.map(x => x.id)).toEqual(['t1'])
  await w.advance(2000)
  await p.press('card-day:list')
  await w.advance(2000)
  expect(await p.text()).toContain('Finished today: 1')
  // Finished and over: it is history, never a card again.
  expect(await p.has('card-t1')).toBe(false)
  void p.say('Do the next thing', 20)
  await w.advance(1000)
  await p.tool('Edit', { file_path: '/x/src/b.ts' })
  await w.advance(2000)
  await p.press('card-t1')
  await w.advance(1000)
  const open = await p.text()
  expect(open).toContain('Files changed: 2')
  expect(open).toContain('src/b.ts')
  expect(open).toContain('Tokens and cost: not known')
  expect(open).toContain('Model:')
})

// ---------- the rules for time ----------

const rand = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647
const list = (n: number): Step[] => Array.from({ length: n }, (_, i) => ({ id: i + 1, text: `Step ${i + 1} build the thing`, status: i ? 'todo' : 'now' }) as Step)

test('the countdown never rises by itself, the total covers its open steps, the percent never falls without new steps', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const r = rand(seed)
    let t = 0, steps = list(2 + Math.floor(r() * 8))
    let due: Due = nextList(undefined, [], steps, estimate(steps, 0, emptyLearned()), 0)
    let lastTotal = Infinity, lastShown = Infinity, lastPct = 0, grew = false
    const id = 'walk' + seed
    for (let i = 0; i < 60; i++) {
      t += Math.floor(r() * 45_000)
      let isAdded = false
      const before = steps
      const roll = r()
      const at = steps.findIndex(s => s.status === 'now')
      if (roll < 0.15 && at >= 0) {
        steps = steps.map((s, k) => (k === at ? { ...s, status: 'done', a: s.a ?? 0, b: t } : k === at + 1 ? { ...s, status: 'now', a: t } : s)) as Step[]
        due = nextList(due, before, steps, estimate(steps, t, emptyLearned()), t)
      } else if (roll < 0.19 && at >= 0) {
        steps = [...steps, { id: 100 + i, text: `More work ${i}`, status: 'todo' }]
        due = nextList(due, before, steps, estimate(steps, t, emptyLearned()), t)
        isAdded = true
      }
      else if (roll < 0.22) {
        const held = due
        due = withDemands(due, [{ id: 'd' + i, sid: id, state: 'waiting', at: now + i, ms: 120_000, text: 'one more' } as any], t)!
        isAdded = due !== held
      } else if (roll < 0.25 && at >= 0) {
        const held = due.end
        due = withJob(due, steps, Math.floor(r() * 400_000), t)
        // A job longer than what was set aside is new work, and says so from half a minute on.
        isAdded = due.end > held + 1
      } else if (roll < 0.27) {
        // Clean finished: ticked steps leave the card by your press, and the count starts anew from one.
        steps = steps.filter(s => s.status !== 'done')
        isAdded = steps.length !== before.length
      }
      const time = leftOf(due, t)
      const open = steps.filter(s => s.status === 'now' || s.status === 'todo')
      const sum = open.reduce((a, s) => a + (time.steps[s.id] ?? 0), 0)
      expect(time.total + 1).toBeGreaterThanOrEqual(sum)
      const shown = agree(time, steps, [])
      expect(shown.total).toBeGreaterThanOrEqual(open.reduce((a, s) => a + (shown.of.get(String(s.id)) ?? 0), 0))
      if (!isAdded) {
        expect(time.total).toBeLessThanOrEqual(lastTotal + 1)
        expect(shown.total).toBeLessThanOrEqual(lastShown)
      }
      // At rest the card has no countdown: the figure must hold.
      const isRest = r() < 0.1
      const pct = percentOf(beat(id, { steps, ms: t, at: now + t, state: isRest ? 'rest' : 'work' }), isRest ? undefined : due, isRest ? undefined : time, now + t)
      // Added work may take the figure back, at once or at the first look with a countdown after it.
      grew ||= isAdded
      if (pct === undefined) expect(isRest && (lastPct === 0 || grew)).toBe(true)
      else if (!grew) expect(pct).toBeGreaterThanOrEqual(lastPct - 1e-9)
      if (!isRest) grew = false
      lastTotal = time.total
      lastShown = shown.total
      lastPct = pct ?? (grew ? 0 : lastPct)
    }
  }
})

test('a card the app keeps at work does not look fresh when its session has stopped writing', () => {
  const b = beat('a', { at: now - 200_000, moved: now - 200_000, lid: 'local_a', state: 'work' })
  const shown = roster({ now, self: 'me', beats: [b], rows: [{ lid: 'local_a', title: 'a', label: 'a', cwd: '', state: 'working', isRunning: true, at: now }], idle: new Map(), busy: new Map(), verdicts: new Map(), orders: new Map(), holds: new Map() }).show[0]!
  expect(oldWords(shown, now)).toBe('3 min old')
})

test('a session that stopped writing: its card says how old it is, closed or open, one or many', () => {
  const texts = (n: any): string => (typeof n === 'string' ? n : (n.c ?? []).map(texts).join('\n'))
  const draws = (beats: Beat[]) => {
    const m: any = { now, beats, orders: new Map(), asks: new Map(), armed: '', learned: emptyLearned(), limits: [], needs: new Map(), sent: new Set(), picks: new Map(), archiving: new Set(), idle: 0, demands: new Map(), unsaved: [], version: '1', newer: '', isUpdating: false, news: '', broken: [], lost: [], choices: () => [], levels: () => [], isFine: false, look: 'dark', open: '', self: '', isDemo: false, canOpen: false, keeping: { isOn: false }, revivals: new Map(), moves: movesNow(newMoves(), beats, now) }
    return texts(draw(easel().ui, m, 60, 'dock', new Proxy({}, { get: () => () => {} }) as any))
  }
  const quiet = beat('a', { at: now - 200_000 })
  expect(draws([quiet])).toContain('3 min old')
  expect(draws([quiet, ...[1, 2, 3, 4, 5].map(i => beat('b' + i))])).toContain('3 min old')
  expect(draws([beat('a')])).not.toContain('min old')
})

test('tokens of the main session and of its helpers are both counted', async () => {
  const w = new World()
  const p = await w.boot('u1')
  const reply = (n: number) => async function* () { return { toolUses: [], answer: '', stopReason: 'end_turn', usage: { model: 'claude-opus-5-6', input_tokens: n, output_tokens: 10, cache_read_input_tokens: 1000, cache_creation_input_tokens: 5 } } }
  for (const [agentId, n] of [[undefined, 100], ['h1', 200]] as const) {
    const run = p.fire('turn.step', { turnId: 't', index: 0, model: 'claude-opus-5-6', effort: 'medium', agentId }, reply(n))
    while (!(await run.next()).done);
  }
  await p.fire('session.end', {}, async () => ({}))
  expect((w.val('s:u1') as Beat).spent).toMatchObject({ in: 310, out: 20, cached: 2000, n: 2 })
})
