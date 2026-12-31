// Pictures of the panel with any number of made-up sessions, steps and helpers. It calls the drawing itself:
import { movesNow, newMoves } from '../../hooks/moverun'
//   bun handover/stand-in/nav.ts <out folder> <name:columns:sessions:steps[:open|kids|family|look=light|find=x|fold]...> ...
// Each picture is written as HTML and then as PNG with the installed Chrome (playwright from the global folder).
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
import { draw, type Model } from '../../hooks/view'
import { newNav } from '../../hooks/nav'
import type { Beat } from '../../hooks/beat'
import type { Kid } from '../../hooks/kids'
import { demoLearned } from '../../hooks/demo'
import { nextList } from '../../hooks/due'
import { estimate, type Step } from '../../hooks/estimate'
import { percentOf } from '../../hooks/percent'
import { offer } from '../../hooks/models'

const SP: any = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 }, FS: any = { caption: 11, footnote: 12, body: 13.5, heading: 17, title: 21 }
const sp = (v: any) => (typeof v === 'number' ? v * 8 : SP[v] ?? 0) + 'px'
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const size = (v: any) => (typeof v === 'number' ? v * 8 + 'px' : v)
export function html(n: any): string {
  if (typeof n === 'string') return esc(n)
  const p = n.props, kids = (n.children ?? []).map(html).join('')
  if (n.type === 'Text') {
    const cut = p.wrap && p.wrap !== 'wrap' ? 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;' : p.maxLines ? `display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:${p.maxLines};overflow:hidden;` : 'overflow-wrap:anywhere;'
    return `<div style="${cut}min-width:0;color:${p.color};font-size:${FS[p.size ?? 'body']}px;line-height:1.42;font-weight:${({ medium: 500, semibold: 600, bold: 700 } as any)[p.weight] ?? 400};${p.tabular ? 'font-variant-numeric:tabular-nums;' : ''}">${kids}</div>`
  }
  if (n.type === 'Svg') return `<img alt="${esc(p.alt).replace(/"/g, '')}" style="max-width:100%;display:block;flex-shrink:0;${p.width ? `width:${p.width}px;height:${p.height}px` : 'height:auto;min-width:0;flex-shrink:1'}" src="data:image/svg+xml,${encodeURIComponent(p.source)}">`
  if (n.type === 'Button') return `<div style="min-width:0">${kids || esc(p.label)}</div>`
  if (n.type === 'Input') return `<div style="border:1px solid #8886;border-radius:8px;padding:7px 10px;font-size:13px;color:#8A91AE;display:flex;justify-content:space-between;${p.rows ? `min-height:${p.rows * 17}px;` : ''}"><span>${p.label ? esc(p.label) + ' ' : ''}${esc(p.placeholder)}</span><b>${esc(p.submitLabel)}</b></div>`
  if (p.display === 'none' && !process.env.HOVER) return ''
  const st = ['display:flex', 'box-sizing:border-box', `flex-direction:${p.flexDirection ?? 'row'}`]
  const css: any = { alignItems: 'align-items', justifyContent: 'justify-content', flexGrow: 'flex-grow', flexShrink: 'flex-shrink', flexWrap: 'flex-wrap', position: 'position' }
  for (const k in css) if (p[k] !== undefined) st.push(`${css[k]}:${p[k]}`)
  for (const k of ['top', 'left', 'right', 'bottom']) if (p[k] !== undefined) st.push(`${k}:${p[k] * (k === 'top' || k === 'bottom' ? 18 : 8)}px`)
  if (p.minWidth !== undefined) st.push(`min-width:${size(p.minWidth)}`)
  for (const [k, c] of [['columnGap', 'column-gap'], ['rowGap', 'row-gap'], ['padding', 'padding'], ['marginTop', 'margin-top']] as const) if (p[k] !== undefined) st.push(`${c}:${sp(p[k])}`)
  if (p.paddingX !== undefined) st.push(`padding-left:${sp(p.paddingX)};padding-right:${sp(p.paddingX)}`)
  if (p.paddingY !== undefined) st.push(`padding-top:${sp(p.paddingY)};padding-bottom:${sp(p.paddingY)}`)
  if (p.paddingTop !== undefined) st.push(`padding-top:${sp(p.paddingTop)}`)
  if (p.paddingLeft !== undefined) st.push(`padding-left:${sp(p.paddingLeft)}`)
  if (p.width !== undefined) st.push(`width:${size(p.width)}`)
  if (p.backgroundColor) st.push(`background:${p.backgroundColor}`)
  if (p.borderStyle) st.push(`border:1px solid ${p.borderColor};border-radius:${p.paddingY === 'xs' && p.justifyContent ? 999 : 12}px`)
  return `<div style="${st.join(';')}">${kids}</div>`
}
const el = (type: string) => (q: any) => ({ type, props: q, children: q.children ?? [] })
export const kit = { Box: el('Box'), Text: el('Text'), Button: el('Button'), Svg: el('Svg'), Input: el('Input'), Select: el('Select') }

export const NOW = new Date('2026-12-31T14:12:00').getTime(), MIN = 60_000
const TITLES = ['Recipe site: faster search', 'Weather app: installer and updates', 'Photo album: smart covers', 'Backup script: restore test', 'Blog', 'Garden planner: watering reminders that follow the forecast for the next ten days', 'Music player', 'Budget sheet: yearly report', 'Chess clock', 'Language cards: spaced review', 'Home map', 'Bus times widget', 'Podcast cutter: remove silence', 'Star charts']
const HEADS = ['READ', 'BUILD', 'LOOK', 'FIX', 'TEST', 'DOCS', 'PROOF', 'SHIP'], WORDS = ['open the settings file and note every value it holds', 'cut the long function into three small ones', 'draw the new icons in both sizes', 'mend the retry after a lost connection', 'run the whole test set twice', 'write down how it works', 'measure how long a press takes', 'pack the files and check the sums']
export function stepList(n: number, at: number): Step[] {
  return Array.from({ length: n }, (_, i): Step => ({ id: i + 1, text: `${n >= 12 ? HEADS[Math.floor((i * HEADS.length) / n)] + ': ' : ''}${WORDS[i % WORDS.length]!.replace(/^./, x => (n >= 12 ? x : x.toUpperCase()))}`, status: i < at ? 'done' : i === at ? 'now' : 'todo', ...(i <= at ? { a: i * 2 * MIN } : {}), ...(i < at ? { b: (i + 1) * 2 * MIN } : {}) }))
}
const learned = demoLearned()
export function made(i: number, n: number, more: Partial<Beat> = {}): Beat {
  const at = n === 0 ? 0 : Math.floor(n * (0.15 + ((i * 37) % 70) / 100)), steps = stepList(n, at), ms = at * 2 * MIN + 50_000
  const state = more.state ?? (['work', 'work', 'work', 'ask', 'work', 'rest', 'hold', 'work'] as const)[i % 8]!
  return {
    v: 1, ver: 3, app: '0.12.7@0', id: 's' + i, lid: 'local_' + i, title: TITLES[i % TITLES.length]! + (i >= TITLES.length ? ` ${Math.floor(i / TITLES.length) + 1}` : ''), folder: 'demo', model: ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5'][i % 3], effort: 'high',
    state, at: NOW, moved: NOW - 3000, startedAt: NOW - (90 - i) * MIN, ms, turn: 0, steps, first: n, helpers: 0, ctx: 20 + (i * 7) % 60,
    due: n ? nextList(undefined, [], steps, estimate(steps, ms, learned), ms) : undefined,
    says: [['The first part is done and it works.', 6], ['I found the slow part: every search reads all recipes again.', 4], ['Recent results are now kept ready, so a repeated search answers at once. Next I run the whole test set and compare the times with the ones from this morning.', 1]].map(([text, m]) => ({ at: NOW - (m as number) * MIN, text: text as string })),
    ...(state === 'work' ? { doing: { what: ['Running npm test', 'Editing cover-picker.ts', 'Reading manifest.json'][i % 3]!, since: NOW - 9000 } } : {}),
    ...(state === 'ask' ? { ask: 'Asks: which certificate should sign the installer?' } : {}),
    ...(state === 'rest' ? { jobs: ['npm run test:long -- --all'] } : {}),
    ...(state === 'hold' ? { hold: { at: NOW - 5 * MIN, isStopped: true, isMidway: true, jobs: [], held: 0 } } : {}),
    ...more,
  } as Beat
}
const JOBS = ['Panel layout', 'Live limits', 'Queue order', 'Estimates from history', 'Icons', 'Test world', 'Scroll jump', 'Names', 'Store traffic', 'Release check']
export const agents = (n: number): Kid[] => Array.from({ length: n }, (_, i): Kid => ({ id: 'ag' + i, kind: 'agent', name: `Helper ${i + 1}: ${JOBS[i % 10]!.toLowerCase()}`, state: i === 4 ? 'failed' : i % 4 === 3 ? 'done' : 'work', model: i % 2 ? 'claude-sonnet-5-6' : 'claude-opus-5-6', since: NOW - (i * 3 + 2) * MIN, doing: i % 4 === 3 ? 'Finished: 12 tests pass' : ['Editing groups.ts', 'Running bun test ./bench/nav.sim.ts', 'Reading the design notes'][i % 3], ...(i % 3 === 0 ? { done: 3 + (i % 7), of: 12 } : i % 3 === 1 ? { pct: 0.2 + i * 0.07 } : {}) }))
export const model = (beats: Beat[], more: Partial<Model> = {}): Model => ({
  moves: movesNow(newMoves(), beats, NOW),
  now: NOW, beats, orders: new Map(), asks: new Map(), armed: '', learned, limits: [{ kind: 'five_hour', pct: 38, resets: NOW + 7_500_000, at: NOW }, { kind: 'seven_day', pct: 26, resets: NOW + 260_000_000, at: NOW }],
  needs: new Map(beats.filter(b => b.state === 'ask').map(b => [b.id, [{ id: 'n' + b.id, sid: b.id, use: 'u', kind: 'question', head: 'It asks', body: '', at: NOW, questions: [{ q: 'Which certificate should sign the installer?', isMany: false, options: [{ label: 'The new one', note: 'Valid for two years' }, { label: 'The old one', note: 'Runs out in March' }] }] } as any]])),
  sent: new Set(), picks: new Map(), archiving: new Set(), idle: 6, demands: new Map(), unsaved: [], version: '0.12.7', newer: '', isUpdating: true, news: '', broken: [], lost: [], choices: () => offer([], ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5'], []), levels: () => ['low', 'medium', 'high'],
  isFine: true, look: 'dark', open: '', self: 's0', isDemo: false, canOpen: true, keeping: { isOn: true }, revivals: new Map(), nav: newNav(), ...more,
})
export const noActs: any = new Proxy({}, { get: () => () => undefined })

if (import.meta.main) {
  const [out, ...jobs] = process.argv.slice(2)
  mkdirSync(out!, { recursive: true })
  const root = execSync('npm root -g').toString().trim()
  const { chromium } = createRequire(root + '/x.js')('playwright')
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  for (const job of jobs) {
    const [name, cols, n, steps, ...rest] = job.split(':'), nav = newNav(), look = rest.includes('light') ? 'light' as const : 'dark' as const
    let beats = Array.from({ length: Number(n) }, (_, i) => made(i, Number(steps) || (i % 5 === 4 ? 0 : 5 + (i * 13) % 60)))
    if (rest.includes('kids')) beats[0] = { ...beats[0]!, kids: agents(10) }
    if (rest.includes('family')) {
      beats = beats.map((b, i) => (i >= 3 && i < 9 ? { ...b, parent: `local_${i % 3}` } : b))
      beats[0] = { ...beats[0]!, kids: agents(3) }
      beats[1] = { ...beats[1]!, jobs: ['npm run test:long'] }
    }
    for (const r of rest) { if (r === 'open') nav.cards.add(beats[Math.min(2, beats.length - 1)]!.id); if (/^open=/.test(r)) nav.cards.add(r.slice(5)); if (/^find=/.test(r)) nav.find = r.slice(5); if (/^view=/.test(r)) for (const b of beats) nav.views.set(b.id, r.slice(5) as any); if (/^fold=/.test(r)) nav.folds.set(r.slice(5).replace('-', ':'), false); if (/^show=/.test(r)) nav.folds.set(r.slice(5).replace('-', ':'), true) }
    const runs = rest.includes('family') ? [{ id: 'r1', under: 's1', name: 'Sum up the test log', state: 'work' as const, at: NOW, since: NOW - 40_000, doing: 'Reading the log' }] : []
    // Each picture begins without the figures of the one before.
    for (const b of beats) percentOf({ ...b, state: 'done' }, undefined, undefined, NOW)
    const tree = draw(kit, model(beats, { look, nav, runs }), Number(cols), 'dock', noActs)
    const file = `${out}/${name}.html`
    writeFileSync(file, `<!doctype html><meta charset=utf8><body style="margin:0;font-family:'Segoe UI',Inter,sans-serif;width:${Number(cols) * 8}px">${html(tree)}`)
    const page = await browser.newPage({ viewport: { width: Number(cols) * 8, height: 900 }, deviceScaleFactor: 1 })
    await page.goto('file:///' + file.replace(/\\/g, '/'))
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${out}/${name}.png`, fullPage: true })
    console.log(name, await page.evaluate(() => `${document.body.scrollWidth}x${document.body.scrollHeight}`))
    await page.close()
  }
  await browser.close()
}
