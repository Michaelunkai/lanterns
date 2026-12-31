// Several sessions side by side, each its own copy of the mod, over one store, one clock and
// one stand-in app. `requests` counts what reaches the model: a pause must keep it still.
import { expect, test } from 'bun:test'
let n = 0
type Opt = { stubborn?: number; lid?: string; noSelf?: boolean; isDeaf?: boolean }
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
    const p: any = { id, requests: 0, prompts: old?.prompts ?? [], ranCommands: old?.ranCommands ?? [], routes: [], isPressing: false, isOrdered: false, noSelf: opt.noSelf, last: undefined, bg: new Map(), agents: new Map(), turn: undefined, alive: true, stubborn: opt.stubborn ?? 0, mine: [], lid: opt.lid ?? 'local_' + id, set: old?.set ?? { model: 'claude-opus-5-6', effort: 'medium' }, ranOn: [], entered: [], queue: [], notes: [], messages: old?.messages ?? [], origins: [], inForce: 'medium' }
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
        get: async (k: string, o?: any) => { if (opt.isDeaf && k === 'p:' + id) return undefined; const c = w.store.get(k); return o?.isVersioned ? { value: copy(c?.v), version: c?.n ?? 0 } : copy(c?.v) },
        set: async (k: string, v: any, o?: any) => { const c = w.store.get(k); if (o?.ifVersion !== undefined && o.ifVersion !== (c?.n ?? 0)) return { isSet: false, version: c?.n ?? 0 }; w.store.set(k, { v: copy(v), n: (c?.n ?? 0) + 1 }); return { isSet: true, version: (c?.n ?? 0) + 1 } },
        delete: async (k: string) => void w.store.delete(k), keys: async () => [...w.store.keys()],
      },
      session: { messages: async () => p.messages.map((text: string) => ({ role: 'user', text })), id: async () => id, cwd: async () => 'C:\\x\\' + id, info: async () => ({ platform: 'windows', configRoot: '/c', state: { status: p.turn ? 'busy' : 'idle' } }), usage: async () => ({ context: { percent: 10 }, rateLimits: [] }) },
      command: { register: async () => ({}), list: async () => w.commands.map(name => ({ name, description: '', source: 'user' })), run: async ({ command }: any) => { if (!w.commands.includes(command) && !w.files.some(f => f.includes('/' + command + '/'))) throw new Error('unknown'); while (p.turn) await new Promise<void>(r => w.after(200, r)); p.routes.push('plain'); await load(command); void p.say('/' + command, 3, () => effect(command, false)) } }, fs: { exists: async (f: string) => w.files.includes(f) }, env: { get: async () => undefined }, process: { run: async () => ({}) },
      ui: { open: async () => ({ isPlaced: true }), toast: (t: string) => void w.toasts.push(t), log: (t: string) => { if (process.env.LOUD) console.log(id, t) }, invalidate: () => 0, resolve: () => ({ Box: el('Box'), Text: el('Text'), Button: el('Button'), Svg: el('Svg'), Input: el('Input'), Select: el('Select') }), copy: async () => ({ isCopied: true }) },
      config: { list: async () => [] },
      agent: { list: async () => [...p.agents.values()] },
      turn: { abort: async ({ turnId }: any) => { if (p.stubborn-- > 0) throw new Error('not now'); if (p.turn?.id !== turnId) throw new Error('not running'); p.turn.isAborted = true; p.turn.stop?.() } },
      prompt: { submit: async ({ text, consent, wait }: any) => {
        // As documented: it enters the running reply at its next step, or starts one if that has ended. It never stops anything.
        if (wait === false && p.turn) { if (w.dropNext > 0) { w.dropNext--; return { drop: 'not now' } } return new Promise(r => p.queue.push({ text, done: () => { p.messages.push(text); p.entered.push(text); r({ text }) } })) }
        const cmd = /^\/(\S+)\n/.exec(text)?.[1], isYours = consent !== undefined && p.isPressing
        while (cmd && p.turn) await new Promise<void>(r => w.after(200, r))
        if (cmd && w.noConsent) return { drop: 'not here' }
        // Claude reads "/name" and loads it with the Skill tool, unless the skill keeps that to you.
        void (cmd ? p.say(text, 3, async () => { p.routes.push('press'); if (w.isShy) return; await p.tool('Skill', { skill: cmd }); await load(cmd); await effect(cmd, isYours) }) : p.say(text))
        return { text }
      } },
      tool: { call: async (a: any) => {
        if (a.tool === 'TaskStop') { const g = p.agents.get(a.task_id); if (g) { p.agents.delete(a.task_id); g.kill(); return { result: 'ok' } } return p.bg.delete(a.task_id) ? { result: 'ok' } : { isError: true, text: 'No task found with ID' } }
        // As the real app answers: only open sessions, never the one that asks, and words instead of an empty list.
        const say = (text: string, isError = false) => ({ result: [{ type: 'text', text }], ...(isError ? { isError: true, text } : {}) })
        const row = (x: any) => ({ sessionId: x.lid, title: x.title ?? 'Session ' + x.id, label: `"Session ${x.id}"`, cwd: 'C:\\x\\' + x.id, isArchived: !!x.isArchived, isRunning: !!x.turn, state: x.turn ? 'working' : x.isAsking ? 'needs_input' : 'idle', live: x.alive, ...(x.set ?? {}), lastActivityAt: new Date(x.last ?? w.now).toISOString(), link: '' })
        if (w.isMute && a.tool.includes('ccd_session_mgmt')) return { deny: 'the app is busy' }
        if (a.tool.endsWith('get_session')) { if (a.session_id === 'self') return p.noSelf ? say('nothing yet', true) : say(JSON.stringify(row(p))); const x = [...w.procs.values()].find(x => x.lid === a.session_id && !x.isDeleted); return x ? say(JSON.stringify(row(x))) : say('Session not found: ' + a.session_id, true) }
        if (a.tool.endsWith('stop_session')) { const x = [...w.procs.values()].find(x => x.lid === a.session_id); if (w.refuse) return { deny: 'not allowed' }; if (!x?.turn) return say('Session is not running', true); w.stops.push(x.id); x.turn.isAborted = true; x.turn.stop?.(); return say('Stopped') }
        const set = /set_session_(model|effort)$/.exec(a.tool)?.[1]
        if (set) { const x = a.session_id === 'self' ? p : [...w.procs.values()].find(x => x.lid === a.session_id); const v = a[set]; if (w.noSet) return { deny: 'the app has no such tool' }; if (v === undefined) return say(`"${set}" is required`, true); if (set === 'model' && !w.models.includes(v)) return say('Model not available: ' + v, true); w.sets.push([x.id, set, v, a.session_id]); x.set = { ...x.set, [set]: v }; return say('ok') }
        if (a.tool.endsWith('list_sessions')) {
          const all = [...w.procs.values(), ...w.oldOnes].filter(x => x !== p && !x.isDeleted && (a.include_archived || !x.isArchived)).sort((x, y) => (y.last ?? w.now) - (x.last ?? w.now)).slice(0, a.limit ?? 20)
          return say(all.length ? JSON.stringify(all.map(row), null, 2) : 'No other sessions found.')
        }
        if (a.tool.endsWith('send_message')) { if (w.refuse) return { deny: 'not allowed' }; const t = [...w.procs.values()].find(x => x.lid === a.session_id); w.revived.push(t.id); const q = t.alive ? t : await w.boot(t.id); q.heard = a.message; void q.say(a.message); return { result: { text: 'sent' } } }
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
        const fresh = i === 0 || (!agentId && p.queue.length > 0)
        if (!agentId) for (const q of p.queue.splice(0)) q.done()
        const gen = fire('turn.step', { turnId: t.id, index: i, ...p.set, agentId }, async function* (x: any) { p.requests++; if (!agentId) { if (w.broken.includes(x.model)) throw new Error('no such model'); if (fresh || !/-5-[56]/.test(x.model)) p.inForce = x.effort; p.ranOn.push({ model: x.model, effort: p.inForce }) } await sleep(4000, t); yield { kind: 'stop', stopReason: 'tool_use' }; return { toolUses: [1], stopReason: 'tool_use', usage: { model: x.model } } })
        let r = await gen.next(); while (!r.done) r = await gen.next()
        if (t.isAborted || !p.alive || !r.value.toolUses.length) break
        if (p.isOrdered && !agentId) { p.isOrdered = false; await p.tool('Read', { file_path: 'C:\\Users\\x\\.claude\\skills\\handoff\\SKILL.md' }); for (const k of [...p.bg.keys()]) { p.bg.delete(k); await p.tool('TaskStop', { task_id: k }) } for (const g of p.agents.values()) g.kill(); p.agents.clear(); most = i + 3 }
        await fire('tool.call', { tool: 'Bash', command: 'npm test', tool_use_id: 'u' + Math.random(), agentId }, async (e: any) => fire('tool.run', e, async () => { p.ran = (p.ran ?? 0) + 1; await sleep(5000, t); return { result: 'ok' } })).then((r: any) => { if (r?.context) p.notes.push(...r.context) })
      }
    }
    p.say = async (text: string, most = 1e9, first?: () => any, isTyped = false) => {
      if (isTyped) await fire('prompt.submit', { text, wait: false, origin: { kind: 'composer' } }, async (e: any) => { p.notes.push(...(e.context ?? [])); return { text: e.text } })
      p.prompts.push(text); p.messages.push(text)
      const t: any = { id: 't' + ++n }
      p.turn = t
      await fire('turn.start', { text, turnId: t.id }, async (e: any) => ({ turnId: e.turnId }))
      await first?.()
      await loop(t, undefined, most)
      if (p.turn === t) p.turn = undefined
      const late = p.queue.splice(0)
      if (p.alive) await fire('turn.complete', { turnId: t.id, answer: p.lastWords ?? '', reason: t.isAborted ? 'aborted' : 'answer', isAborted: !!t.isAborted }, async () => ({}))
      for (const q of p.alive ? late : []) { q.done(); void p.say(q.text, most) }
    }
    p.typed = async (cmd: string) => { await load(cmd); await p.say('/' + cmd, 3) }
    p.tool = (tool: string, args: any, result: any = 'ok') => fire('tool.call', { tool, tool_use_id: 'x' + ++n, ...args }, async () => ({ result })).then((r: any) => { p.notes.push(...(r?.context ?? [])); return r })
    p.ask = (q: string) => void fire('tool.call', { tool: 'AskUserQuestion', tool_use_id: 'q', questions: [{ question: q }] }, () => new Promise(() => 0))
    p.helper = (hid: string) => { const t: any = { id: 'h' + hid }; const g = { id: hid, description: 'Helper ' + hid, status: 'running', kill: () => { t.isAborted = true; t.stop?.() } }; p.agents.set(hid, g); void loop(t, hid) }
    p.shell = async (sid: string, command: string) => { p.bg.set(sid, command); await p.tool('Bash', { command, run_in_background: true }, { backgroundTaskId: sid }) }
    p.kill = () => { p.alive = false; p.turn?.stop?.(); p.turn = undefined; p.mine.forEach((t: any) => (t.dead = true)); p.agents.clear(); p.bg.clear() }
    p.quit = async () => { await fire('session.end', {}, async () => ({})); p.kill() }
    const draw = () => fire('ui.render', { component: 'Pane', requestId: 'lanterns', surface: 'desktop', props: { bodyColumns: 60, placement: 'dock' } }, async () => 0)
    p.tree = async (cols = 60) => fire('ui.render', { component: 'Pane', requestId: 'lanterns', surface: 'desktop', props: { bodyColumns: cols, placement: 'dock' } }, async () => 0)
    p.text = async () => { const f = (x: any): string => (typeof x === 'string' ? x : (x.children ?? []).map(f).join('\n')); return f(await draw()) }
    p.press = async (key: string) => { const f = (x: any): any => (x?.props?.key === key ? x : (x?.children ?? []).map(f).find(Boolean)); const b = f(await draw()); if (!b) throw new Error('no button ' + key); p.isPressing = true; const done = b.props.onPress(); if (done?.then) void done.then(() => { p.isPressing = false }); else p.isPressing = false; for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); }
    const find = (f: (k: string, x: any) => boolean) => async (cols = 60) => { const g = (x: any): any => (x?.props?.key !== undefined && f(String(x.props.key), x) ? x : (x?.children ?? []).map?.(g).find(Boolean)); return g(await p.tree(cols)) }
    p.pick = async (key: string, value: string) => { const s = await find(k => k === key)(); if (!s) throw new Error('no list ' + key); if (!s.props.options.some((o: any) => o.value === value)) throw new Error(`${key} does not offer ${value}: ${s.props.options.map((o: any) => o.value)}`); s.props.onSelect(value); for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)) }
    p.offers = async (key: string) => { const s = await find(k => k === key)(); return { value: s.props.options.find((o: any) => o.value === s.props.value)?.label, all: s.props.options.map((o: any) => o.value).filter(Boolean) } }
    p.type = async (id: string, text: string) => { const s = await find(k => k.startsWith('add-' + id + '-'))(); if (!s) throw new Error('no field for ' + id); s.props.onSubmit(text); for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)) }
    p.has = async (key: string) => { try { const f = (x: any): any => (x?.props?.key === key ? x : (x?.children ?? []).map(f).find(Boolean)); return !!f(await draw()) } catch { return false } }
    await fire('session.start', { cwd: '/x' }, async (e: any) => e)
    await fire('session.attach', { surface: 'desktop', clientId: 'd' }, async (e: any) => e)
    return p
  }
  revived: string[] = []; stops: string[] = []; oldOnes: any[] = []; isMute = false
  /** A session the app runs in which this mod is not loaded. */
  plain(id: string) {
    const w = this
    const p: any = { id, lid: 'local_' + id, alive: true, requests: 0, prompts: [], turn: undefined, last: w.now, set: { model: 'claude-sonnet-5-6', effort: 'high' } }
    p.say = async (text: string) => { p.prompts.push(text); if (p.turn) return; const t: any = {}; p.turn = t; while (!t.isAborted && p.alive) { p.requests++; await new Promise<void>(r => { const x = w.after(4000, r); t.stop = () => { x.dead = true; r() } }) } if (p.turn === t) p.turn = undefined }
    p.kill = () => { p.alive = false; p.turn = undefined }
    w.procs.set(id, p)
    return p
  }
  /** What archiving does in the app: the process ends and the session leaves the open list. */
  async archive(id: string, isHard = false) { const p = this.procs.get(id); if (!isHard && p.quit) await p.quit(); else p.kill(); p.isArchived = true; p.last = this.now }
  sets: any[] = []; models = ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5', 'claude-fable-5-2', 'haiku']; noSet = false; broken: string[] = []; dropNext = 0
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
test('a session on the old version has both buttons, and a press says what is needed', async () => {
  const w = new World(); const panel = await w.boot('panel')
  w.store.set('s:old', { v: { v: 1, id: 'old', title: 'Old', folder: 'x', state: 'work', at: w.now, moved: w.now, startedAt: 0, ms: 0, turn: 0, steps: [], first: 0, helpers: 0 }, n: 1 }); await w.advance(4000)
  expect(await panel.has('hand-old')).toBe(true); await panel.press('hold-old'); await w.advance(1000); const t = await panel.text(); expect(t).toContain('was not paused'); expect(t).not.toContain('Paused')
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
  expect(w.val('s:a').handoff.state).toBe('done'); expect(await panel.has('hold-a')).toBe(false); expect(await panel.has('hand-a')).toBe(false)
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
  expect(w.val('s:c').handoff).toBeUndefined(); expect(await panel.has('hold-a')).toBe(false); expect(await panel.has('hand-a')).toBe(false)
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
  void a.say('a job ended', 0); await w.advance(5000); expect(w.val('s:a').handoff.state).toBe('done'); expect(await panel.has('hand-a')).toBe(false)
  void a.say('carry on', 2); await w.advance(60_000); expect(w.val('s:a').handoff).toBeUndefined()
})
test('alloff leaves a paused session paused', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(6000); await panel.press('hold-a'); await w.advance(4000); const used = a.requests
  await twice(w, panel, 'alloff'); await w.advance(60_000); expect(a.requests).toBe(used); expect(w.val('s:a').hold.isStopped).toBe(true)
})

// ---- only what runs is shown ----
const cards = async (p: any) => { const out: string[] = []; const f = (x: any): void => { const k = String(x?.props?.key ?? ''); if (k.startsWith('box-')) out.push(k.slice(4).replace(/^app:local_/, '')); (x?.children ?? []).forEach?.(f) }; f(await p.tree()); return out.sort() }
/** Both buttons, on each card. */
const bare = async (p: any, cols = 60) => { const bad: string[] = []; const f = (x: any): void => { const k = String(x?.props?.key ?? ''); if (k.startsWith('box-')) { const s = JSON.stringify(x, (q, v) => (q === 'source' ? undefined : v)); for (const b of ['hold-', 'hand-']) if (!s.includes(`"key":"${b}${k.slice(4)}"`)) bad.push(b + k.slice(4)) } (x?.children ?? []).forEach?.(f) }; f(await p.tree(cols)); return bad }
test('an archived session goes within seconds, and does not come back when the app has 2000 others in its archive', async () => {
  const w = new World(); const panel = await busy(w, 'panel'); await busy(w, 'a'); await busy(w, 'b'); await busy(w, 'c'); await busy(w, 'd'); await w.advance(6000)
  expect(await cards(panel)).toEqual(['a', 'b', 'c', 'd', 'panel'])
  await panel.press('hold-c'); await panel.press('hold-d'); await w.advance(4000)
  for (const [id, isHard] of [['a', false], ['b', true], ['c', true]] as const) await w.archive(id, isHard)
  await w.procs.get('d').quit(); w.procs.get('d').isDeleted = true
  await w.advance(6000); expect(await cards(panel)).toEqual(['panel'])
  w.oldOnes = Array.from({ length: 2000 }, (_, i) => ({ id: 'z' + i, lid: 'local_z' + i, isArchived: true, last: w.now + i }))
  await w.advance(120_000); expect(await cards(panel)).toEqual(['panel'])
  w.isMute = true; await w.advance(200_000); expect(await cards(panel)).toEqual(['panel'])
  const later = await w.boot('later'); await w.advance(6000); expect(await cards(later)).toEqual(['panel'])
})
test('the last other session, archived: the app then answers in words, and its card still goes', async () => {
  const w = new World(); const panel = await w.boot('panel'); await busy(w, 'a'); await w.advance(6000); expect(await cards(panel)).toEqual(['a'])
  await w.archive('a', true); await w.advance(6000); expect(await cards(panel)).toEqual([]); expect(await panel.text()).toContain('Nothing is running')
})
test('finished, resting and closed sessions are not shown', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('go', 2); await w.advance(1000)
  await a.tool('TodoWrite', { todos: [{ content: 'One', status: 'in_progress' }] }); await a.tool('TodoWrite', { todos: [{ content: 'One', status: 'completed' }] }); await w.advance(3000); expect(await cards(panel)).toEqual(['a'])
  await w.advance(30_000); expect(await cards(panel)).toEqual([])
  const b = await busy(w, 'b'); b.turn.isAborted = true; b.turn.stop?.(); await w.boot('c'); await w.advance(9000); expect(await cards(panel)).toEqual([])
  const d = await busy(w, 'd'); await w.advance(6000); expect(await cards(panel)).toEqual(['d']); void d.quit(); d.isArchived = true; await w.advance(6000); expect(await cards(panel)).toEqual([])
})
test('a session that waits for you stays, and so does one with work in the background', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); a.ask('Which one?'); const b = await w.boot('b'); await b.shell('s1', 'npm run dev'); await w.advance(9000)
  expect(await cards(panel)).toEqual(['a', 'b']); expect(await panel.text()).toContain('In the background: npm run dev'); expect(await bare(panel)).toEqual([])
})
test('while the app gives no list: running and paused ones stay, one it had archived does not return', async () => {
  const w = new World(); const panel = await w.boot('panel'); await busy(w, 'a'); await busy(w, 'b'); await busy(w, 'x'); await w.advance(6000); await panel.press('hold-b'); await w.advance(4000)
  await w.archive('x', true); await w.advance(6000); w.isMute = true; await w.advance(150_000); expect(await cards(panel)).toEqual(['a', 'b'])
  w.isMute = false; await w.advance(6000); expect(await cards(panel)).toEqual(['a', 'b'])
})
test('a session that never learned its id in the app has one card, and it goes with it', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await w.boot('a', { noSelf: true } as any); void a.say('Do a'); await w.advance(9000); expect(await cards(panel)).toEqual(['a'])
  await w.archive('a', true); await w.advance(90_000); expect(await cards(panel)).toEqual([])
})
// ---- both buttons, on every card ----
test('every card carries both buttons, in every state and width', async () => {
  const w = new World(); const panel = await busy(w, 'panel'); const a = await busy(w, 'a'); await busy(w, 'b'); await busy(w, 'c'); const d = await busy(w, 'd'); d.ask('Which?'); await busy(w, 'e', { stubborn: 99 }); const p = w.plain('p'); void p.say('x'); await busy(w, 'cut')
  await w.advance(9000); await panel.press('hold-b'); await panel.press('hold-e'); await panel.press('hand-c'); w.procs.get('cut').kill()
  for (let i = 0; i < 40; i++) { await w.advance(700); for (const cols of [30, 38, 62, 110]) expect(await bare(panel, cols)).toEqual([]) }
  await w.advance(100_000); expect(await bare(panel)).toEqual([]); expect(await cards(panel)).toContain('cut'); void a
})
test('a session without this mod: Pause really stops it, Resume sets it going, handoff reaches it', async () => {
  const w = new World(); const panel = await w.boot('panel'); const p = w.plain('p'); void p.say('x'); await w.advance(9000); expect(await cards(panel)).toEqual(['p'])
  await panel.press('hold-app:local_p'); await w.advance(1000); expect(p.turn).toBeUndefined(); expect(await panel.text()).toContain('Paused')
  const used = p.requests; await w.advance(300_000); expect(p.requests).toBe(used); expect(await cards(panel)).toEqual(['p'])
  await panel.press('hold-app:local_p'); await w.advance(3000); expect(p.turn).toBeDefined(); expect(p.prompts.at(-1)).toContain('Carry on exactly where you left off'); expect(await panel.text()).not.toContain('Paused')
  await panel.press('hand-app:local_p'); await w.advance(3000); expect(p.prompts.at(-1)).toContain('/handoff'); expect(w.stops).toEqual(['p', 'p'])
  w.refuse = true; await w.advance(9000); await panel.press('hold-app:local_p'); await w.advance(1000); const t = await panel.text(); expect(t).toContain('was not paused: not allowed'); expect(t).not.toContain('Paused'); expect(p.turn).toBeDefined()
})
test('paused through the app, it stays paused when it opens again with this mod in it', async () => {
  const w = new World(); const panel = await w.boot('panel'); const p = w.plain('p'); void p.say('x'); await w.advance(9000); await panel.press('hold-app:local_p'); await w.advance(2000); p.kill()
  const q = await w.boot('p'); await w.advance(6000); void q.say('hello'); await w.advance(20_000); expect(q.requests).toBe(0); expect(await cards(panel)).toEqual(['p']); expect(await panel.text()).toContain('Paused')
  await panel.press('hold-p'); await w.advance(9000); expect(q.requests).toBeGreaterThan(0)
})
test('one that ignores Pause is stopped by the app, and only then called paused', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a', { isDeaf: true } as any); await w.advance(6000); await panel.press('hold-a'); await w.advance(3000); expect(await panel.text()).not.toContain('Paused'); expect(a.turn).toBeDefined()
  await w.advance(16_000); expect(w.stops).toEqual(['a']); expect(a.turn).toBeUndefined(); expect(await panel.text()).toContain('Paused')
})
// ---- a number for everything ----
const numbers = async (p: any) => { const bad: string[] = []; const f = (x: any): void => { const k = String(x?.props?.key ?? ''); if (k.startsWith('box-')) { const s = JSON.stringify(x, (q, v) => (q === 'source' ? undefined : v)); if (!/\b\d+ (min|h)\b|under 1 min/.test(s)) bad.push(k) } (x?.children ?? []).forEach?.(f) }; f(await p.tree()); return bad }
test('every running session has minutes from its first second to its last, with or without steps or this mod', async () => {
  const waits: number[] = []
  for (let k = 0; k < 10; k++) for (const kind of ['a', 'p']) {
    const w = new World(); const panel = await w.boot('panel'); const x = kind === 'a' ? await w.boot('a') : w.plain('p'); await w.advance(10_000 + k * 430); void x.say('Fix the login'); let t = 0
    const id = kind === 'a' ? 'box-a' : 'box-app:local_p'
    while (t < 9000 && !((await cards(panel)).includes(kind) && !(await numbers(panel)).includes(id))) { await w.advance(100); t += 100 }
    waits.push(t); expect(t).toBeLessThanOrEqual(kind === 'a' ? 2000 : 6000); if (k === 9) console.log(kind === 'a' ? 'with the mod' : 'app only', 'first number after', Math.min(...waits.filter((_, i) => i % 2 === (kind === 'a' ? 0 : 1))), 'to', Math.max(...waits.filter((_, i) => i % 2 === (kind === 'a' ? 0 : 1))), 'ms')
  }
  const w = new World(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Fix the login'); const p = w.plain('p'); void p.say('x'); await w.advance(6000)
  for (let i = 0; i < 60; i++) { await w.advance(20_000); expect(await numbers(panel)).toEqual([]) }
  await plan(a); await w.advance(3000); expect(await numbers(panel)).toEqual([]); expect(await panel.text()).toContain('Test it')
  await a.tool('TodoWrite', { todos: [{ content: 'Read it', status: 'completed' }, { content: 'Build the new scanner', status: 'in_progress' }, { content: 'Test it', status: 'pending' }, { content: 'Ship it', status: 'pending' }] })
  for (let i = 0; i < 200; i++) { await w.advance(60_000); if (i % 20 === 0) expect(await numbers(panel)).toEqual([]) }
  await a.tool('TodoWrite', { todos: ['Read it', 'Build the new scanner', 'Test it', 'Ship it'].map(content => ({ content, status: 'completed' })) }); await w.advance(9000); expect(await numbers(panel)).toEqual([])
  a.ask('Which?'); await w.advance(9000); expect(await numbers(panel)).toEqual([])
})

// ---- the countdown, as drawn ----
const card = async (p: any, id: string, cols = 60) => { let out: any; const f = (x: any): void => { if (x?.props?.key === 'box-' + id) out = x; (x?.children ?? []).forEach?.(f) }; f(await p.tree(cols)); return out }
const words = (x: any): string => (typeof x === 'string' ? x : (x?.children ?? []).map(words).join('\n'))
const mins = (t: string) => (/under 1 min/.test(t) ? 1 : /(\d+) h(?: (\d+) min)?/.test(t) ? Number(RegExp.$1) * 60 + Number(RegExp.$2 || 0) : Number(/(\d+) min/.exec(t)?.[1] ?? NaN))
/** The big number of a card, its steps' numbers, and whether it says that work was added or runs over. */
const shown = async (p: any, id: string) => {
  const c = await card(p, id); if (!c) return undefined
  const t = words(c); const head = words(c.children[0]).split('\n')
  const steps: Record<string, number> = {}
  const f = (x: any): void => { if (String(x?.props?.key ?? '').startsWith('s-')) { const w = words(x).split('\n'); if (/min|h/.test(w.at(-1)!)) steps[w[1]!] = mins(w.at(-1)!) } (x?.children ?? []).forEach?.(f) }; f(c)
  return { total: mins(head.find(l => /^(~?\d+ (min|h)|under 1 min)/.test(l)) ?? ''), steps, plus: /\+\d+ min, .*/.exec(t)?.[0], isOver: /running over/.test(t), t }
}
test('ten reads nine a minute later, on every panel, with no event from the session; it stands still while it waits or is paused', async () => {
  const w = new World(); const panel = await w.boot('panel'); const other = await w.boot('other'); const a = await busy(w, 'a'); await w.advance(3000)
  let last = (await shown(panel, 'a'))!; const t0 = w.now
  expect(last.total).toBeGreaterThan(4)
  for (let i = 1; i <= 3; i++) {
    await w.advance(60_000); const now = (await shown(panel, 'a'))!
    expect(now.total).toBe(last.total - 1); expect((await shown(other, 'a'))!.total).toBe(now.total)
    expect(await panel.text()).toMatch(new RegExp(`in ${now.total} min`)); last = now
  }
  a.ask('Which?'); await w.advance(2000); const still = (await shown(panel, 'a'))!.total; await w.advance(600_000); expect((await shown(panel, 'a'))!.total).toBe(still); expect((await shown(panel, 'a'))!.t).toContain('once you answer')
  await panel.press('hold-a'); await w.advance(3000); await w.advance(3_600_000); expect(mins(/(.*) left/.exec((await shown(panel, 'a'))!.t)![1]!)).toBe(still)
  a.kill(); await w.advance(200_000); await w.boot('a'); await w.advance(3000); expect(mins(/(.*) left/.exec((await shown(panel, 'a'))!.t)![1]!)).toBe(still); void t0
})
test('over many sessions no drawn number ever rises without added work, and none stands still for more than a minute', async () => {
  let rises = 0, stuck = 0, looks = 0, plusses = 0
  for (let k = 0; k < 14; k++) {
    let seed = k * 77 + 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    const w = new World(); const panel = await w.boot('panel'); const isPlain = k % 7 === 6; const x = isPlain ? w.plain('a') : await w.boot('a'); void x.say('Fix the thing')
    const id = isPlain ? 'app:local_a' : 'a'
    let names = Array.from({ length: 3 + Math.floor(rnd() * 8) }, (_, i) => `${['Read', 'Fix', 'Test', 'Build'][i % 4]} part ${i} of ${k}`); let at = 0; let next = w.now + 8000; let grow = rnd() < 0.5 ? 2 : -1
    const put = () => !isPlain && k % 7 !== 5 && x.tool('TodoWrite', { todos: names.map((content, i) => ({ content, status: i < at ? 'completed' : i === at ? 'in_progress' : 'pending' })) })
    let seen: any; let since = w.now
    for (let i = 0; i < 420 && at <= names.length; i++) {
      if (w.now >= next) { await put(); next = w.now + Math.exp(Math.log(90_000) + 1.1 * (rnd() * 4 - 2)) ; at++; if (at === grow) { names = [...names, 'Ship ' + k, 'Tell them ' + k]; grow = -1 } }
      await w.advance(4000); const now = await shown(panel, id); if (!now || !Number.isFinite(now.total)) continue
      looks++
      const isMore = now.plus !== undefined && now.plus !== seen?.plus
      if (isMore) plusses++
      if (seen && !isMore) { if (now.total > seen.total) { rises++; console.log('rise', k, seen.total, now.total, now.plus) } for (const [n, m] of Object.entries(now.steps)) if (seen.steps[n] !== undefined && m > seen.steps[n]) { rises++; console.log('step rise', k, n, seen.steps[n], m) } }
      if (!seen || now.total !== seen.total || isMore) since = w.now
      else if (!now.isOver && now.total > 1 && w.now - since > 66_000) { stuck++; console.log('stuck', k, now.total, now.t) }
      seen = now
    }
  }
  console.log(`drawn numbers looked at ${looks} times: ${rises} rises without added work, ${stuck} minutes without a drop, ${plusses} raises with their reason shown`)
  expect([rises, stuck]).toEqual([0, 0]); expect(plusses).toBeGreaterThan(0)
}, 240_000)
test('work past its time holds under a minute and says so; splitting steps adds nothing, a demand does', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(3000); const before = (await shown(panel, 'a'))!.total
  a.notes.length = 0
  await a.tool('TodoWrite', { todos: ['Read it', 'Build the scanner core', 'Build the scanner menu', 'Test it on one page', 'Test it on ten pages'].map((content, i) => ({ content, status: i === 0 ? 'completed' : i === 1 ? 'in_progress' : 'pending' })) }); await w.advance(1000)
  const cut = (await shown(panel, 'a'))!; expect(cut.total).toBeLessThanOrEqual(before); expect(cut.t).toContain('Test it on one page')
  await panel.type('a', 'Also add a dark theme'); await w.advance(20_000)
  await a.tool('TodoWrite', { todos: ['Read it', 'Build the scanner core', 'Build the scanner menu', 'Test it on one page', 'Test it on ten pages', 'Add a dark theme', 'Check the dark theme'].map((content, i) => ({ content, status: i === 0 ? 'completed' : i === 1 ? 'in_progress' : 'pending' })) }); await w.advance(1000)
  const more = (await shown(panel, 'a'))!; expect(more.total).toBeGreaterThan(cut.total); expect(more.plus).toMatch(/\+\d+ min, 2 steps added/)
  await w.advance(6 * 3_600_000); const over = (await shown(panel, 'a'))!; expect(over.total).toBe(1); expect(over.isOver).toBe(true); expect(await panel.text()).toContain('Finishing, running over')
})
// ---- extra demands ----
const asked = (a: any, text: string) => [...a.entered, ...a.prompts].filter((x: string) => x.startsWith(text))
test('a demand goes into the running reply at its next step, unchanged, once, and nothing is stopped', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(5000); const turn = a.turn
  await panel.type('a', 'Add a  CSV export,\nwith “quotes” & all'); expect((await shown(panel, 'a'))!.t).toContain('goes in after the present action')
  await w.advance(15_000); expect(asked(a, 'Add a  CSV export,\nwith “quotes” & all').length).toBe(1); expect(a.entered[0]).toContain('on top of your present work'); expect(a.turn).toBe(turn); expect(a.turn.isAborted).toBeUndefined(); expect(a.prompts.length).toBe(1)
  expect((await shown(panel, 'a'))!.t).toContain('picked up')
  await panel.type('a', 'One'); await panel.type('a', 'Two'); await w.advance(15_000); expect(a.entered.filter((x: string) => x.includes('One')).length).toBe(1); expect(a.entered.filter((x: string) => x.includes('Two')).length).toBe(1)
})
test('a demand waits through a question, a pause and a handoff, and is never the answer', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(5000); a.ask('Which?'); await w.advance(1000)
  await panel.type('a', 'Add a map'); await w.advance(60_000); expect(asked(a, 'Add a map').length).toBe(0); expect((await shown(panel, 'a'))!.t).toContain('waits for your answer')
  await panel.press('hold-a'); await w.advance(3000); const used = a.requests; expect((await shown(panel, 'a'))!.t).toContain('waits for Resume'); await w.advance(600_000); expect(a.requests).toBe(used)
  await panel.press('hold-a'); await w.advance(20_000); expect(asked(a, 'Add a map').length).toBe(1)
})
test('a reply that ended on a question keeps the demand until you have answered', async () => {
  const w = new World(); const panel = await w.boot('panel'); const b = await w.boot('b'); b.lastWords = 'Which one do you want?'; void b.say('Go', 1); await w.advance(20_000); expect(w.val('s:b').state).toBe('ask')
  await panel.type('b', 'Add sound'); await w.advance(30_000); expect(asked(b, 'Add sound').length).toBe(0); b.lastWords = ''; void b.say('The red one'); await w.advance(12_000); expect(asked(b, 'Add sound').length).toBe(1); expect(b.prompts.at(-1)).toBe('The red one')
})
test('over a restart no demand is lost or sent twice', async () => {
  for (const cutAt of [0, 300, 700, 2000, 5000, 12_000]) {
    const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(5000); await panel.type('a', 'Add a search box'); await w.advance(cutAt); a.kill(); await w.advance(120_000)
    const b = await w.boot('a'); await w.advance(3000); if (await panel.has('hold-a')) await panel.press('hold-a'); await w.advance(40_000)
    expect(b.messages.filter((x: string) => x.includes('Add a search box')).length).toBe(1)
  }
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(5000); w.dropNext = 2; await panel.type('a', 'Try again'); await w.advance(40_000); expect(a.entered.filter((x: string) => x.startsWith('Try again')).length).toBe(1)
})
test('a demand for a session that hands off or is gone is shown, not lost', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(6000); await panel.press('hand-a'); await panel.type('a', 'Late idea'); await w.advance(60_000)
  const t = await panel.text(); expect(t).toContain('A demand was not picked up'); expect(t).toContain('Late idea'); expect(asked(a, 'Late idea').length).toBe(0)
})
test('a session without this mod gets its demand from the app, once, and not while it waits for you', async () => {
  const w = new World(); const panel = await w.boot('panel'); const other = await w.boot('other'); const p = w.plain('p'); void p.say('x'); await w.advance(9000); await panel.type('app:local_p', 'Add logs'); await w.advance(6000); expect(p.prompts.filter((x: string) => x.startsWith('Add logs')).length).toBe(1); void other
})
// ---- model and effort ----
test('each card shows what its session really runs on, also after a change made elsewhere', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); const p = w.plain('p'); void p.say('x'); await w.advance(16_000)
  expect((await panel.offers('model-a')).value).toBe('Opus 5.6'); expect((await panel.offers('effort-a')).value).toBe('Medium'); expect((await panel.offers('model-app:local_p')).value).toBe('Sonnet 5.6'); expect((await panel.offers('effort-app:local_p')).value).toBe('High')
  a.set = { model: 'claude-haiku-5-5', effort: 'low' }; await w.advance(12_000); expect((await panel.offers('model-a')).value).toBe('Haiku 5.5')
  p.set = undefined; await w.advance(16_000); expect((await panel.offers('effort-app:local_p')).value).toBe('Unknown effort')
  a.set = { model: 'claude-haiku-4-5' }; await w.advance(12_000); expect(await panel.offers('effort-a')).toEqual({ value: 'No effort setting', all: [] })
})
test('one pick changes the model from the next step, without ending the reply or touching another session', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); const b = await busy(w, 'b'); await w.advance(5000); const turn = a.turn
  await panel.pick('model-a', 'fable'); w.models.push('fable'); await w.advance(500)
  await w.advance(12_000); expect(a.ranOn.at(-1).model).toBe('fable'); expect(a.turn).toBe(turn); expect(b.ranOn.at(-1).model).toBe('claude-opus-5-6'); expect(w.sets.every((s: any) => s[3] === 'self')).toBe(true)
})
test('a change shows as waiting until the session reports it, and effort reaches a running reply with a two-word message', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(4500); const n = a.ranOn.length
  await panel.pick('effort-a', 'max'); await w.advance(600); expect(a.ranOn.length).toBe(n); expect((await shown(panel, 'a'))!.t).toContain('Max effort from its next step. Now on Medium')
  await w.advance(14_000); expect(a.ranOn.at(-1).effort).toBe('max'); expect(a.entered).toEqual(['Keep going.']); expect((await panel.offers('effort-a')).value).toBe('Max'); expect((await shown(panel, 'a'))!.t).not.toContain('Now on')
  a.set = { ...a.set, effort: 'low' }; await panel.type('a', 'And this'); await w.advance(14_000); expect(a.ranOn.at(-1).effort).toBe('low')
})
test('the two words that arrive after the reply has ended start nothing', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Short', 1); await w.advance(4500); await panel.pick('effort-a', 'high'); await w.advance(30_000); const used = a.requests; expect(used).toBe(1); expect(a.turn).toBeUndefined()
})
test('a model the app refuses is not tried, and the card says why', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(5000); await panel.pick('model-a', 'fable'); await w.advance(12_000)
  expect(a.ranOn.at(-1).model).toBe('claude-opus-5-6'); expect((await shown(panel, 'a'))!.t).toContain('was not set: Model not available')
  // Where the app has no such tool, one that already ran here still works.
  w.noSet = true; w.store.set('used', { v: ['claude-opus-5-6', 'claude-sonnet-5-6'], n: 1 }); await w.advance(3000); await panel.pick('model-a', 'claude-sonnet-5-6'); await w.advance(12_000); expect(a.ranOn.at(-1).model).toBe('claude-sonnet-5-6')
  w.broken = ['claude-haiku-5-5']; w.store.set('used', { v: ['claude-opus-5-6', 'claude-haiku-5-5'], n: 2 }); await w.advance(3000); await panel.pick('model-a', 'claude-haiku-5-5'); await w.advance(14_000); expect(a.ranOn.at(-1).model).toBe('claude-opus-5-6'); expect(a.turn).toBeDefined(); expect((await shown(panel, 'a'))!.t).toContain('The change did not work')
})
test('for all: every running one changes, a paused one on Resume without a token before, and it says how far it got', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); const b = await busy(w, 'b'); const c = await busy(w, 'c'); c.set = { model: 'claude-haiku-4-5' }; const p = w.plain('p'); void p.say('x'); await w.advance(16_000)
  await panel.press('hold-b'); await w.advance(3000); const used = b.requests
  await panel.pick('all-effort', 'high'); await w.advance(16_000); expect(a.ranOn.at(-1).effort).toBe('high'); expect(p.set.effort).toBe('high'); expect(b.requests).toBe(used)
  const t = await panel.text(); expect(t).toMatch(/High effort: 2 sessions are on it, 1 from the next step, answer or Resume, 1 not changed \(Haiku 4.5 has no effort setting\)/)
  await panel.press('hold-b'); await w.advance(14_000); expect(b.ranOn.at(-1).effort).toBe('high'); expect(await panel.text()).toMatch(/High effort: 3 sessions/)
})
test('a new model never pushes the countdown up', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(5000); const n = (await shown(panel, 'a'))!.total; await panel.pick('model-a', 'haiku'); await panel.pick('effort-a', 'max'); await w.advance(61_000); expect((await shown(panel, 'a'))!.total).toBe(n - 1)
})
// ---- every step in full ----
test('opened, a card shows every step in its own words, what was done in the present one, and nothing folded away', async () => {
  const w = new World(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Go'); await w.advance(1000)
  const names = Array.from({ length: 40 }, (_, i) => `Step ${i + 1}: change file number ${i + 1} and prove it with its own test, then note the result in the log`)
  await a.tool('TodoWrite', { todos: names.map((content, i) => ({ content, status: i < 3 ? 'completed' : i === 3 ? 'in_progress' : 'pending' })) }); await w.advance(40_000)
  let t = words(await card(panel, 'a')); expect(t).toContain('and 33 more'); await panel.press('card-a')
  for (const cols of [30, 62]) { const c = await card(panel, 'a', cols); t = words(c); for (const n of names) expect(t).toContain(n); expect(t).not.toMatch(/and \d+ more/); expect(t).toMatch(/Done in this step so far: \d+ actions/); expect(t).toContain('These are actions, not planned steps'); expect(t).toContain('Running npm test') }
})
test('each session is asked once for finer steps, without a turn of its own, again after a summary, and never with the switch off', async () => {
  const w = new World(); const a = await w.boot('a'); void a.say('Go', 1e9, undefined, true); await w.advance(60_000); expect(a.notes.length).toBe(1); expect(a.notes[0]).toContain('fine-grained'); expect(a.prompts.length).toBe(1); expect(a.entered).toEqual([])
  // One already under way hears it beside the next result.
  const b = await busy(w, 'b'); await w.advance(60_000); expect(b.notes.length).toBe(1); expect(b.prompts.length).toBe(1)
  const v = new World(); v.store.set('fine', { v: false, n: 1 }); const c = await v.boot('c'); void c.say('Go', 1e9, undefined, true); await v.advance(60_000); expect(c.notes.length).toBe(0)
})
