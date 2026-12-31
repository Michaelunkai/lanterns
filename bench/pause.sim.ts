// Several sessions side by side, each its own copy of the mod, over one store, one clock and
// one stand-in app. `requests` counts what reaches the model: a pause must keep it still.
import { expect, test } from 'bun:test'
let n = 0
type Opt = { stubborn?: number; lid?: string }
class World {
  now = Date.parse('2026-12-31T12:00:00Z'); timers: any[] = []; store = new Map<string, { v: any; n: number }>(); procs = new Map<string, any>(); toasts: string[] = []; refuse = false
  async advance(ms: number) {
    const end = this.now + ms
    for (;;) {
      const t = this.timers.filter(x => x.at <= end && !x.dead).sort((a, b) => a.at - b.at)[0]
      if (!t) break
      this.now = Math.max(this.now, t.at)
      if (t.every) t.at += t.every; else t.dead = true
      void t.fn()
      for (let i = 0; i < 3; i++) await new Promise(r => setImmediate(r))
    }
    this.now = end
  }
  after(ms: number, fn: any, every?: number) { const t = { at: this.now + ms, fn, every, dead: false }; this.timers.push(t); return t }
  val(k: string) { return this.store.get(k)?.v }
  async boot(id: string, opt: Opt = {}) {
    const w = this
    const old = w.procs.get(id)
    const p: any = { id, requests: 0, prompts: old?.prompts ?? [], ranCommands: old?.ranCommands ?? [], routes: [], isPressing: false, isOrdered: false, bg: new Map(), agents: new Map(), turn: undefined, alive: true, stubborn: opt.stubborn ?? 0, mine: [], lid: opt.lid ?? 'local_' + id }
    w.procs.set(id, p)
    const hooks: any[] = []
    const el = (type: string) => (q: any) => ({ type, props: q, children: q.children ?? [] })
    const fire = (ev: string, e: any, bottom: any) => {
      const chain = hooks.filter(h => h.ev === ev && Object.entries(h.m ?? {}).every(([k, v]) => e[k] === v))
      const run = (i: number, x: any): any => (i < chain.length ? chain[i].fn($, x, (y: any) => run(i + 1, y)) : bottom(x))
      return run(0, e)
    }
    const copy = (v: any) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))
    const timer = (ms: number, fn: any, every?: number) => { const t = w.after(ms, () => p.alive && fn(), every); p.mine.push(t); return { cancel: () => { t.dead = true } } }
    const $: any = {
      clock: { now: async () => w.now, every: (ms: number, fn: any) => timer(ms, fn, ms), after: (ms: number, fn: any) => timer(ms, fn) },
      store: {
        get: async (k: string, o?: any) => { const c = w.store.get(k); return o?.isVersioned ? { value: copy(c?.v), version: c?.n ?? 0 } : copy(c?.v) },
        set: async (k: string, v: any, o?: any) => { const c = w.store.get(k); if (o?.ifVersion !== undefined && o.ifVersion !== (c?.n ?? 0)) return { isSet: false, version: c?.n ?? 0 }; w.store.set(k, { v: copy(v), n: (c?.n ?? 0) + 1 }); return { isSet: true, version: (c?.n ?? 0) + 1 } },
        delete: async (k: string) => void w.store.delete(k), keys: async () => [...w.store.keys()],
      },
      session: { id: async () => id, cwd: async () => '/x/' + id, info: async () => ({ platform: 'windows', configRoot: '/c', state: { status: p.turn ? 'busy' : 'idle' } }), usage: async () => ({ context: { percent: 10 }, rateLimits: [] }) },
      command: { register: async () => ({}), list: async () => w.commands.map(name => ({ name, description: '', source: 'user' })), run: async ({ command }: any) => { if (!w.commands.includes(command) && !w.files.some(f => f.includes('/' + command + '/'))) throw new Error('unknown'); while (p.turn) await new Promise<void>(r => w.after(200, r)); p.routes.push('plain'); await load(command); void p.say('/' + command, 3, () => effect(command, false)) } }, fs: { exists: async (f: string) => w.files.includes(f) }, env: { get: async () => undefined }, process: { run: async () => ({}) },
      ui: { open: async () => ({ isPlaced: true }), toast: (t: string) => void w.toasts.push(t), log: (t: string) => { if (process.env.LOUD) console.log(id, t) }, invalidate: () => 0, resolve: () => ({ Box: el('Box'), Text: el('Text'), Button: el('Button'), Svg: el('Svg'), Input: el('Input') }) },
      agent: { list: async () => [...p.agents.values()] },
      turn: { abort: async ({ turnId }: any) => { if (p.stubborn-- > 0) throw new Error('not now'); if (p.turn?.id !== turnId) throw new Error('not running'); p.turn.isAborted = true; p.turn.stop?.() } },
      prompt: { submit: async ({ text, consent }: any) => {
        const cmd = /^\/(\S+)\n/.exec(text)?.[1], isYours = consent !== undefined && p.isPressing
        while (cmd && p.turn) await new Promise<void>(r => w.after(200, r))
        if (cmd && w.noConsent) return { drop: 'not here' }
        // Claude reads "/name" and loads it with the Skill tool, unless the skill keeps that to you.
        void (cmd ? p.say(text, 3, async () => { p.routes.push('press'); if (w.isShy) return; await p.tool('Skill', { skill: cmd }); await load(cmd); await effect(cmd, isYours) }) : p.say(text))
        return { text }
      } },
      tool: { call: async (a: any) => {
        if (a.tool === 'TaskStop') { const g = p.agents.get(a.task_id); if (g) { p.agents.delete(a.task_id); g.kill(); return { result: 'ok' } } return p.bg.delete(a.task_id) ? { result: 'ok' } : { isError: true, text: 'No task found with ID' } }
        if (a.tool.endsWith('get_session')) return { result: { text: JSON.stringify({ sessionId: p.lid, title: 'Session ' + id }) } }
        if (a.tool.endsWith('list_sessions')) return { result: { text: JSON.stringify([...w.procs.values()].filter(x => x !== p).map(x => ({ sessionId: x.lid, title: 'Session ' + x.id, isRunning: !!x.turn }))) } }
        if (a.tool.endsWith('send_message')) { if (w.refuse) return { deny: 'not allowed' }; const t = [...w.procs.values()].find(x => x.lid === a.session_id); w.revived.push(t.id); const q = t.alive ? t : await w.boot(t.id); void q.say(a.message); return { result: { text: 'sent' } } }
        return { result: 'ok' }
      } },
    }
    const load = async (cmd: string) => { p.ranCommands.push(cmd); await fire('skill.prompt', { skill: cmd, text: '', frontmatter: {}, source: 'userSettings' }, async (e: any) => ({ text: e.text })) }
    /** The scope the real commands have: alloff reaches every running session, handall starts one per saved handoff. */
    const effect = async (cmd: string, isYours: boolean) => {
      const name = cmd.split(':').pop()
      if (name === 'handall') { if (isYours) w.started += w.saved; else w.refusals++ }
      if (name === 'alloff') for (const q of w.procs.values()) if (q !== p && q.alive && (q.turn || q.bg.size || q.agents.size)) { q.isOrdered = true; if (!q.turn) void q.say('ordered', 3) }
    }
    const mod = await import('../hooks/register.ts?p' + ++n)
    mod.register((ev: string, m: any, f?: any) => void hooks.push({ ev, m: f ? m : undefined, fn: f ?? m }), {})
    const sleep = (ms: number, t: any) => new Promise<void>(r => { const x = w.after(ms, r); t.stop = () => { x.dead = true; r() } })
    /** A loop as the engine runs it: requests and tools until its work is done or it is cut. */
    const loop = async (t: any, agentId?: string, most = 1e9) => {
      for (let i = 0; i < most && !t.isAborted && p.alive; i++) {
        const gen = fire('turn.step', { turnId: t.id, index: i, model: 'claude-opus-5-6', agentId }, async function* () { p.requests++; await sleep(4000, t); yield { kind: 'stop', stopReason: 'tool_use' }; return { toolUses: [1], stopReason: 'tool_use' } })
        let r = await gen.next(); while (!r.done) r = await gen.next()
        if (t.isAborted || !p.alive || !r.value.toolUses.length) break
        if (p.isOrdered && !agentId) { p.isOrdered = false; await p.tool('Read', { file_path: 'C:\\Users\\x\\.claude\\skills\\handoff\\SKILL.md' }); p.bg.clear(); for (const g of p.agents.values()) g.kill(); p.agents.clear(); most = i + 3 }
        await fire('tool.call', { tool: 'Bash', command: 'npm test', tool_use_id: 'u' + Math.random(), agentId }, async (e: any) => fire('tool.run', e, async () => { p.ran = (p.ran ?? 0) + 1; await sleep(5000, t); return { result: 'ok' } }))
      }
    }
    p.say = async (text: string, most = 1e9, first?: () => any) => {
      p.prompts.push(text)
      const t: any = { id: 't' + ++n }
      p.turn = t
      await fire('turn.start', { text, turnId: t.id }, async (e: any) => ({ turnId: e.turnId }))
      await first?.()
      await loop(t, undefined, most)
      if (p.turn === t) p.turn = undefined
      if (p.alive) await fire('turn.complete', { turnId: t.id, answer: '', reason: t.isAborted ? 'aborted' : 'answer', isAborted: !!t.isAborted }, async () => ({}))
    }
    p.typed = async (cmd: string) => { await load(cmd); await p.say('/' + cmd, 3) }
    p.tool = (tool: string, args: any, result: any = 'ok') => fire('tool.call', { tool, tool_use_id: 'x' + ++n, ...args }, async () => ({ result }))
    p.ask = (q: string) => void fire('tool.call', { tool: 'AskUserQuestion', tool_use_id: 'q', questions: [{ question: q }] }, () => new Promise(() => 0))
    p.helper = (hid: string) => { const t: any = { id: 'h' + hid }; const g = { id: hid, description: 'Helper ' + hid, status: 'running', kill: () => { t.isAborted = true; t.stop?.() } }; p.agents.set(hid, g); void loop(t, hid) }
    p.shell = async (sid: string, command: string) => { p.bg.set(sid, command); await p.tool('Bash', { command, run_in_background: true }, { backgroundTaskId: sid }) }
    p.kill = () => { p.alive = false; p.turn?.stop?.(); p.turn = undefined; p.mine.forEach((t: any) => (t.dead = true)); p.agents.clear(); p.bg.clear() }
    p.quit = async () => { await fire('session.end', {}, async () => ({})); p.kill() }
    const draw = () => fire('ui.render', { component: 'Pane', requestId: 'lanterns', surface: 'desktop', props: { bodyColumns: 60, placement: 'dock' } }, async () => 0)
    p.text = async () => { const f = (x: any): string => (typeof x === 'string' ? x : (x.children ?? []).map(f).join('\n')); return f(await draw()) }
    p.press = async (key: string) => { const f = (x: any): any => (x?.props?.key === key ? x : (x?.children ?? []).map(f).find(Boolean)); const b = f(await draw()); if (!b) throw new Error('no button ' + key); p.isPressing = true; const done = b.props.onPress(); if (done?.then) void done.then(() => { p.isPressing = false }); else p.isPressing = false; for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); }
    p.has = async (key: string) => { try { const f = (x: any): any => (x?.props?.key === key ? x : (x?.children ?? []).map(f).find(Boolean)); return !!f(await draw()) } catch { return false } }
    await fire('session.start', { cwd: '/x' }, async (e: any) => e)
    await fire('session.attach', { surface: 'desktop', clientId: 'd' }, async (e: any) => e)
    return p
  }
  revived: string[] = []
  commands = ['handoff', 'handall', 'alloff']; files: string[] = []; noConsent = false; isShy = false; saved = 3; started = 0; refusals = 0
}
const plan = (p: any) => p.tool('TodoWrite', { todos: [{ content: 'Read it', status: 'completed' }, { content: 'Build the scanner', status: 'in_progress' }, { content: 'Test it', status: 'pending' }] })
const busy = async (w: World, id: string, o?: Opt) => { const p = await w.boot(id, o); void p.say('Do ' + id); await w.advance(2000); await plan(p); return p }

test('pause stops a session at once, helpers and background too, and uses nothing until resume', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a')
  a.helper('h1'); await a.shell('b1', 'npm run dev'); await w.advance(20_000)
  expect(a.requests).toBeGreaterThan(3)
  await panel.press('hold-a'); await w.advance(1000)
  const used = a.requests, ran = a.ran
  expect(w.val('s:a').hold.isStopped).toBe(true)
  expect([a.turn, a.agents.size, a.bg.size]).toEqual([undefined, 0, 0])
  await w.advance(3_600_000 * 5)
  expect(a.requests).toBe(used); expect(a.ran).toBe(ran)
  await w.advance(3000); expect(await panel.text()).toContain('Paused')
  await panel.press('hold-a'); await w.advance(6000)
  expect(a.requests).toBeGreaterThan(used)
  const said = a.prompts.at(-1)
  for (const s of ['Carry on exactly where you left off', 'step 2 of 3: Build the scanner', 'npm run dev', 'Helper h1']) expect(said).toContain(s)
  expect(a.prompts.length).toBe(2)
  expect(w.val('s:a').hold).toBeUndefined()
})
test('pause all, resume all, one button by state', async () => {
  const w = new World(); const panel = await w.boot('panel'); const s = [await busy(w, 'a'), await busy(w, 'b'), await busy(w, 'c')]
  await w.advance(4000); expect(await panel.text()).toContain('Pause all 3 sessions')
  await panel.press('all'); await w.advance(4000)
  const used = s.map(p => p.requests)
  expect(await panel.text()).toContain('Resume all 3 sessions')
  await w.advance(3_600_000); expect(s.map(p => p.requests)).toEqual(used)
  await panel.press('all'); await w.advance(9000)
  s.forEach((p, i) => { expect(p.requests).toBeGreaterThan(used[i]!); expect(p.prompts.length).toBe(2) })
  expect(await panel.text()).toContain('Pause all 3 sessions')
})
test('a restart in between: paused stays paused, resume all reopens every one exactly once', async () => {
  const w = new World(); let panel = await w.boot('panel'); const a = await busy(w, 'a'); const b = await busy(w, 'b')
  await w.advance(4000); await panel.press('all'); await w.advance(3000)
  await a.quit(); b.kill(); panel.kill(); await w.advance(3_600_000 * 30)
  panel = await w.boot('panel'); await w.advance(4000)
  expect(await panel.text()).toContain('Resume all 2 sessions')
  await panel.press('all'); await w.advance(12_000)
  expect(w.revived.sort()).toEqual(['a', 'b'])
  for (const id of ['a', 'b']) { const p = w.procs.get(id); expect(p.requests).toBeGreaterThan(0); expect(p.prompts.length).toBe(2); expect(p.prompts[1]).toContain('Claude was closed in between'); expect(w.val('s:' + id).steps.length).toBe(3) }
})
test('cut off by a reboot without a pause: resume brings it back too', async () => {
  const w = new World(); let panel = await w.boot('panel'); const a = await busy(w, 'a'); const b = await busy(w, 'b'); await w.advance(30_000)
  a.kill(); await b.quit(); panel.kill(); await w.advance(600_000)
  panel = await w.boot('panel'); await w.advance(4000)
  await panel.press('all'); await w.advance(9000)
  expect(w.revived.sort()).toEqual(['a', 'b'])
  expect(w.procs.get('a').prompts[1]).toContain('cut off')
})
test('one reopened by hand while paused still uses nothing, and a message waits unread', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(4000)
  await panel.press('hold-a'); await w.advance(2000); a.kill(); await w.advance(100_000)
  const a2 = await w.boot('a'); void a2.say('are you there?'); await w.advance(60_000)
  expect(a2.requests).toBe(0); expect(w.val('s:a').hold.isStopped).toBe(true); expect(w.toasts.join()).toContain('paused')
  await panel.press('hold-a'); await w.advance(6000)
  expect(a2.requests).toBeGreaterThan(0); expect(a2.prompts.at(-1)).toContain('still unanswered')
})
test('a session that ignores the first stop is not called paused until it stops', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a', { stubborn: 3 }); await w.advance(4000)
  const orig = a.turn; await panel.press('hold-a'); await w.advance(500)
  expect(w.val('s:a').hold.isStopped).toBe(false)
  await w.advance(3000); expect(orig.isAborted || a.turn === undefined).toBe(true); expect(w.val('s:a').hold.isStopped).toBe(true)
})
test('one that waits for your answer: the question is asked again', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a')
  a.ask('Which colour?'); await w.advance(500); expect(w.val('s:a').state).toBe('ask')
  await panel.press('hold-a'); await w.advance(1500)
  const used = a.requests; await w.advance(600_000); expect(a.requests).toBe(used)
  await panel.press('hold-a'); await w.advance(3000)
  expect(a.prompts.at(-1)).toContain('Which colour?')
})
test('one with nothing under way resumes without a word', async () => {
  const w = new World(); const a = await w.boot('a'); w.store.set('p:a', { v: { want: 'pause', at: w.now }, n: 1 }); await w.advance(1000)
  expect(w.val('s:a').hold.isStopped).toBe(true)
  w.store.set('p:a', { v: { want: 'run', at: w.now }, n: 2 }); await w.advance(3000)
  expect(a.prompts.length).toBe(0); expect(a.requests).toBe(0); expect(w.val('s:a').hold).toBeUndefined()
})
test('when the app will not reopen a session it stays paused and says so', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(4000); await panel.press('hold-a'); await w.advance(2000); a.kill(); await w.advance(100_000)
  w.refuse = true; await panel.press('hold-a'); await w.advance(4000)
  expect(w.toasts.at(-1)).toContain('could not be opened'); expect(await panel.text()).toContain('Paused')
})
test('pause and resume of the session you are in, and quick presses', async () => {
  const w = new World(); const a = await busy(w, 'a'); await w.advance(4000)
  await a.press('hold-a'); await w.advance(1000); expect(a.turn).toBeUndefined()
  await a.press('hold-a'); await w.advance(1000); expect(a.turn).toBeDefined(); await a.press('hold-a'); await w.advance(1500)
  const used = a.requests; await w.advance(60_000); expect(a.requests).toBe(used)
})
test('a session on the old version gets no pause button', async () => {
  const w = new World(); const panel = await w.boot('panel')
  w.store.set('s:old', { v: { v: 1, id: 'old', title: 'Old', folder: 'x', state: 'work', at: w.now, moved: w.now, startedAt: 0, ms: 0, turn: 0, steps: [], first: 0, helpers: 0 }, n: 1 }); await w.advance(4000)
  expect(await panel.has('hold-old')).toBe(false); expect(await panel.text()).toContain('Restart this session to get Pause')
})

test('reopened under a new id, a session keeps its pause, its steps and its place', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(4000)
  await panel.press('hold-a'); await w.advance(2000); a.kill(); await w.advance(200_000)
  const z = await w.boot('z', { lid: 'local_a' }); await w.advance(3000)
  expect(w.val('s:a')).toBeUndefined(); expect(w.val('s:z').steps.length).toBe(3); expect(w.val('s:z').hold.isStopped).toBe(true)
  await w.advance(3000); await panel.press('hold-z'); await w.advance(3000); expect(z.requests).toBeGreaterThan(0); expect(z.prompts.at(-1)).toContain('Build the scanner')
})

test('handoff ends the reply under way, runs the command once in that session only, and reads as handed off', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); const b = await busy(w, 'b'); await w.advance(6000)
  await panel.press('hand-a'); await w.advance(60_000)
  expect(a.ranCommands).toEqual(['handoff']); expect(b.ranCommands).toEqual([]); expect(b.turn).toBeDefined()
  expect(w.val('s:a').handoff.state).toBe('done'); const t = await panel.text(); expect(t).toContain('Handed off with 2 steps left'); expect(await panel.has('hold-a')).toBe(false)
  const used = a.requests; await w.advance(600_000); expect(a.requests).toBe(used)
})
test('handoff on a paused session runs, then it is paused again', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(6000)
  await panel.press('hold-a'); await w.advance(4000); const used = a.requests
  await panel.press('hand-a'); await w.advance(60_000)
  expect(a.ranCommands).toEqual(['handoff']); expect(a.requests).toBe(used + 3)
  expect(w.val('s:a').hold.isStopped).toBe(true); expect(await panel.text()).toContain('Handed off, still paused')
  void a.say('hello'); await w.advance(30_000); expect(a.requests).toBe(used + 3)
})
test('a session closed by its own handoff is not offered for resume', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(6000)
  await panel.press('hand-a'); await w.advance(4000); a.kill(); await w.advance(200_000); expect(await panel.has('hold-a')).toBe(false); expect(await panel.has('all')).toBe(false)
})
test('handall and alloff take two presses and run once, in the session you clicked in', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(4000)
  for (const cmd of ['handall', 'alloff']) {
    await panel.press('all-' + cmd); await panel.press('all-' + cmd); await w.advance(100); expect(panel.ranCommands).not.toContain(cmd)
    expect(await panel.text()).toContain('Press again: ' + cmd); await w.advance(900); await panel.press('all-' + cmd); await w.advance(60_000)
    expect(panel.ranCommands.filter((x: string) => x === cmd).length).toBe(1)
    await panel.press('all-' + cmd); await w.advance(9000); await panel.press('all-' + cmd); await w.advance(9000); expect(panel.ranCommands.filter((x: string) => x === cmd).length).toBe(1)
  }
  expect(a.ranCommands).toEqual([])
})
test('a command that does not exist is said so, and nothing goes to Claude', async () => {
  const w = new World(); w.commands = []; const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(4000)
  await panel.press('all-alloff'); await w.advance(1000); await panel.press('all-alloff'); expect(await panel.text()).toContain('There is no /alloff command'); expect(panel.requests).toBe(0)
  const n = a.prompts.length; await panel.press('hand-a'); await w.advance(4000); expect(await panel.text()).toContain('There is no /handoff command here'); expect(a.prompts.length).toBe(n); expect(a.turn).toBeDefined()
})
test('it finds a command that a plugin brings under its own name', async () => {
  const w = new World(); w.commands = ['anthropic-skills:handoff']; const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(4000)
  await panel.press('hand-a'); await w.advance(60_000); expect(a.ranCommands).toEqual(['anthropic-skills:handoff'])
})

const twice = async (w: World, p: any, cmd: string) => { await p.press('all-' + cmd); await w.advance(900); await p.press('all-' + cmd) }
test('alloff: one run hands off every running session, this one too, and leaves idle ones alone', async () => {
  const w = new World(); const panel = await busy(w, 'panel'); const a = await busy(w, 'a'); const b = await w.boot('b'); await b.shell('job', 'npm run dev'); const c = await w.boot('c'); await w.advance(6000)
  await twice(w, panel, 'alloff'); await w.advance(90_000)
  expect([panel, a, b, c].map(p => p.ranCommands)).toEqual([['alloff'], [], [], []]); expect(panel.routes).toEqual(['press'])
  for (const id of ['panel', 'a', 'b']) expect(w.val('s:' + id).handoff?.state).toBe('done')
  expect(w.val('s:c').handoff).toBeUndefined(); const t = await panel.text(); expect(t).toContain('Handed off with 2 steps left'); expect(await panel.has('hold-a')).toBe(false)
  const used = [panel, a, b, c].map(p => p.requests); await w.advance(600_000); expect([panel, a, b, c].map(p => p.requests)).toEqual(used)
})
test('handall ends the reply under way and counts as yours, so it may start sessions', async () => {
  const w = new World(); const panel = await busy(w, 'panel'); const a = await busy(w, 'a'); await w.advance(6000)
  await twice(w, panel, 'handall'); await w.advance(60_000)
  expect(panel.ranCommands).toEqual(['handall']); expect(w.started).toBe(3); expect(w.refusals).toBe(0); expect(a.turn).toBeDefined(); expect(a.ranCommands).toEqual([]); expect(w.val('s:panel').handoff).toBeUndefined()
})
test('where the press cannot load it, the command runs the ordinary way, once', async () => {
  for (const set of [(w: World) => { w.noConsent = true }, (w: World) => { w.isShy = true }]) {
    const w = new World(); set(w); const panel = await w.boot('panel'); await twice(w, panel, 'alloff'); await w.advance(120_000)
    expect(panel.ranCommands).toEqual(['alloff']); expect(panel.routes.at(-1)).toBe('plain'); expect(w.val('s:panel').handoff.state).toBe('done')
  }
})
test('a command that is on the disk but not in the list still runs, and your own wins over a plugin copy', async () => {
  const w = new World(); w.commands = ['handoff:handoff']; w.files = ['/c/skills/handoff/SKILL.md', '/c/skills/alloff/SKILL.md', '/c/skills/handall/SKILL.md']
  const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(4000); await panel.press('hand-a'); await w.advance(60_000); expect(a.ranCommands).toEqual(['handoff'])
  for (const cmd of ['alloff', 'handall']) { await twice(w, panel, cmd); expect(await panel.text()).not.toContain('There is no'); await w.advance(60_000); expect(panel.ranCommands).toContain(cmd) }
  const v = new World(); v.commands = ['anthropic-skills:handoff', '/Handoff']; v.files = []; const q = await v.boot('q'); const d = await busy(v, 'd'); await v.advance(4000); v.commands.push('Handoff'); await q.press('hand-d'); await v.advance(60_000); expect(d.ranCommands).toEqual(['Handoff'])
})
test('typed by hand it reads as handed off too, and a wake-up that does nothing leaves it so', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); a.turn.isAborted = true; a.turn.stop?.(); await w.advance(1000)
  void a.typed('handoff'); await w.advance(60_000); expect(w.val('s:a').handoff.state).toBe('done')
  void a.say('a job ended', 0); await w.advance(5000); expect(w.val('s:a').handoff.state).toBe('done'); expect(await panel.text()).toContain('Handed off')
  void a.say('carry on', 2); await w.advance(60_000); expect(w.val('s:a').handoff).toBeUndefined()
})
test('alloff leaves a paused session paused', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(6000); await panel.press('hold-a'); await w.advance(4000); const used = a.requests
  await twice(w, panel, 'alloff'); await w.advance(60_000); expect(a.requests).toBe(used); expect(w.val('s:a').hold.isStopped).toBe(true)
})
