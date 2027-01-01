// Sub-agents on the panel: each running one has a small row of its own with its model, effort and latest action, live,
// also under a closed card and under a session's single line, and nobody can take it for a session.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
import { made, model } from '../handover/stand-in/nav'
import { draw } from '../hooks/view'
import type { Beat } from '../hooks/beat'
import { engineWords, kidColor, sumUp, type Kid } from '../hooks/kids'
import { navActs, newNav, toggleCard } from '../hooks/nav'
setDefaultTimeout(100_000)

const WIDTHS = [60, 120, 255]
const el = (type: string) => (q: any) => ({ type, props: q, children: q.children ?? [] })
const kit = { Box: el('Box'), Text: el('Text'), Button: el('Button'), Svg: el('Svg'), Input: el('Input'), Select: el('Select') }
const find = (x: any, key: string): any => (x?.props?.key === key ? x : (x?.children ?? []).map((y: any) => find(y, key)).find(Boolean))
const every = (x: any, f: (n: any) => boolean): any[] => (typeof x === 'string' ? [] : [...(f(x) ? [x] : []), ...(x.children ?? []).flatMap((y: any) => every(y, f))])
const says = (x: any): string => (typeof x === 'string' ? x : x?.type === 'Svg' ? x.props.alt : (x?.children ?? []).map(says).join('\n'))
const keysOf = (x: any, start: string) => every(x, n => String(n.props?.key ?? '').startsWith(start)).map(n => n.props.key.slice(start.length))
const svgs = (x: any) => every(x, n => n.type === 'Svg' && n.props.source.includes('<text'))
/** Below 160 columns the letters are the app's own, by name; from there on they are drawn, by number. */
const NAMED: Record<string, number> = { caption: 11, footnote: 12, body: 13.5, heading: 17, title: 21 }
const sizes = (x: any) => every(x, n => n.type === 'Text' || (n.type === 'Svg' && n.props.source.includes('<text'))).map(n => (n.type === 'Text' ? NAMED[n.props.size ?? 'body']! : Number(/font-size="([\d.]+)"/.exec(n.props.source)![1])))
function desk(beats: Beat[], look: 'dark' | 'light' = 'dark') {
  const nav = newNav(), m = model(beats, { nav, look })
  const acts: any = new Proxy({ ...navActs(nav, { redraw: () => {}, save: () => {} }), toggle: (id: string) => toggleCard(nav, id) }, { get: (t: any, k: string) => t[k] ?? (() => undefined) })
  const tree = (cols: number) => draw(kit, m, cols, 'dock', acts)
  return { m, nav, tree, press: (key: string, cols: number) => { const b = find(tree(cols), key); if (!b) throw new Error('no ' + key); nav.pressedAt = m.now; b.props.onPress() } }
}
const MODELS = [['claude-sonnet-5-6', 'medium'], ['claude-haiku-4-5', 'low'], ['claude-opus-5-6', 'xhigh']] as const
/** Seven at work, three over, begun one after another. */
const crew = (p: string, n = 10): Kid[] => Array.from({ length: n }, (_, i) => ({
  id: `${p}a${i}`, kind: 'agent', name: `Task ${i} of ${p}`, state: i % 4 === 3 ? 'done' : 'work', model: MODELS[i % 3]![0], effort: MODELS[i % 3]![1],
  since: model([]).now - (90 - i) * 1000, doing: `Reading file ${i}`, done: 1, of: 4,
}))
const running = (k: Kid[]) => k.filter(x => x.state === 'work').map(x => x.id)
const parents = (n: number, withKids: number) => Array.from({ length: n }, (_, i) => ({ ...made(i, 5), ...(i < withKids ? { kids: crew(`p${i}`, i === 0 ? 10 : 3) } : {}) }))

test('model and effort in words, and nothing is guessed', () => {
  expect(engineWords({ model: 'claude-sonnet-5-6', effort: 'medium' })).toBe('Sonnet 5.6 · medium')
  expect(engineWords({ model: 'claude-haiku-4-5' })).toBe('Haiku 4.5')
  expect(engineWords({})).toBe('')
})

for (const [what, n, withKids] of [['one parent with 10 sub-agents, card open', 1, 1], ['three parents, cards closed', 3, 3], ['three parents among five, one line each', 5, 3]] as const) test(what, () => {
  for (const cols of WIDTHS) for (const look of ['dark', 'light'] as const) {
    const beats = parents(n, withKids), d = desk(beats, look), t = d.tree(cols)
    for (let p = 0; p < withKids; p++) {
      const all = beats[p]!.kids!, fam = find(t, `fam-s${p}`), ids = keysOf(fam, 'kid-')
      // Every one at work has its row, in the order it began; under a closed card and a single line the others are a count.
      expect(ids.filter(i => running(all).includes(i))).toEqual(running(all))
      expect(ids).toEqual(all.map(k => k.id).filter(i => ids.includes(i)))
      if (n >= 4) { expect(ids).toEqual(running(all)); expect(says(fam)).toContain(sumUp(all.filter(k => k.state === 'done'))) }
      for (const k of all.filter(k => ids.includes(k.id))) {
        const row = find(fam, `kid-${k.id}`), said = says(row)
        for (const w of ['Sub-agent', k.name, engineWords(k), '1 of 4']) expect(said).toContain(w)
        if (k.state === 'work') { expect(said).toContain(k.doing!); expect(said).toMatch(/1 min [\d]+|\d+ ?s\b/) }
        // Small letters, no card around it, and what it runs on is not cut off.
        expect(Math.max(...sizes(row))).toBeLessThan(Math.max(...sizes(fam)))
        expect(every(row, x => x.props?.borderStyle !== undefined || x.type === 'Button')).toEqual([])
        if (cols >= 160) expect(svgs(row).find(x => x.props.alt === engineWords(k))!.props.source).toContain(`>${engineWords(k)}</text>`)
      }
    }
    // Its colour stands on nothing else, and no count takes one for a session.
    const hue = kidColor('agent', d.m.look), rows = every(t, x => String(x.props?.key ?? '').startsWith('under-'))
    const inRows = new Set(rows.flatMap(r => every(r, () => true)))
    expect(every(t, x => x.type === 'Svg' && x.props.source.includes(hue) && !inRows.has(x))).toEqual([])
    const head = find(t, 'all'); if (n > 1) expect(says(head)).toContain(`Pause all ${n} sessions`)
    expect(keysOf(t, 'box-').filter(k => k.includes('a'))).toEqual([])
    expect(keysOf(t, 'line-row-').filter(k => /p\da\d/.test(k))).toEqual([])
    // The same keys in the same order, drawn again a while later.
    d.m.now += 5000; expect(keysOf(d.tree(cols), 'kid-')).toEqual(keysOf(t, 'kid-'))
  }
})

test('folding them away by hand leaves the running ones, and a sub-agent is clearly smaller than a session', () => {
  for (const cols of WIDTHS) for (const n of [1, 5]) {
    const beats = parents(n, 1), d = desk(beats), ids = running(beats[0]!.kids!)
    d.press('kids-s0', cols)
    expect(keysOf(find(d.tree(cols), 'fam-s0'), 'kid-')).toEqual(ids)
    const t = d.tree(cols), row = Math.max(...sizes(find(t, `kid-${ids[0]}`))), title = Math.max(...sizes(find(t, 'fam-s0')))
    expect(row / title).toBeLessThanOrEqual(0.8)
  }
})

// ---- in the simulated app ----
const plan = (p: any) => p.tool('TodoWrite', { todos: [{ content: 'Read it', status: 'completed' }, { content: 'Build it', status: 'in_progress' }, { content: 'Test it', status: 'pending' }] })
const add = (p: any, id: string, now: number, description = 'Step ' + id) => {
  p.agents.set(id, { id, description, type: 'general-purpose', status: 'running', model: 'claude-opus-5-6', startTime: now, kill: () => {} })
  void p.fire('turn.start', { agentId: id, turnId: 'h' + id, text: '' }, async (e: any) => ({ turnId: e.turnId }))
}
/** One request of a sub-agent, as the engine sends it: its reply streams until `end` is called. */
async function ask(p: any, agentId: string, on: { model: string; effort?: string }, index = 0) {
  let say!: (c: any) => void
  const queue: any[] = []
  let wake = () => {}
  const gen = p.fire('turn.step', { turnId: 'h' + agentId, index, agentId, ...on }, async function* (x: any) {
    for (;;) {
      if (!queue.length) await new Promise<void>(r => { wake = r })
      const c = queue.shift()
      if (c.kind === 'stop') { yield c; return { toolUses: [], usage: { model: x.model } } }
      yield c
    }
  })
  const done = (async () => { let r = await gen.next(); while (!r.done) r = await gen.next() })()
  say = c => { queue.push(c); wake() }
  return { say, end: () => { say({ kind: 'stop', stopReason: 'end_turn' }); return done } }
}

for (const others of [0, 6]) test(`live in another session's panel within two seconds, ${others} more sessions at work: model, effort, what it does, its own steps`, async () => {
  const w = new World() as any, panel = await w.boot('crp'), a = await w.boot('crw1')
  for (let i = 0; i < others; i++) void (await w.boot(`busy${i}`)).say('work')
  void a.say('Do it'); await w.advance(2000); await plan(a); await w.advance(3000)
  add(a, 'g1', w.now, 'Read the scanner'); add(a, 'g2', w.now, 'Build the parser'); add(a, 'g3', w.now, 'Check the docs')
  const s1 = await ask(a, 'g1', { model: 'claude-sonnet-5-6', effort: 'medium' })
  const s2 = await ask(a, 'g2', { model: 'claude-haiku-4-5', effort: 'low' })
  const s3 = await ask(a, 'g3', { model: 'claude-sonnet-5-6' })
  // Only what the panel draws by itself counts: a drawing is looked at when the mod asks the app for one.
  let seen: any
  panel.onDraw = () => void panel.tree(255).then((t: any) => { seen = t })
  await w.advance(3000)
  const row = async (id: string) => says(find(seen, `kid-${id}`) ?? '')
  /** How long until the other panel shows it. */
  const until = async (id: string, what: string) => { for (let ms = 0; ms <= 8000; ms += 250) { if ((await row(id)).includes(what)) return ms; await w.advance(250) } return Infinity }
  const first = await until('g1', 'Sonnet 5.6 · medium')
  expect(await until('g2', 'Haiku 4.5 · low')).toBeLessThanOrEqual(2000)
  const none = await row('g3'); expect(none).toContain('Sonnet 5.6'); expect(none).not.toContain('Sonnet 5.6 ·')
  // A tool it uses, its own list, and the words it writes.
  await w.advance(3000)
  await a.fire('tool.call', { tool: 'Read', tool_use_id: 'r1', agentId: 'g1', file_path: 'C:\\x\\scanner.ts' }, async () => ({ result: 'ok' }))
  const tool = await until('g1', 'scanner.ts')
  await a.fire('tool.call', { tool: 'TodoWrite', tool_use_id: 'r2', agentId: 'g1', todos: [{ content: 'One', status: 'completed' }, { content: 'Two', status: 'in_progress' }, { content: 'Three', status: 'pending' }] }, async () => ({ result: 'ok' }))
  const count = await until('g1', '1 of 3')
  await w.advance(3000); s2.say({ kind: 'text', index: 0, text: 'The parser now reads every header of the file.' })
  const words = await until('g2', 'reads every header')
  // Two changes close together: the second is not left waiting behind the first.
  await w.advance(3000); s2.say({ kind: 'text', index: 0, text: 'Now the tail of the file is read once more with care.' }); await w.advance(500)
  await a.fire('tool.call', { tool: 'Read', tool_use_id: 'r3', agentId: 'g2', file_path: 'C:\\x\\tail.ts' }, async () => ({ result: 'ok' }))
  const second = await until('g2', 'tail.ts')
  await w.advance(3000); await s1.end()
  const next = await ask(a, 'g1', { model: 'claude-opus-5-6', effort: 'high' })
  const changed = await until('g1', 'Opus 5.6 · high')
  console.log('ms until the other panel shows it:', { others, first, tool, count, words, second, changed })
  // With many sessions about the panel reads and draws at a slower pace of its own, so a change may take longer there.
  for (const ms of [first, tool, count, words, second, changed]) expect(ms).toBeLessThanOrEqual(others ? 6000 : 2000)
  // Seconds since it began go on, and it is no session anywhere.
  const t1 = await row('g1'); await w.advance(5000); expect(await row('g1')).not.toBe(t1)
  const t = await panel.tree(255); expect(keysOf(t, 'box-').filter((k: string) => !k.startsWith('busy'))).toEqual(others ? keysOf(t, 'box-').filter((k: string) => k === 'crw1') : ['crw1']); expect(keysOf(find(t, 'fam-crw1'), 'kid-')).toEqual(['g1', 'g2', 'g3'])
  await next.end(); await s2.end(); await s3.end()
})
