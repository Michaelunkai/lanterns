// A small stand-in for `claude-code/testing`, because hooks modules are switched off by policy here.
// It loads the mod's own register() and calls its handlers in plain JavaScript.
import { test as bunTest, expect } from 'bun:test'
export { expect }
type H = { ev: string; m?: any; fn: any }
const timers: any = { list: [], now: 0 }
export const mock = {
  clock(on: any, start: number) {
    const st = { now: start, list: [] as any[] }
    timers.cur = st
    return { async advance(ms: number) { const end = st.now + ms; for (;;) { const n = st.list.filter(t => t.at <= end).sort((a, b) => a.at - b.at)[0]; if (!n) break; st.now = Math.max(st.now, n.at); if (n.every) n.at += n.every; else st.list.splice(st.list.indexOf(n), 1); await n.fn(); await new Promise(r => setImmediate(r)) } st.now = end } }
  },
}
const PROPS: Record<string, string[]> = {
  Box: 'key hover position top left right bottom anchor flexDirection flexGrow flexShrink flexWrap alignItems alignSelf justifyContent gap columnGap rowGap width height minWidth minHeight margin marginX marginY marginTop marginBottom marginLeft marginRight padding paddingX paddingY paddingTop paddingBottom paddingLeft paddingRight borderStyle borderColor borderDimColor backgroundColor overflow overflowX overflowY display children'.split(' '),
  Text: 'key hover color backgroundColor dimColor size weight mono tabular bold italic underline strikethrough inverse dir wrap maxLines children'.split(' '),
  Button: 'key label hotkey action plain dimColor variant role onPress autoFocus hover children'.split(' '),
  Svg: 'key source alt width height isInteractive'.split(' '),
  Select: 'key label options value autoFocus onSelect'.split(' '),
  Input: 'key label placeholder value submitLabel onSubmit onChange rows autoFocus'.split(' '),
}
function elements(surface: string) {
  const make = (type: string) => (p: any) => {
    for (const k of Object.keys(p)) if (!PROPS[type]!.includes(k)) throw new Error(`${type} prop "${k}" is not allowed`)
    for (const c of p.children ?? []) if (type === 'Text' ? typeof c !== 'string' : !c || (typeof c !== 'object' && type !== 'Button')) throw new Error(`${type}: bad child ${String(c)}`)
    if (type === 'Svg' && (p.source.length > 131072 || typeof p.alt !== 'string')) throw new Error('Svg')
    if (type === 'Svg' && /NaN|undefined|Infinity/.test(p.source)) throw new Error('Svg holds a bad number: ' + p.source.match(/.{40}(NaN|undefined|Infinity)/)?.[0])
    return { type, props: p, children: p.children ?? [] }
  }
  return Object.fromEntries((surface === 'terminal' ? ['Box', 'Text', 'Button', 'Input', 'Select'] : ['Box', 'Text', 'Button', 'Input', 'Select', 'Svg']).map(t => [t, make(t)]))
}
let copy = 0
export function test(name: string, fn: (t: any, on: any) => Promise<void>) {
  bunTest(name, async () => {
    const mod = await import(process.env.MOD + '/hooks/register.ts?' + ++copy)
    const hooks: H[] = []
    const stubs: Record<string, any> = {}
    const reg = (ev: string, m: any, f?: any) => { hooks.push({ ev, m: f ? m : undefined, fn: f ?? m }); return { catch: () => undefined } }
    mod.register(reg, {})
    const on = (ev: string, f: any) => { stubs[ev] = f }
    const call = async (ev: string, e: any) => { const s = stubs[ev]; if (!s) throw new Error('no implementation for ' + ev); const r = await s($, e); return r?.value !== undefined || (r && 'value' in r) ? r.value : r }
    const $: any = {
      clock: {
        now: async () => timers.cur.now,
        every: (ms: number, fn: any) => { const t = { at: timers.cur.now + ms, every: ms, fn }; timers.cur.list.push(t); return { cancel: () => timers.cur.list.splice(timers.cur.list.indexOf(t), 1) } },
        after: (ms: number, fn: any) => { const t = { at: timers.cur.now + ms, fn }; timers.cur.list.push(t); return { cancel: () => 0 } },
      },
      store: { get: (key: string, o?: any) => call('store.get', { key, ...o }), set: (key: string, value: any, o?: any) => call('store.set', { key, value, ...o }), delete: (key: string) => call('store.delete', { key }), keys: () => call('store.keys', {}) },
      session: Object.fromEntries(['id', 'cwd', 'info', 'usage'].map(k => [k, () => call('session.' + k, {})])),
      command: { register: (x: any) => call('command.register', x) },
      fs: Object.fromEntries(['exists', 'list', 'read', 'stat'].map(k => [k, (path: string) => call('fs.' + k, { path })])),
      env: { get: (name: string) => call('env.get', { name }), set: (name: string, value: string) => call('env.set', { name, value }) },
      process: { run: (argv: any, o: any) => call('process.run', { argv, ...o }) },
      tool: { call: (a: any) => call('tool.call', a) },
      plugin: { root: '/plugin' },
      ui: { open: (p: any) => call('ui.open', p), toast: (text: string) => void call('ui.toast', { text }), panes: () => call('ui.panes', {}), log: (t: string) => { if (process.env.LOUD) console.log(t) }, invalidate: () => undefined, resolve: (e: any) => elements(e.surface) },
    }
    const fire = async (ev: string, e: any) => {
      const chain = hooks.filter(h => h.ev === ev && Object.entries(h.m ?? {}).every(([k, v]) => e[k] === v))
      const run = async (i: number, x: any): Promise<any> => (i < chain.length ? chain[i]!.fn($, x, (y: any) => run(i + 1, y)) : call(ev, x))
      return run(0, e)
    }
    const t: any = { session: {}, turn: {}, tool: { call: (e: any) => fire('tool.call', e) }, command: { run: (e: any) => fire('command.run', e) }, check: (e: any) => fire('tool.check', e) }
    for (const [n, m] of [['session', 'start'], ['session', 'attach'], ['session', 'end'], ['turn', 'start'], ['turn', 'complete']]) t[n!][m!] = (e: any) => fire(`${n}.${m}`, e)
    t.ui = {
      mount: async (e: any) => {
        const drawn = () => fire('ui.render', e)
        const find = (n: any, key: string): any => { if (!n || typeof n !== 'object') return; if (n.props?.key === key) return n; for (const c of n.children ?? []) { const f = find(c, key); if (f) return f } }
        const at = async (key: string) => { const f = find(await drawn(), key); if (!f) throw new Error('no element ' + key); return f }
        const settle = () => new Promise(r => setTimeout(r, 5))
        await drawn()
        return { drawn, press: async ({ key }: any) => { await (await at(key)).props.onPress(); await settle() }, input: async ({ key, text }: any) => { await (await at(key)).props.onSubmit(text); await settle() }, select: async ({ key, value }: any) => { await (await at(key)).props.onSelect(value); await settle() }, unmount: async () => undefined }
      },
    }
    await fn(t, on)
  })
}
