// Draws the mod's own tree as a web page. Box and Text follow the documented props;
// exact spacing and type sizes in the desktop app are its own.
import { writeFileSync } from 'node:fs'
import { mock, test } from './testing'
const SP: any = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 }
const FS: any = { caption: 11, footnote: 12, body: 13.5, heading: 17, title: 21 }
const sp = (v: any) => (typeof v === 'number' ? v * 8 : SP[v] ?? 0) + 'px'
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;')
export function html(n: any): string {
  if (typeof n === 'string') return esc(n)
  const p = n.props
  const kids = (n.children ?? []).map(html).join('')
  if (n.type === 'Text') {
    const cut = p.wrap && p.wrap !== 'wrap' ? 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;' : p.maxLines ? `display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:${p.maxLines};overflow:hidden;` : ''
    return `<div style="${cut}min-width:0;color:${p.color};font-size:${FS[p.size ?? 'body']}px;line-height:1.42;font-weight:${({ medium: 500, semibold: 600, bold: 700 } as any)[p.weight] ?? 400};${p.tabular ? 'font-variant-numeric:tabular-nums;' : ''}">${kids}</div>`
  }
  if (n.type === 'Svg') return `<img alt="${esc(p.alt).replace(/"/g, '')}" style="max-width:100%;display:block;flex-shrink:0;${p.width ? `width:${p.width}px;height:${p.height}px` : 'height:auto;min-width:0;flex-shrink:1'}" src="data:image/svg+xml,${encodeURIComponent(p.source)}">`
  if (n.type === 'Button') return `<div>${kids || esc(p.label)}</div>`
  if (n.type === 'Input') return `<div style="border:1px solid #8886;border-radius:8px;padding:7px 10px;font-size:12px;color:#8A91AE;display:flex;justify-content:space-between;${p.rows ? `min-height:${p.rows * 17}px;` : ''}"><span>${p.label ? esc(p.label) + ' ' : ''}${esc(p.placeholder)}</span><b>${esc(p.submitLabel)}</b></div>`
  if (n.type === 'Select') { const o = p.options.find((x: any) => x.value === p.value); return `<div style="border:1px solid #8886;border-radius:8px;padding:5px 9px;font-size:12px;color:#8A91AE;display:flex;gap:6px;align-items:center;min-width:0"><span>${esc(p.label ?? '')}</span><b style="flex:1;font-weight:600;color:${process.env.LOOK === 'light' ? '#1B1E2C' : '#F3F4FB'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(o?.label ?? '?')}</b><span>⌄</span></div>` }
  const st: string[] = ['display:flex', 'box-sizing:border-box', `flex-direction:${p.flexDirection ?? 'row'}`]
  const css: any = { alignItems: 'align-items', justifyContent: 'justify-content', flexGrow: 'flex-grow', flexShrink: 'flex-shrink', flexWrap: 'flex-wrap', minWidth: 'min-width' }
  for (const k in css) if (p[k] !== undefined) st.push(`${css[k]}:${p[k]}`)
  for (const [k, c] of [['columnGap', 'column-gap'], ['rowGap', 'row-gap'], ['padding', 'padding'], ['marginTop', 'margin-top']] as const) if (p[k] !== undefined) st.push(`${c}:${sp(p[k])}`)
  if (p.paddingX !== undefined) st.push(`padding-left:${sp(p.paddingX)};padding-right:${sp(p.paddingX)}`)
  if (p.paddingY !== undefined) st.push(`padding-top:${sp(p.paddingY)};padding-bottom:${sp(p.paddingY)}`)
  if (p.paddingTop !== undefined) st.push(`padding-top:${sp(p.paddingTop)}`)
  if (p.width !== undefined) st.push(`width:${typeof p.width === 'number' ? p.width * 8 + 'px' : p.width}`)
  if (p.backgroundColor) st.push(`background:${p.backgroundColor}`)
  if (p.borderStyle) st.push(`border:1px solid ${p.borderColor};border-radius:${p.paddingY === 'xs' ? 999 : 12}px`)
  return `<div style="${st.join(';')}">${kids}</div>`
}
test('picture', async ($: any, on: any) => {
  const saved = new Map<string, any>([['look', process.env.LOOK ?? 'dark']])
  const clock = mock.clock(on, new Date('2026-12-31T14:12:00').getTime())
  on('store.get', (_: any, e: any) => ({ value: e.isVersioned ? { value: saved.get(e.key), version: 0 } : saved.get(e.key) }))
  on('store.set', (_: any, e: any) => (saved.set(e.key, e.value), { value: { isSet: true } }))
  on('store.keys', () => ({ value: [...saved.keys()] }))
  for (const [k, v] of Object.entries({ 'session.id': 'x', 'session.cwd': 'C:\\a\\demo', 'session.info': { platform: 'windows' }, 'command.register': {}, 'ui.open': {}, 'ui.panes': [] })) on(k, () => ({ value: v }))
  on('session.start', (_: any, e: any) => e)
  const isMix = process.env.KIND === 'mix'
  if (isMix) {
    // The real path: records in the store, the app's list, and three sessions that must not appear.
    const { demoBeats, demoLearned } = await import(process.env.MOD + '/hooks/demo.ts')
    const now = new Date('2026-12-31T14:12:00').getTime()
    const all = demoBeats(now, now - 30_000, new Set(['demo-3']))
    for (const b of all.slice(0, 4)) saved.set('s:' + b.id, b)
    saved.set('p:demo-3', { want: 'pause', at: now - 60_000 })
    saved.set('s:arch', { ...all[0], id: 'arch', lid: 'local_arch', title: 'ARCHIVED ONE' })
    saved.set('s:fin', { ...all[0], id: 'fin', lid: 'local_fin', title: 'FINISHED ONE', state: 'done', helpers: 0 })
    saved.set('s:old', { ...all[1], id: 'old', lid: 'local_old', title: 'OLD ONE', ver: undefined, state: 'rest', at: now - 9e6, isCut: true })
    const { timePlan, firstFigure } = await import(process.env.MOD + '/hooks/demand.ts')
    const l = demoLearned(), at = now - 5000
    const put = (id: string, b: any, text: string, names: string[] | undefined, state: string) => saved.set('a:' + id, { v: 2, id, sid: b.id, lid: b.lid, title: b.title, text, at, state, since: at, by: 'other', ms: firstFigure(text, l), plan: names ? 'done' : 'planning', ...(names ? { steps: timePlan(names, b.steps, b.ms, l), plannedAt: at + 2000 } : {}) })
    put('pic1', all[0], 'Also let people search by ingredient', ['Read how ingredients are stored', 'Add ingredients to the search index', 'Test ten ingredient searches'], 'waiting')
    put('pic2', all[3], 'Send a mail when a restore fails', undefined, 'waiting')
    saved.set('learned', demoLearned()); saved.set('history2', { at: now, isDone: true })
    const row = (n: number, title: string, state: string) => ({ sessionId: 'local_demo' + n, title, cwd: 'C:\\a\\blog', isArchived: false, isRunning: state === 'working', state, lastActivityAt: new Date(now - 4000).toISOString() })
    const rows = [row(1, all[0].title, 'working'), row(2, all[1].title, 'needs_input'), row(3, all[2].title, 'idle'), row(4, all[3].title, 'working'), row(5, 'Blog: dark theme', 'working'), { ...row(9, 'FINISHED ONE', 'idle'), sessionId: 'local_fin' }]
    on('tool.call', (_: any, e: any) => ({ result: [{ type: 'text', text: e.tool.endsWith('list_sessions') ? JSON.stringify(rows) : e.session_id === 'self' ? '{"sessionId":"local_me","title":"me"}' : JSON.stringify(e.session_id === 'local_demo5' ? { sessionId: e.session_id, isArchived: false, model: 'claude-haiku-5-5', effort: 'low' } : { sessionId: e.session_id, isArchived: true }) }] }))
    on('fs.exists', () => ({ value: false })); on('env.get', () => ({ value: undefined })); on('env.set', () => ({ value: undefined }))
  }
  await $.session.start({ cwd: '' })
  if (isMix) await clock.advance(9000)
  if (process.env.KIND !== 'empty' && !isMix) await $.command.run({ command: 'lanterns', args: 'demo' })
  const cols = Number(process.env.COLS ?? 62)
  const ui = await $.ui.mount({ component: 'Pane', requestId: 'lanterns', surface: 'desktop', props: { bodyColumns: cols, placement: process.env.PLACE ?? 'dock' } })
  if (isMix) { await ui.drawn(); await clock.advance(6000) }
  if (process.env.OPEN) await ui.press({ key: process.env.OPEN })
  const tree = await ui.drawn()
  writeFileSync(process.env.OUT!, `<!doctype html><meta charset=utf8><body style="margin:0;font-family:'Segoe UI',Inter,sans-serif;width:${cols * 8}px">${html(tree)}`)
})
