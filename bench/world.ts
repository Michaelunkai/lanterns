import { forgetHighs } from '../hooks/percent'
import { forgetSeen } from '../hooks/steady'
import { forgetAsked } from '../hooks/asked'
// Several sessions side by side, each its own copy of the mod, over one store, one clock and
// one stand-in app. `requests` counts what reaches the model: a pause must keep it still.
import { plugin } from 'bun'
import { readFileSync, statSync } from 'node:fs'
import { dirname, isAbsolute, resolve } from 'node:path'
const HOOKS = process.env.HOOKS ?? '../hooks'
let n = 0
/**
 * Every session is a process of its own, and so is every copy of the code in it: nothing a module keeps in a variable
 * may be seen by another session here either. So each copy gets all its modules anew, not register.ts alone.
 */
const sources = new Map<string, { m: number; text: string }>()
plugin({ name: 'own copies', setup(b) {
  b.onResolve({ filter: /^own-\d+:/ }, a => { const [, k, path] = /^own-(\d+):(.*)$/.exec(a.path)!; return { path: `${k}|${path}`, namespace: 'own' } })
  b.onLoad({ filter: /.*/, namespace: 'own' }, a => {
    const [k, path] = [a.path.slice(0, a.path.indexOf('|')), a.path.slice(a.path.indexOf('|') + 1)]
    const m = statSync(path).mtimeMs, had = sources.get(path), text = had?.m === m ? had.text : new Bun.Transpiler({ loader: 'ts' }).transformSync(readFileSync(path, 'utf8'))
    sources.set(path, { m, text })
    return { loader: 'js', contents: text.replace(/(from\s*|import\s*)(["'])(\.[^"']*)\2/g, (_, how, q, to) => `${how}${q}own-${k}:${resolve(dirname(path), to).replace(/\\/g, '/')}.ts${q}`) }
  })
} })
const ownCopy = (dir: string, k: number) => `own-${k}:${(isAbsolute(dir) ? resolve(dir) : resolve(import.meta.dir, dir)).replace(/\\/g, '/')}/register.ts`
export type Opt = { stubborn?: number; lid?: string; noSelf?: boolean; isDeaf?: boolean; /** The environment it was started with. */ env?: Record<string, string> }
export class World {
  constructor() { forgetHighs(); forgetSeen(); forgetAsked() }
  now = Date.parse('2026-12-31T12:00:00Z'); timers: any[] = []; store = new Map<string, { v: any; n: number }>([['nav', { v: { v: 1, folds: [['box:queue', true], ['box:set', true]] }, n: 1 }]]); /* The queue and the settings stand open, so that their parts can be pressed. */ procs = new Map<string, any>(); toasts: string[] = []; refuse = false
  /** The app's own figures for your limits: a list of windows, or its refusal. */
  /** The output files of background commands. */
  outputs = new Map<string, string>()
  /** Sessions with a Remote Control link, and those whose link a call switched off. */
  linked = new Set<string>(); unlinked: string[] = []; noUnlink = false
  usage: (() => any[]) | string | undefined = undefined; usageMs = 0; usageBy: string[] = []
  async advance(ms: number) {
    const end = this.now + ms
    for (;;) {
      const t = this.timers.filter(x => x.at <= end && !x.dead).sort((a, b) => a.at - b.at)[0]
      if (!t) break
      this.now = Math.max(this.now, t.at)
      if (t.every) t.at += t.every; else t.dead = true
      if (this.isHard) void Promise.resolve(t.fn()).catch(() => 0); else void t.fn()
      for (let i = 0; i < 3; i++) await new Promise(r => setImmediate(r))
      // Loading a module takes real time, in which this clock stands still.
      while (this.loading > 0) await new Promise(r => setImmediate(r))
    }
    this.now = end
  }
  after(ms: number, fn: any, every?: number) { const t = { at: this.now + ms, fn, every, dead: false }; this.timers.push(t); return t }
  /** The sessions' own records, each a file of its own beside the store. */
  beats = new Map<string, { v: string; m: number }>(); beatWrites = 0; noBeats = false
  isBeat(f: string) { return f.includes('/lanterns/beats/') || f.includes('/lanterns/beats-cli/') }
  beatOf(f: string) { const x = this.beats.get(f); if (!x) throw new Error('fs failed: ENOENT'); return x }
  /** A record as the other sessions see it: the file, or the store where that is newer. */
  val(k: string) { const v = this.store.get(k)?.v; const f = this.beats.get(`/c/lanterns/beats/${k.replace(':', '-')}.json`); if (!f) return v; const x = JSON.parse(f.v).value; return v !== undefined && v.at > x.at ? v : x }
  async boot(id: string, opt: Opt = {}) {
    const w = this
    const old = w.procs.get(id)
    const p: any = { id, requests: 0, prompts: old?.prompts ?? [], ranCommands: old?.ranCommands ?? [], loaded: [], routes: [], isPressing: false, isOrdered: false, noSelf: opt.noSelf, last: undefined, bg: new Map(), agents: new Map(), turn: undefined, alive: true, stubborn: opt.stubborn ?? 0, mine: [], lid: opt.lid ?? 'local_' + id, set: old?.set ?? { model: 'claude-opus-5-6', effort: 'medium' }, ranOn: [], entered: [], queue: [], notes: [], messages: old?.messages ?? (w.isNewlyOpened ? [] : ['(earlier talk)']), file: old?.file ?? [], asked: 0, origins: [], inForce: 'medium' }
    p.env = { ...opt.env }; p.panes = []; p.submits = old?.submits ?? []; p.isStopped = false
    w.procs.set(id, p)
    const hooks: any[] = []
    const el = (type: string) => (q: any) => ({ type, props: q, children: q.children ?? [] })
    const fire = (ev: string, e: any, bottom: any) => {
      const chain = hooks.filter(h => h.ev === ev && Object.entries(h.m ?? {}).every(([k, v]) => e[k] === v))
      const run = (i: number, x: any): any => {
        if (i >= chain.length) return bottom(x)
        const { copy, fn } = chain[i]!
        copy.open++
        const over = () => { if (--copy.open === 0 && copy.isReplaced) copy.drop() }
        let passed: any
        const got = fn(copy.$, x, (y: any) => (passed = run(i + 1, y)))
        // As the real engine does it: a hook that throws is skipped, and the event goes on without it.
        if (w.isHard && typeof got?.next !== 'function') return Promise.resolve(got).catch(() => passed ?? run(i + 1, x)).finally(over)
        if (w.isHard) return (async function* () { let n = 0; try { let r = await got.next(); while (!r.done) { n++; yield r.value; r = await got.next() } return r.value } catch (err) { if (n > 0 || passed) throw err; return yield* run(i + 1, x) } finally { over() } })()
        if (typeof got?.next === 'function') return (async function* () { try { return yield* got } finally { over() } })()
        return Promise.resolve(got).finally(over)
      }
      return run(0, e)
    }
    const copy = (v: any) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))
    const timer = (ms: number, fn: any, every?: number) => { const t = w.after(ms, () => p.alive && fn(), every); p.mine.push(t); return { cancel: () => { t.dead = true } } }
    const $: any = {
      clock: { now: async () => w.now, every: (ms: number, fn: any) => timer(ms, fn, ms), after: (ms: number, fn: any) => timer(ms, fn), sleep: (ms: number) => new Promise<void>(done => { timer(ms, done) }) },
      store: {
        get: async (k: string, o?: any) => { await w.meet(k, o?.isVersioned === true); if (opt.isDeaf && k === 'p:' + id) return undefined; const c = w.store.get(k); return o?.isVersioned ? { value: copy(c?.v), version: c?.n ?? 0 } : copy(c?.v) },
        set: async (k: string, v: any, o?: any) => { await w.meet(k, true); if (w.isFull && /^[ad]:/.test(k)) throw new Error('the store is full'); const c = w.store.get(k); if (o?.ifVersion !== undefined && o.ifVersion !== (c?.n ?? 0)) return { isSet: false, version: c?.n ?? 0 }; w.store.set(k, { v: copy(v), n: (c?.n ?? 0) + 1 }); return { isSet: true, version: (c?.n ?? 0) + 1 } },
        delete: async (k: string, o?: any) => { await w.meet(k, true); const c = w.store.get(k); if (o?.ifVersion !== undefined && o.ifVersion !== (c?.n ?? 0)) return { isDeleted: false, version: c?.n ?? 0 }; w.store.delete(k); return { isDeleted: true, version: 0 } }, keys: async () => [...w.store.keys()],
      },
      session: { surfaces: async () => (w.noWindow ? [] : [{ surface: 'desktop' }]), version: async () => ({ base: w.engine }), messages: async () => p.messages.map((text: string) => ({ role: 'user', text })), id: async () => id, cwd: async () => 'C:\\x\\' + id, info: async () => ({ platform: 'windows', transcriptPath: w.noFile ? undefined : '/t/' + id + '.jsonl', configRoot: '/c', state: { status: p.turn ? 'busy' : 'idle' } }), usage: async () => ({ context: { percent: 10 }, rateLimits: p.limits ?? [] }) },
      command: { register: async () => ({}), list: async () => w.commands.map(name => ({ name, description: '', source: 'user' })), run: async ({ command }: any) => { if (command === 'reload-plugins') { while (p.turn) await new Promise<void>(r => w.after(200, r)); w.reloads++; w.onReload(p); return { text: 'Reloaded' } } if (!w.commands.includes(command) && !w.files.some(f => f.includes('/' + command + '/'))) throw new Error('unknown'); while (p.turn) await new Promise<void>(r => w.after(200, r)); p.routes.push('plain'); await load(command); void p.say('/' + command, 3, () => effect(command, !p.wasCut)) } }, process: { run: (c: string[]) => new Promise<any>(done => { timer(/PING/.test(c[0]!) ? (Number(c[2]) - 1) * 1000 : 50, () => done({ exitCode: 0 })) }) }, http: { fetch: async (url: string) => { w.fetched.push(url); return w.web(url) } }, fs: { write: async (f: string, v: string, o?: any) => { if (w.isBeat(f)) { if (w.noBeats) throw new Error('fs.write failed: EACCES'); await w.lagFs(); w.beatWrites++; w.beats.set(f, { v, m: w.now + (++n % 1000) / 1000 }); return } if (w.isOwn(f)) return w.own(f, v, o); if (f.includes('/lanterns/faces/')) return void w.faces.set(f, v); w.mod!.set(w.inMod(f), v) }, rename: async (a: string, b: string) => { if (w.isBeat(a)) { const x = w.beatOf(a); w.beats.delete(a); w.beats.set(b, x); return } const v = w.mod!.get(w.inMod(a)); if (v === undefined) throw new Error('missing'); w.mod!.delete(w.inMod(a)); w.mod!.set(w.inMod(b), v); if (b.endsWith('/hooks/register.ts')) w.onSwap() }, remove: async (f: string) => { if (w.isBeat(f)) { w.beatOf(f); w.beats.delete(f); return } if (w.isOwn(f)) { if (!w.owns.delete(f)) throw new Error('fs.remove failed: ENOENT'); return } w.mod!.delete(w.inMod(f)) }, exists: async (f: string) => w.files.includes(f) || (f.startsWith('/t/') && !w.noFile) || w.disk(f) !== undefined, stat: async (f: string) => w.outputs.has(f) ? { size: w.outputs.get(f)!.length } : w.isBeat(f) ? { size: w.beatOf(f).v.length, mtimeMs: w.beatOf(f).m } : w.isOwn(f) ? (await w.lagFs(), w.owns.has(f) ? { size: w.owns.get(f)!.v.length, version: w.owns.get(f)!.n } : (() => { throw new Error('fs.stat failed: ENOENT') })()) : ({ size: Buffer.byteLength(w.fileOf(f)) }), read: async (f: string, o?: any) => { if (w.outputs.has(f)) return w.outputs.get(f)!.slice(o?.offset ?? 0); if (w.isBeat(f)) { await w.lagFs(); return w.beatOf(f).v } if (f.includes('/lanterns/faces/')) { const d = w.faces.get(f); if (d === undefined) throw new Error('fs.read failed: ENOENT'); return d } if (w.isOwn(f)) { if (!w.owns.has(f)) throw new Error('fs.read failed: ENOENT'); return w.owns.get(f)!.v } if (w.mod && f.startsWith(w.root)) { const v = w.mod.get(w.inMod(f)); if (v === undefined) throw new Error('missing ' + f); return v } if (f === '/plugin/.claude-plugin/plugin.json') return JSON.stringify({ version: w.onDisk }); const b = Buffer.from(w.fileOf(f)), at = o?.offset ?? 0, r = b.subarray(at, o?.length === undefined ? undefined : at + o.length); if (r.length > 4 * 1024 * 1024) throw new Error('the answer is over 4 MiB'); return r.toString() }, list: async (f: string) => w.isBeat(f + '/') ? (await w.lagFs(), [...w.beats].map(([k, x]) => ({ kind: 'file', name: k.split('/').pop()!, mtimeMs: x.m, size: x.v.length }))) : w.isOwn(f + '/') ? [...w.owns.keys()].map(k => ({ kind: 'file', name: k.split('/').pop()! })) : (w.mod && f.startsWith(w.root) ? w.modList(f) : w.dir(f)) }, env: { get: async (k: string) => (k === 'LOCALAPPDATA' && w.hasDisk ? '/l' : p.env[k]), set: async (k: string, v: string) => { p.env[k] = v; return {} } }, plugin: { name: 'lanterns', root: w.mod ? w.root : '/plugin' }, process: { run: async (argv: any) => w.onRun?.(argv) ?? (/ping/i.test(String(argv?.[0] ?? "")) ? (await new Promise<void>(r => w.after(1000 * Math.max(1, Number(argv?.[2] ?? 2) - 1), r)), { exitCode: 0, stdout: "", stderr: "" }) : (w.processes ? { exitCode: 0, stdout: [...w.processes, ...[...w.procs.values()].flatMap(q => (q.alive ? [...(q.bg?.values() ?? [])].map((c: any) => 'bash -c ' + c) : []))].join('\n') + '\n' + 'svchost.exe -k netsvcs\n'.repeat(12), stderr: '' } : {})) },
      ui: { scroll: async (o: any) => { w.scrolls.push(o); return {} }, copy: async (x: any) => { w.copied.push(x.text); return { isCopied: true } }, open: async (x: any) => { p.panes = [{ id: x.id }]; return { isPlaced: true } }, panes: async () => p.panes, toast: (t: string) => void w.toasts.push(t), log: (t: string) => { if (process.env.LOUD) console.log(id, t) }, invalidate: () => { p.redraws = (p.redraws ?? 0) + 1; p.onDraw?.(); if (p.isWatched) void p.tree(p.isWatched); return 0 }, resolve: () => ({ Box: el('Box'), Text: el('Text'), Button: el('Button'), Svg: el('Svg'), Input: el('Input'), Select: el('Select') }) },
      config: { list: async () => [] },
      agent: { list: async () => [...p.agents.values()] },
      model: { complete: async (q: any) => {
        w.plans.push({ by: id, ...q }); p.asked++
        const mode = w.planner
        await new Promise<void>(r => w.after(w.planMs, r))
        if (!p.alive) return new Promise(() => 0)
        const usage = { input_tokens: 400, output_tokens: 60 }
        if (mode === 'down') return { isAnswered: false, reason: 'api-error', usage: { input_tokens: 0, output_tokens: 0 } }
        if (mode === 'throw') throw new Error('model not allowed')
        if (mode === 'junk') return { isAnswered: true, text: 'Sure! I will do that.', usage }
        return { isAnswered: true, text: JSON.stringify({ steps: w.planSteps(String(q.prompt)) }), usage, model: 'claude-haiku-5-5' }
      } },
      turn: { abort: async ({ turnId }: any) => { if (p.stubborn-- > 0) throw new Error('not now'); if (p.turn?.id !== turnId) throw new Error('not running'); p.turn.isAborted = true; if (w.onAbort) await w.onAbort(p); p.turn.isAborted = true; p.turn.stop?.() } },
      prompt: { submit: async ({ text, consent, wait }: any) => {
        // After your Stop nothing a mod sends starts a reply, until you write.
        if (p.isStopped) return { drop: 'the session was stopped and nobody has sent input since' }
        p.submits.push(text)
        // As documented: it enters the running reply at its next step, or starts one if that has ended. It never stops anything.
        if (wait === false && p.turn) { if (w.dropNext > 0) { w.dropNext--; return { drop: 'not now' } } p.file.push({ type: 'queue-operation', operation: 'enqueue', content: text }); return new Promise(r => p.queue.push({ text, done: (isNext?: boolean) => { if (!isNext) p.hear(text, true); p.entered.push(text); r({ text }) }, drop: () => r({ drop: 'the prompt was removed from the queue before it ran' }) })) }
        // As the engine answers: a mod cannot send a text that would run a command as you.
        if (text.startsWith('/')) throw new Error('prompt.submit: a text beginning with / would run a command as the user; run one with $.command.run({ command })')
        // It waits until the session is idle, and a Stop meanwhile takes it off.
        while (p.turn && p.alive) { await new Promise<void>(r => w.after(200, r)); if (p.isStopped) return { drop: 'the prompt was removed from the queue before it ran' } }
        void p.say(text)
        return { text }
      } },
      tool: { call: async (a: any) => {
        if (a.tool === 'TaskStop') { const g = p.agents.get(a.task_id); if (g) { p.agents.delete(a.task_id); g.kill(); return { result: 'ok' } } return p.bg.delete(a.task_id) ? { result: 'ok' } : { isError: true, text: 'No task found with ID' } }
        // As the real app answers: only open sessions, never the one that asks, and words instead of an empty list.
        const say = (text: string, isError = false) => ({ result: [{ type: 'text', text }], ...(isError ? { isError: true, text } : {}) })
        const row = (x: any) => ({ sessionId: x.lid, title: x.title ?? 'Session ' + x.id, label: `"Session ${x.id}"`, cwd: 'C:\\x\\' + x.id, isArchived: !!x.isArchived, isRunning: !!x.turn, state: x.turn ? 'working' : x.isAsking ? 'needs_input' : 'idle', live: x.alive, ...(w.remote || w.linked.has(x.id) ? { remoteControlActive: true, remoteControlState: 'on' } : {}), ...(x.set ?? {}), lastActivityAt: new Date(x.last ?? w.now).toISOString(), link: '' })
        if (w.isMute && a.tool.includes('ccd_session_mgmt')) return { deny: 'the app is busy' }
        if (w.askMs && /get_session$|unarchive_session$|send_message$/.test(a.tool) && a.session_id !== 'self') await new Promise<void>(r => timer(w.askMs, r))
        if (a.tool.endsWith('get_session')) { if (a.session_id === 'self') return p.noSelf ? say('nothing yet', true) : say(JSON.stringify(row(p))); w.reads++; w.onRead(a.session_id); if (w.unread.has(a.session_id)) return say('internal error', true); const x = [...w.procs.values(), ...w.oldOnes].find(x => x.lid === a.session_id && !x.isDeleted); return x ? say(JSON.stringify(row(x))) : say('Session not found: ' + a.session_id, true) }
        if (a.tool.endsWith('stop_session')) { const x = [...w.procs.values()].find(x => x.lid === a.session_id); if (w.refuse) return { deny: 'not allowed' }; if (!x?.turn) return say('Session is not running', true); w.stops.push(x.id); x.turn.isAborted = true; x.turn.stop?.(); return say('Stopped') }
        const set = /set_session_(model|effort)$/.exec(a.tool)?.[1]
        if (set) { const x = a.session_id === 'self' ? p : [...w.procs.values()].find(x => x.lid === a.session_id); const v = a[set]; if (w.noSet) return { deny: 'the app has no such tool' }; if (v === undefined) return say(`"${set}" is required`, true); if (set === 'model' && !w.models.includes(v)) return say('Model not available: ' + v, true); w.sets.push([x.id, set, v, a.session_id]); x.set = { ...x.set, [set]: v }; return say('ok') }
        if (a.tool.endsWith('set_remote_control')) { const x = a.session_id === 'self' ? p : [...w.procs.values(), ...w.oldOnes].find(x => x.lid === a.session_id); if (w.noUnlink || !x) return say('was left as it is', true); w.linked.delete(x.id); w.unlinked.push(x.id); return say(JSON.stringify({ sessionId: x.lid, remoteControlState: 'off' })) }
        const arch = /(un)?archive_session$/.exec(a.tool)
        if (arch) {
          const x = [...w.procs.values(), ...w.oldOnes].find(x => x.lid === a.session_id && !x.isDeleted)
          if (!x) return say('Session not found: ' + a.session_id, true)
          if (arch[1]) { if (w.noUnarchive) return say(w.noUnarchive, true); x.isArchived = false; w.back.push(x.id); return say('Unarchived') }
          w.onArchive(x)
          if (w.noArchive) return say(w.noArchive, true)
          if (x.turn || x.bg?.size || x.agents?.size) { w.refusals++; return say('Session has live work and was not archived', true) }
          /* As seen in the real app on 2027-01-01: linked to Remote Control, a quiet session is refused all the same. */ if (w.linked.has(x.id)) { w.refusals++; return say('Session was not archived: it still has live work (an agent run, a Remote Control client, a queued message or a background task). Wait or ask the user', true) }
          x.isArchived = true; w.archived.push(x.id); if (x.kill && x.alive) void w.archive(x.id)
          return say('Archived')
        }
        if (a.tool.endsWith('get_usage')) { w.usageBy.push(id); const u = w.usage; if (w.usageMs) await new Promise<void>(r => timer(w.usageMs, r)); return u === undefined ? say('Tool not found', true) : typeof u === 'string' ? { deny: u } : say(JSON.stringify({ plan: { status: 'ok', plan: 'Max', windows: u() }, context: { session: 'self', percentUsed: 17 } }, null, 2)) }
        if (a.tool.endsWith('list_sessions')) {
          if (w.listsLeft-- <= 0) return { deny: 'the app is busy' }
          if (w.listMs) await new Promise<void>(r => timer(w.listMs, r))
          const all = [...w.procs.values(), ...w.oldOnes].filter(x => x !== p && x.env?.CLAUDE_CODE_ENTRYPOINT !== 'cli' && !x.isDeleted && (a.include_archived || !x.isArchived)).sort((x, y) => (y.last ?? w.now) - (x.last ?? w.now)).slice(0, Math.min(w.page, a.limit ?? 20))
          return say(all.length ? JSON.stringify(all.map(row), null, 2) : 'No other sessions found.')
        }
        if (a.tool.endsWith('send_message')) { if (w.refuse) return { deny: 'not allowed' }; const t = [...w.procs.values()].find(x => x.lid === a.session_id); if (t.isArchived) return say('Session is archived', true); w.revived.push(t.id); const q = t.alive ? t : await w.boot(t.id); q.heard = a.message; void q.say(a.message); return { result: { text: 'sent' } } }
        const more = w.more(a, p)
        if (more !== undefined) return more
        return { result: 'ok' }
      } },
    }
    $.session.model = async () => ({ model: p.set.model, effort: p.set.effort })
    $.session.surfaces = async () => (w.noWindow || String(p.env?.CLAUDE_CODE_ENTRYPOINT).startsWith('sdk') ? [] : [p.env?.CLAUDE_CODE_ENTRYPOINT === 'cli' ? 'terminal' : 'desktop'])
    // The message box of this session.
    $.prompt.read = async () => ({ text: p.box ?? '', cursor: 0 })
    $.prompt.fill = async ({ text, mode }: any) => { if (w.noBox) return { isFilled: false, refusal: w.noBox, text: '', cursor: 0 }; p.box = mode === 'append' ? (p.box ?? '') + text : text; return { isFilled: true, text: p.box, cursor: 0 } }
    // A closed process never gets another answer. With a fuse set, it closes in the middle of a call: before it took effect, or just after.
    for (const [ns, o] of Object.entries($) as [string, any][]) for (const [k, f] of Object.entries(o) as [string, any][]) {
      if (ns === 'ui' || ns === 'plugin' || ns === 'clock' && k !== 'now') continue
      o[k] = (...a: any[]) => {
        const never = new Promise(() => 0)
        if (!p.alive) return never
        if (p.fuse === undefined || p.fuse-- > 0) return f(...a)
        p.fuse = undefined
        if (w.isBlunt()) { p.kill(); return never }
        const r = f(...a)
        void Promise.resolve(r).catch(() => 0)
        p.kill()
        return never
      }
    }
    const load = async (cmd: string) => { p.ranCommands.push(cmd); const r: any = await fire('skill.prompt', { skill: cmd, text: 'body of ' + cmd, frontmatter: {}, source: 'userSettings' }, async (e: any) => ({ text: e.text })); p.loaded.push(r.text) }; p.load = load
    /** The scope the real commands have: alloff reaches every running session, handall starts one per saved handoff. */
    const effect = async (cmd: string, isYours: boolean) => {
      const name = cmd.split(':').pop()
      if (name === 'handall') { if (isYours) w.started += w.saved; else w.refusals++ }
      if (name === 'alloff') for (const q of w.procs.values()) if (q !== p && q.alive && (q.turn || q.bg.size || q.agents.size)) { q.isOrdered = true; if (!q.turn) void q.say('ordered', 3) }
    }
    /** One loaded copy of the mod. An update puts a new one beside it: the old one's repeating timers stop, and it is let go once its hooks have returned. */
    const load_ = async (dir: string) => {
      const unit: any = { open: 0, isReplaced: false, isGone: false, every: [] as any[], after: [] as any[], hooks: [] as any[] }
      unit.drop = () => { unit.isGone = true; unit.after.forEach((t: any) => t.cancel()) }
      unit.$ = {}
      for (const [ns, o] of Object.entries($) as [string, any][]) {
        unit.$[ns] = {}
        for (const [k, f] of Object.entries(o) as [string, any][]) unit.$[ns][k] = typeof f !== 'function' ? f : (...a: any[]) => {
          if (unit.isGone && ns !== 'ui') return Promise.reject(new Error('refused: the hooks module that made the call is no longer loaded'))
          const got = f(...a)
          if (ns === 'clock' && (k === 'every' || k === 'after')) unit[k].push(got)
          return got
        }
      }
      w.loading++
      const mod = await import(ownCopy(dir, ++n)).finally(() => w.loading--)
      mod.register((ev: string, m: any, f?: any) => void unit.hooks.push({ ev, m: f ? m : undefined, fn: f ?? m, copy: unit }), {})
      return unit
    }
    let unit = await load_(w.dirOf(id))
    hooks.push(...unit.hooks)
    /** What saving new code does in a running session. */
    p.update = async (dir: string) => {
      const next = await load_(dir)
      if (!p.alive) return
      const old = unit
      unit = next
      hooks.splice(0, hooks.length, ...next.hooks)
      old.isReplaced = true
      old.every.forEach((t: any) => t.cancel())
      if (old.open === 0) old.drop()
      p.updates = (p.updates ?? 0) + 1
      await Promise.race([fire('session.start', { cwd: '/x' }, async (e: any) => e), p.gone])
    }
    const sleep = (ms: number, t: any) => new Promise<void>(r => { const x = w.after(ms, r); t.stop = () => { x.dead = true; r() } })
    /** A message that names a command's file is followed: the file is read, and what the command does happens. */
    const followed = async (text: string) => {
      const file = /Read (\S+skills\/(\w+)\/SKILL\.md) in full/.exec(text)
      if (!file || p.isDeaf) return
      await p.tool('Read', { file_path: file[1] }); p.ranCommands.push(file[2]); await effect(file[2]!, true)
    }
    /** A loop as the engine runs it: requests and tools until its work is done or it is cut. */
    const loop = async (t: any, agentId?: string, most = 1e9) => {
      for (let i = 0; i < most && !t.isAborted && p.alive; i++) {
        /* A reply keeps the level it began with: what a mod sends into it is a note of the system, and carries none. */ const fresh = i === 0
        if (!agentId && !p.isSlow) for (const q of p.queue.splice(0)) { q.done(); await followed(q.text) }
        const gen = fire('turn.step', { turnId: t.id, index: i, ...p.set, agentId }, async function* (x: any) { p.requests++; if (!agentId) { if (w.broken.includes(x.model)) throw new Error('no such model'); if (fresh || !/-5-[56]/.test(x.model)) p.inForce = x.effort; p.ranOn.push({ model: x.model, effort: p.inForce }) } if (!agentId && p.stream) yield { kind: 'text', index: 0, text: p.stream }; await sleep(w.stepMs, t); const answer = agentId ? '' : p.saying ?? ''; if (!agentId) p.saying = undefined; if (answer) p.file.push({ type: 'assistant', timestamp: new Date(w.now).toISOString(), message: { role: 'assistant', content: [{ type: 'text', text: answer }] } }); const isEnd = !agentId && !!p.isEnding; if (isEnd) { p.isEnding = false; p.lastWords = answer } yield { kind: 'stop', stopReason: isEnd ? 'end_turn' : 'tool_use' }; return { toolUses: isEnd ? [] : [1], answer, stopReason: isEnd ? 'end_turn' : 'tool_use', usage: { model: x.model } } })
        let r = await gen.next(); while (!r.done) r = await gen.next()
        if (t.isAborted || !p.alive) break
        if (!agentId && p.failure) { t.failure = p.failure; if (--p.failure.times <= 0) p.failure = undefined; break }
        if (!r.value.toolUses.length) break
        if (p.isOrdered && !agentId) { p.isOrdered = false; await p.tool('Read', { file_path: 'C:\\Users\\x\\.claude\\skills\\handoff\\SKILL.md' }); for (const k of [...p.bg.keys()]) { p.bg.delete(k); await p.tool('TaskStop', { task_id: k }) } for (const g of p.agents.values()) g.kill(); p.agents.clear(); most = i + 3 }
        await fire('tool.call', { tool: 'Bash', command: 'npm test', tool_use_id: 'u' + Math.random(), agentId }, async (e: any) => fire('tool.run', e, async () => { p.ran = (p.ran ?? 0) + 1; await sleep(w.toolMs, t); return { result: 'ok' } })).then((r: any) => { if (r?.context) p.notes.push(...r.context) })
        if (!agentId && p.alive && !t.isAborted) await p.brain?.()
      }
    }
    p.say = async (text: string, most = 1e9, first?: () => any, isTyped = false) => {
      if (isTyped) p.isStopped = false
      if (isTyped) await fire('prompt.submit', { text, wait: false, origin: { kind: 'composer' } }, async (e: any) => { p.notes.push(...(e.context ?? [])); return { text: e.text } })
      p.prompts.push(text); p.hear(text)
      const t: any = { id: 't' + ++n }
      p.turn = t
      await fire('turn.start', { text, turnId: t.id }, async (e: any) => ({ turnId: e.turnId }))
      await first?.()
      await loop(t, undefined, most)
      p.wasCut = !!t.isAborted
      if (p.turn === t) p.turn = undefined
      const late = p.queue.splice(0)
      if (p.alive && t.failure && !t.isAborted) await fire('classic.StopFailure', { error: t.failure.error }, async () => ({}))
      if (p.alive && !t.isAborted && !t.failure) await fire('classic.Stop', { background_tasks: [...p.bg].map(([id, command]: any) => ({ id, type: 'shell', status: 'running', command })), session_crons: p.crons ?? [] }, async () => ({}))
      if (p.alive && !p.isUntold) await fire('turn.complete', { turnId: t.id, answer: p.lastWords ?? '', reason: t.isAborted ? 'aborted' : t.failure ? (t.failure.error === 'refusal' ? 'refusal' : 'error') : 'answer', isAborted: !!t.isAborted }, async () => ({}))
      if (t.isAborted) for (const q of late) q.drop()
      else for (const q of p.alive ? late : []) { q.done(true); void p.say(q.text, most) }
    }
    /** Into the conversation and the session's own file. A summary takes it out of the first, never out of the second. */
    p.hear = (text: string, isQueued = false) => { if (!(isQueued && w.isShyOfQueue)) p.messages.push(text); p.file.push(isQueued ? { type: 'attachment', attachment: { type: 'queued_command', prompt: text } } : { type: 'user', message: { role: 'user', content: text } }) }
    p.compact = async () => { p.messages.splice(0, p.messages.length, 'This session is being continued from a previous conversation.'); await fire('classic.PostCompact', {}, async () => ({})) }
    p.fire = fire
    /** A task's notice that comes while a reply goes on: it enters that reply as a row of its own, and starts none. */
    p.notify = async (taskId: string, status = 'completed') => {
      const text = `<task-notification>\n<task-id>${taskId}</task-id>\n<status>${status}</status>\n<summary>Background command ${status}</summary>\n</task-notification>`
      p.file.push({ type: 'attachment', attachment: { type: 'queued_command', prompt: text, commandMode: 'task-notification' } })
      await fire('session.append', { door: 'delivery', origin: { kind: 'task-notification' }, uuid: 'n' + ++n, message: { type: 'attachment', name: 'queued_command', role: 'user', content: [{ type: 'text', text }] } }, async (e: any) => e)
    }
    p.typed = async (cmd: string) => { await load(cmd); await p.say('/' + cmd, 3) }
    p.tool = (tool: string, args: any, result: any = 'ok') => fire('tool.call', { tool, tool_use_id: 'x' + ++n, ...args }, async () => ({ result })).then((r: any) => { p.notes.push(...(r?.context ?? [])); return r })
    /** You press Stop in the app, or Escape. */
    p.stop = async () => { p.isStopped = true; await fire('session.stop', { isTurnRunning: !!p.turn, source: 'user', via: 'client' }, async (e: any) => e); if (p.turn) { p.turn.isAborted = true; p.turn.stop?.() } }
    p.ask = (q: string) => void (p.isAsked = true, fire)('tool.call', { tool: 'AskUserQuestion', tool_use_id: 'q', questions: [{ question: q }] }, () => new Promise(() => 0))
    /** A call Claude Code asks you about, as it goes there: the app's own question and the hooks side by side, and whichever decides first applies. */
    p.asks = async (tool: string, args: any, suggestions?: any[]) => {
      const uid = 'ask' + ++n
      const r = await fire('tool.call', { tool, tool_use_id: uid, ...args }, async () => {
        await fire('tool.check', { tool, input: args, tool_use_id: uid, approver: 'host' }, async () => ({ decision: 'ask' }))
        const app = new Promise<any>(done => { p.inApp = (behavior: string, more: any = {}) => done({ by: 'app', behavior, ...more }) })
        const hook = fire('classic.PermissionRequest', { tool_name: tool, tool_input: args, permission_suggestions: suggestions }, async () => (p.hookSays ? { decision: p.hookSays } : {})).then((x: any) => (x?.decision && !w.isStubborn ? { by: 'panel', ...x.decision } : new Promise(() => 0)))
        const d: any = p.hookSays ?? await Promise.race([app, hook])
        p.decided.push(d)
        if (d.behavior !== 'allow') return { deny: d.message ?? 'no' }
        return fire('tool.run', { tool, tool_use_id: uid, ...args, ...(d.updatedInput ?? {}) }, async () => ({ result: 'ok' }))
      })
      return r
    }
    p.decided = []
    p.helper = (hid: string) => { const t: any = { id: 'h' + hid }; const g = { id: hid, description: 'Helper ' + hid, status: 'running', kill: () => { t.isAborted = true; t.stop?.() } }; p.agents.set(hid, g); void loop(t, hid) }
    p.shell = async (sid: string, command: string) => { p.bg.set(sid, command); await p.tool('Bash', { command, run_in_background: true }, { backgroundTaskId: sid }) }
    /** Its own words with the next answer, between two actions. */
    p.speak = async (text: string) => { p.saying = text; for (let i = 0; i < 12 && p.saying !== undefined; i++) await w.advance(1000) }
    p.finish = async (text: string) => { p.saying = text; p.isEnding = true; for (let i = 0; i < 20 && p.turn; i++) await w.advance(1000) }
    p.gone = new Promise<void>(r => { p.leave = r })
    p.kill = () => { p.alive = false; p.leave(); p.turn?.stop?.(); p.turn = undefined; p.mine.forEach((t: any) => (t.dead = true)); p.agents.clear(); p.bg.clear() }
    p.quit = async () => { await fire('session.end', {}, async () => ({})); p.kill() }
    const draw = () => fire('ui.render', { component: 'Pane', requestId: 'lanterns', surface: 'desktop', props: { bodyColumns: 60, placement: 'dock' } }, async () => 0)
    p.tree = async (cols = 60) => fire('ui.render', { component: 'Pane', requestId: 'lanterns', surface: 'desktop', props: { bodyColumns: cols, placement: 'dock', ...(p.offset ? { scroll: { offset: p.offset, bodyRows: 40 } } : {}) } }, async () => 0)
    /** The same panel as a terminal draws it. */
    p.term = async (cols = 72) => fire('ui.render', { component: 'Pane', requestId: 'lanterns', surface: 'terminal', props: { bodyColumns: cols, placement: 'dock' } }, async () => 0)
    p.text = async () => { const f = (x: any): string => (typeof x === 'string' ? x : (x.children ?? []).map(f).join('\n')); return f(await draw()) }
    /* A button that ends work asks for a second press: `press` gives it, `click` is one click alone. */ p.press = async (key: string) => { await p.click(key); if (await p.asksAgain(key)) await p.click(key) }; p.asksAgain = async (key: string) => { if (!/^(?:all-alloff$|hand-|arch-)/.test(key)) return false; const f = (x: any): any => (x?.props?.key === key ? x : (x?.children ?? []).map(f).find(Boolean)), says = (x: any): string => (typeof x === 'string' ? x : (x?.props?.alt ?? '') + (x?.children ?? []).map(says).join('')); return /Press again|Sure\?/.test(says(f(await draw()))) }; p.click = async (key: string) => { const f = (x: any): any => (x?.props?.key === key ? x : (x?.children ?? []).map(f).find(Boolean)); let b = f(await draw()); if (!b && key.includes('=')) { const open = ((x: any, k: string): any => { const g = (y: any): any => (y?.props?.key === k ? y : (y?.children ?? []).map(g).find(Boolean)); return g(x) })(await draw(), 'dd-' + key.slice(0, key.indexOf('='))); if (open) { open.props.onPress(); for (let i = 0; i < 3; i++) await new Promise(r => setImmediate(r)); b = f(await draw()) } } if (!b) throw new Error('no button ' + key); p.isPressing = true; const done = b.props.onPress(); if (done?.then) void done.then(() => { p.isPressing = false }); else p.isPressing = false; for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); }
    const find = (f: (k: string, x: any) => boolean) => async (cols = 60) => { const g = (x: any): any => (x?.props?.key !== undefined && f(String(x.props.key), x) ? x : (x?.children ?? []).map?.(g).find(Boolean)); return g(await p.tree(cols)) }
    const dial = async (key: string) => { const has = await find(k => k === 'dd-' + key)(); if (has) { const was = await find(k => k === 'menu-' + key)(); if (!was) { has.props.onPress(); for (let i = 0; i < 3; i++) await new Promise(r => setImmediate(r)) } } const box = await find(k => k === key)(); if (!box) throw new Error('no list ' + key); const f = (x: any): any[] => [...(String(x?.props?.key ?? '').startsWith(key + '=') ? [x] : []), ...((x?.children ?? []).flatMap?.(f) ?? [])]; const words = (x: any): string => (typeof x === 'string' ? x : (x?.children ?? []).map(words).join('')); return { on: words(box.children[0]).replace(/^[◆↑]?(?:(?:Model|Effort)  )?/, '').replace(/^[^:]*: /, '').replace(/ [▴▾]$/, ''), all: f(box) } }
    p.pick = async (key: string, value: string) => { const d = await dial(key); const b = d.all.find((x: any) => x.props.key === key + '=' + value); if (!b) throw new Error(`${key} does not offer ${value}: ${d.all.map((x: any) => x.props.key)}`); b.props.onPress(); for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)) }
    p.offers = async (key: string) => { const d = await dial(key); return { value: d.on, all: d.all.map((x: any) => x.props.key.slice(key.length + 1)) } }
    p.type = async (id: string, text: string, box = 'add') => { const s = await find(k => k.startsWith(box + '-' + id + '-'))(); if (!s) throw new Error('no field for ' + id); s.props.onSubmit(text); for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)) }
    p.has = async (key: string) => { try { const f = (x: any): any => (x?.props?.key === key ? x : (x?.children ?? []).map(f).find(Boolean)); return !!f(await draw()) } catch { return false } }
    await fire('session.start', { cwd: '/x' }, async (e: any) => e)
    await fire('session.attach', { surface: 'desktop', clientId: 'd' }, async (e: any) => e)
    return p
  }
  isBlunt = () => false
  /** A write that meets another one on the shared store is refused, and every call to it may take its time. A versioned read may write. */
  isLocked = (_k: string) => false; lag = 0; isHard = false
  async meet(k: string, isWrite: boolean) { if (this.lag) await new Promise<void>(r => this.after(this.lag, r)); if (isWrite && this.isLocked(k)) throw new Error('Lock file is already being held') }
  /** The queue's own files. A write is not one step: `tear` leaves it half done now and then, or refuses it. */
  owns = new Map<string, { v: string; n: number }>(); tear = 0; fsLag = 0; writes = 0
  /** The drawings one session leaves for another whose code is older. */
  faces = new Map<string, string>()
  isOwn(f: string) { return f.includes('/lanterns/queue/') || f.includes('/lanterns/queue-cli/') }
  async lagFs() { if (this.fsLag) await new Promise<void>(r => this.after(this.fsLag, r)) }
  async own(f: string, v: string, o?: any) {
    await this.lagFs()
    const at = () => this.owns.get(f)?.n ?? 0
    if (o?.ifVersion !== undefined && o.ifVersion !== at()) return { isSet: false, version: at() }
    const n = ++this.writes
    const x = this.tear ? Math.random() : 1
    if (x < this.tear) throw new Error('ELOCKED')
    if (x < this.tear * 1.3) { this.owns.set(f, { v: v.slice(0, v.length >> 1), n }); throw new Error('EBUSY') }
    this.owns.set(f, { v, n })
    return o ? { isSet: true, version: n } : undefined
  }
  /** Command lines that run on the computer besides those of the sessions' own jobs. Unset: they cannot be read. */
  processes?: string[]
  engine = '2.1.358'; onDisk = '0.6.0'; dirOf = (_id: string) => HOOKS; toolMs = 5000; stepMs = 4000; loading = 0; isFull = false; noFile = false; isShyOfQueue = false; planner: 'ok' | 'down' | 'throw' | 'junk' = 'ok'; planMs = 2500; plans: any[] = []
  planSteps = (_q: string) => ['Write the new part', 'Join it to what is there', 'Run its test']
  /** The app's own small file per session, and through it the file of a session without this mod. */
  hasDisk = false
  disk(f: string): string | undefined {
    if (!this.hasDisk) return undefined
    if (['/l/Claude-Data', '/l/Claude-Data/claude-code-sessions'].includes(f)) return ''
    const p = [...this.procs.values()].find(p => p.isPlain && (f === `/l/Claude-Data/claude-code-sessions/x/y/${p.lid}.json` || f === `/c/projects/-x-${p.id}/cli-${p.id}.jsonl`))
    return p && (f.endsWith('.json') ? JSON.stringify({ cliSessionId: 'cli-' + p.id, cwd: '/x/' + p.id }) : p.file.map((x: any) => JSON.stringify(x)).join('\n'))
  }
  dir(f: string) { return this.hasDisk && f === '/l/Claude-Data/claude-code-sessions' ? [{ kind: 'dir', name: 'x' }] : this.hasDisk && f === '/l/Claude-Data/claude-code-sessions/x' ? [{ kind: 'dir', name: 'y' }] : [] }
  fileOf(f: string) { const d = this.disk(f); if (d !== undefined) return d; return (this.procs.get(f.slice(3, -6))?.file ?? []).map((x: any) => JSON.stringify(x)).join('\n') }
  /** The mod's own folder on the disk, for updates that a session puts in place itself. */
  root = '/c/skills/lanterns'; mod?: Map<string, string>; fetched: string[] = []; onSwap = () => {}
  web = (_url: string): any => ({ ok: false, status: 404, text: '' })
  inMod(f: string) { return f.slice(this.root.length + 1) }
  modList(f: string) { const at = this.inMod(f) + '/'; const out = new Map<string, any>(); for (const k of this.mod!.keys()) if (k.startsWith(at)) { const [name, ...rest] = k.slice(at.length).split('/'); out.set(name!, { name, kind: rest.length ? 'dir' : 'file' }) } return [...out.values()] }
  scrolls: any[] = []; /** Answers a command a mod runs, where a test wants that. */ onRun?: (argv: string[]) => any; reloads = 0; /** The moment a reply is ended: a new version may be loaded in it. */ onAbort?: (p: any) => unknown; onReload = (_p: any) => {}; isStubborn = false; noArchive = ''; copied: string[] = []; archived: string[] = []; back: string[] = []; refusals = 0; reads = 0; page = 500; listsLeft = Infinity; unread = new Set<string>(); onRead = (_lid: string) => {}; onArchive = (_x: any) => {}
  noUnarchive = ''; listMs = 0; askMs = 0; revived: string[] = []; stops: string[] = []; oldOnes: any[] = []; isMute = false
  /** Tools of the app that only some tests need, and why the message box takes nothing. */
  more = (_a: any, _p: any): any => undefined; noBox = ''
  /** A session the app runs in which this mod is not loaded. */
  plain(id: string) {
    const w = this
    const p: any = { id, isPlain: true, file: [], lid: 'local_' + id, alive: true, requests: 0, prompts: [], turn: undefined, last: w.now, set: { model: 'claude-sonnet-5-6', effort: 'high' } }
    p.say = async (text: string) => { p.prompts.push(text); p.file.push({ type: 'user', timestamp: new Date(w.now).toISOString(), message: { role: 'user', content: text } }); if (p.turn) return; const t: any = {}; p.turn = t; while (!t.isAborted && p.alive) { p.requests++; await new Promise<void>(r => { const x = w.after(4000, r); t.stop = () => { x.dead = true; r() } }) } if (p.turn === t) p.turn = undefined }
    p.kill = () => { p.alive = false; p.turn = undefined }
    w.procs.set(id, p)
    return p
  }
  /** What archiving does in the app: the process ends and the session leaves the open list. */
  async archive(id: string, isHard = false) { const p = this.procs.get(id); if (!isHard && p.quit) await p.quit(); else p.kill(); p.isArchived = true; p.last = this.now }
  sets: any[] = []; models = ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5', 'claude-fable-5-2', 'haiku']; noSet = false; broken: string[] = []; dropNext = 0
  commands = ['handoff', 'handall', 'alloff']; files: string[] = []; saved = 3; started = 0; refusals = 0
  /** Remote Control is on in every session, as the app then reports it. */
  remote = false
}
