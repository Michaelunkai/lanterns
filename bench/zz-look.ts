import { World } from './world'
import { writeFileSync } from 'node:fs'
const OUT = 'F:/study/lanterns-team/tools/look/trees/'
const clean = (x: any): any => { if (typeof x === 'string') return x; if (x == null || x === false) return null; const { children: _c, onPress, onSubmit, onInput, onSelect, ...props } = x.props ?? {}; const r: any = { type: x.type, props, children: (x.children ?? []).map(clean).filter((y: any) => y !== null) }; if (onPress || onSubmit || onSelect) r.press = { plugin: 'lanterns', handle: 'h-' + props.key }; return r }
const NAMES = ['Recipe site: faster search', 'Weather app: installer and updates', 'Photo album: smart covers', 'Router firmware backup and a full restore test on the spare one', 'Invoice export', 'Game library sync', 'Phone widget for tasks', 'Disk cleanup report', 'Mail rules tidy-up', 'Video subtitles', 'Budget sheet import', 'Home server monitor']
const todos = (n: number, done: number) => Array.from({ length: n }, (_, i) => ({ content: `Step number ${i + 1} of the plan${i % 3 ? '' : ', with some more words that say what it is about'}`, status: i < done ? 'completed' : i === done ? 'in_progress' : 'pending' }))
const Q = { questions: [{ question: 'Which certificate should sign the installer?', header: 'Sign', multiSelect: false, options: [{ label: 'The company one', description: 'kept on the build server' }, { label: 'A new one', description: 'made today, valid for a year' }] }] }
type Case = { n: number; steps?: number; open?: boolean; crew?: boolean; perm?: boolean; quest?: boolean; light?: boolean; menu?: string }
export async function dump(tag: string, k: Case, widths: number[]) {
  const w = new World() as any; w.stepMs = 7000
  if (k.light) w.store.set('look', { v: 'light', n: 1 })
  const panel = await w.boot('panel'); const p: any[] = []
  for (let i = 0; i < k.n; i++) { const id = 's' + i; p[i] = await w.boot(id); p[i].title = NAMES[i % NAMES.length]! + (i >= NAMES.length ? ' ' + (i + 1) : ''); void p[i].say(NAMES[i % NAMES.length]! + (i >= NAMES.length ? ' ' + (i + 1) : '')); await w.advance(200) }
  for (let i = 0; i < k.n; i++) { const of = i === 0 ? k.steps ?? 5 : 3 + (i * 7) % 11; await p[i].tool('TodoWrite', { todos: todos(of, Math.min(of - 1, i === 0 ? Math.floor(of / 3) : i % 4)) }) }
  p[0].saying = 'I read the log of the app first and then the part that draws the list, because the fault shows only there. The next thing is a test that holds the height.'
  void p[0].tool('Bash', { command: 'bun test ./bench/scroll.sim.ts --timeout 90000' }).catch(() => 0)
  if (k.crew) { for (let i = 0; i < 5; i++) p[0].helper('k' + i); for (let i = 0; i < 3; i++) await p[0].shell('j' + i, ['cargo run --bin full', 'npm run dev', 'python watch.py --all'][i]!) }
  await w.advance(20_000)
  if (k.open) await panel.press('card-s0').catch((e: any) => console.log(String(e)))
  if (k.perm) void p[Math.min(1, k.n - 1)].asks('Bash', { command: 'git push origin main --force-with-lease' }, [])
  if (k.quest) void p[Math.min(2, k.n - 1)].asks('AskUserQuestion', Q)
  await w.advance(8000)
  if (k.menu) { await panel.tree(200); await panel.press('dd-' + k.menu).catch((e: any) => console.log(String(e))); await w.advance(500) }
  for (const cols of widths) { await panel.tree(cols); await w.advance(2000); writeFileSync(`${OUT}${tag}-${cols}.json`, JSON.stringify(clean(await panel.tree(cols)))) }
}
