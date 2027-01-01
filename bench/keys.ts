// Which buttons, fields and lists the desktop drawing has that the terminal's has not, by number of sessions and state.
import { easel } from '../hooks/relay'
import { newNav } from '../hooks/nav'
import { draw } from '../hooks/view'
import { terminalUi } from '../hooks/term'
import { model } from './drawn'
const acts = new Proxy({}, { get: () => () => undefined }) as any
export const keysOf = (tree: any, out: string[] = []): string[] => { if (tree?.t) { if (['Button', 'Input', 'Select'].includes(tree.t)) out.push(String(tree.p.key)); for (const x of tree.c ?? []) keysOf(x, out) } return out }
const FOLDS = /^(chap|up|dn|steps-all)-/
if (import.meta.main) for (const n of [1, 3, 5]) for (const open of [[], ['demo-1'], ['demo-1', 'demo-2', 'demo-3', 'demo-4', 'app:local_demo5']]) {
  const at = (isTerm: boolean) => { const nav = newNav(); for (const id of open) nav.cards.add(id); for (const k of ['box:queue', 'box:set']) nav.folds.set(k, true); const m = model(n, { nav }); m.beats[0].steps = m.beats[0].steps.map((s: any) => ({ ...s })); return keysOf(draw(isTerm ? terminalUi(easel().ui) : easel().ui, m, isTerm ? 85 : 200, 'dock', acts)) }
  const desk = at(false), term = at(true)
  console.log(`${n} sessions, ${open.length} open: desktop ${desk.length}, terminal ${term.length}, missing:`, desk.filter(k => !term.includes(k) && !FOLDS.test(k)).join(' ') || 'none')
  if (open.length === 0) console.log('   per session in terminal:', [...new Set(term.filter(k => k.includes('demo-4') || (n < 4 && k.includes('demo-1'))))].join(' '))
}
