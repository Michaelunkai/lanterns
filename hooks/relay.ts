// A panel for a session that cannot load the newest version yet. Claude Code loads changed code of a mod only once a
// reply has ended, so a session in a long reply runs the version it began with. Its panel need not: a session that
// already runs the newest version draws it and leaves the drawing in the store as plain data. The older one shows
// that, and hands each press back. No code travels, only what stands on the panel. Plain functions.
export type Node = string | { t: string; p: Record<string, unknown>; f?: string[]; c?: Node[] }
/** What the older session asks for: its newest look at the panel, and what you opened in it. */
export type Wish = { at: number; ver: string; cols: number; place: string; open: string; opens?: string[]; lid?: string; /** It is shown in a terminal. */ isTerm?: boolean }
export type Face = { at: number; ver: string; by: string; tree: Node }
/** A press on a relayed panel, by the key of the element, on its way to the session that drew it. */
export type Touch = { at: number; key: string; f: string; args: unknown[] }

export const wishKey = (sid: string) => 'fq:' + sid
export const faceKey = (sid: string) => 'fa:' + sid
export const touchKey = (sid: string, n: number) => `ft:${sid}:${String(n).padStart(4, '0')}`
/** Not asked for in this long: nobody looks at that panel any more. */
export const LOOKED = 6000
/** A drawing older than this is not shown: its painter has gone. */
export const FRESH = 9000
const KINDS = ['Box', 'Text', 'Button', 'Svg', 'Input', 'Select'] as const

/** Elements as plain data, with their presses kept aside by key. */
export function easel(): { ui: Record<string, (p: any) => Node>; on: Map<string, (...a: any[]) => unknown> } {
  const on = new Map<string, (...a: any[]) => unknown>()
  const ui: Record<string, (p: any) => Node> = {}
  for (const t of KINDS) ui[t] = ({ children, ...p }: any) => {
    const f = Object.keys(p).filter(k => typeof p[k] === 'function')
    for (const k of f) { on.set(`${p.key}|${k}`, p[k]); delete p[k] }
    for (const k of Object.keys(p)) if (p[k] === undefined) delete p[k]
    const c = children === undefined ? undefined : (Array.isArray(children) ? children : [children]).filter((x: unknown) => x !== undefined && x !== null && x !== false).map((x: unknown) => (typeof x === 'object' ? x : String(x))) as Node[]
    return { t, p, ...(f.length ? { f } : {}), ...(c ? { c } : {}) }
  }
  return { ui, on }
}
/** The drawing as elements of the session that shows it. Anything it does not know is left out. */
export function hang(n: Node, ui: any, touch: (key: string, f: string, args: unknown[]) => unknown): any {
  if (typeof n === 'string') return n
  if (!(KINDS as readonly string[]).includes(n.t) || typeof ui[n.t] !== 'function') return undefined
  const p: Record<string, unknown> = { ...n.p }
  // The event that comes with a press belongs to the app and is not passed on.
  for (const f of n.f ?? []) p[f] = (...a: unknown[]) => touch(String(n.p.key), f, a.filter(x => typeof x === 'string').slice(0, 1))
  if (n.c) p.children = n.c.map(x => hang(x, ui, touch)).filter(x => x !== undefined)
  return ui[n.t](p)
}
/** These act on the very session they are pressed in, or on its app window, so they are never handed on. */
export const isOwn = (key: string) => /^(all-|check$|copy-|go-|look-now$)/.test(key)
