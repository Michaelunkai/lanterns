// What a session started: sub-agents, sessions of its own, helper runs and background jobs. They stand under it as
// low rows with icons of their own, so none of them is ever taken for a session. Plain data and plain functions.
import type { Look } from './figures'
import { breadth, letters } from './letters'
import { levelName } from './models'
import { left, modelName, ticking } from './words'

export type Kid = {
  id: string
  kind: 'agent' | 'session' | 'run' | 'job'
  name: string
  state: 'work' | 'wait' | 'done' | 'failed' | 'stopped'
  model?: string
  /** How hard it was asked to think, where its requests carry that. */
  effort?: string
  /** When it began, on the wall clock. */
  since?: number
  /** What it does now, in a few words. */
  doing?: string
  /** 0 to 1. */
  pct?: number
  done?: number
  of?: number
  /** How long it still needs, in ms, where that is known. */
  left?: number
}
export type KidKind = Kid['kind']

// ---------- names ----------

const PLAIN: Record<KidKind, string> = { agent: 'Helper', session: 'Started session', run: 'Helper run', job: 'Background job' }
/** What opens a prompt and says nothing of what it is for. */
const LEAD = /^(?:please|hi|hello|hey|claude|ok|okay|now|first|next|then|so|you are(?: now)?(?: an?| the)?|you're(?: an?| the)?|your (?:task|job|goal|role|mission) is(?: to)?|(?:the |this )?(?:task|goal|job)(?: is)?(?: to)?|i(?:'d| would)? (?:want|need|like)(?: you)?(?: to)?|can you|could you|would you|help me(?: to)?|we need(?: you)? to|let'?s|go and|on|in|for|of|the|an?|to)(?=[\s,:.-]|$)[\s,:.-]*/i
/** A heading over a prompt, not what it asks. */
const HEADING = /^(?:your )?(?:task|goal|context|background|instructions?|prompt|role|objective|overview|request)s?\s*:?$/i
/** Words a short name must not end with. */
const LOOSE = /^(?:and|or|so|that|which|who|because|then|with|using|by|for|from|in|into|on|onto|of|to|at|as|the|an?|is|are|if|when|while|its?|their|your|my|this|these|those|not|also|via|per)$/i
const MOST_WORDS = 6, MOST_LETTERS = 44

/** Takes out what nobody can read: marks, links, paths, ids. */
function readable(raw: string, isJob: boolean): string {
  const base = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() ?? ''
  return raw
    .replace(/<[^>\n]{1,80}>/g, ' ')
    .replace(/\[([^\]\n]+)\]\([^)\n]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/"([A-Za-z]:[\\/][^"\n]*)"/g, (_, p: string) => (isJob ? base(p) : ' '))
    .replace(/(^|[\s(='`])((?:[A-Za-z]:[\\/]|~[\\/]|\.{1,2}[\\/]|\/)[^\s"'`)]*)/g, (_, a: string, p: string) => a + (isJob ? base(p) : ' '))
    .replace(/\b(?:local_)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{12,}\b/gi, ' ')
    .replace(/\b(?:local|toolu|agent|task|msg|sess|session|shell|bash)_[A-Za-z0-9]{6,}\b/g, ' ')
    .replace(/\b(?=[0-9a-f]*\d)[0-9a-f]{9,}\b/gi, ' ')
    .replace(/[`*_#"“”]+/g, isJob ? '' : ' ')
    .replace(/[ \t]+/g, ' ')
    .trim()
}
/** As many whole words as make a short name. It ends at a word that can end one, never in the middle. */
function short(text: string): string {
  const words = text.split(/\s+/).filter(Boolean), out: string[] = []
  for (const w of words) {
    if (out.length >= MOST_WORDS || (out.length > 0 && [...out, w].join(' ').length > MOST_LETTERS)) break
    out.push(w)
    // A new clause begins: what stands before it is the name.
    if (out.length >= 2 && /[,;]$/.test(w)) break
  }
  if (out.length < words.length) while (out.length > 1 && LOOSE.test(out[out.length - 1]!.replace(/[^\w']/g, ''))) out.pop()
  return out.join(' ').replace(/[\s,;:.!?(\-]+$/, '').slice(0, MOST_LETTERS)
}
const big = (t: string) => (t ? t[0]!.toUpperCase() + t.slice(1) : t)

/** A command without the way to its folder: `cd "C:/x y" && bun test` is about `bun test`. */
export const bareCmd = (cmd: string) => cmd.replace(/^\s*(?:(?:cd|pushd|Set-Location)[ \t]+(?:\/d[ \t]+|-(?:Literal)?Path[ \t]+)?(?:"[^"\n]*"|'[^'\n]*'|[^\s;&|]+)[ \t\r]*(?:&&|;|\n)\s*)+/i, '')
/** A few clear words from a description, a prompt or a command. Never a cut prompt, never an id. */
export function kidName(raw: string | undefined, kind: KidKind = 'agent'): string {
  const text = String(raw ?? '')
  if (kind === 'job') {
    // The command itself, without the folder it goes to first and what it does with its output.
    const line = readable(bareCmd(text).split('\n').find(l => l.trim() !== '') ?? '', true).replace(/^(?:[A-Z_][A-Z0-9_]*=\S*\s+)+/, '').split(/\s*(?:&&|\|\|?|;|\d?>)\s*/)[0]!.trim()
    return short(line) || PLAIN.job
  }
  const line = text.split('\n').map(l => readable(l, false)).find(l => /\p{L}{2}/u.test(l) && !HEADING.test(l)) ?? ''
  // One of several helpers keeps its number: that is how it is spoken of.
  const no = /\b(?:helper|agent|worker)\s*#?\s*(\d{1,3})\b(?:\s*(?:of|\/)\s*\d{1,3})?/i.exec(line.slice(0, 160))
  let rest = no ? line.slice(no.index + no[0].length) : line
  // The first sentence says what it is for.
  rest = rest.replace(/^[\s,:.–—-]+/, '').split(/[.!?](?:\s|$)|\s[–—-]\s/)[0]!
  for (let i = 0; i < 6; i++) { const next = rest.replace(LEAD, '').trim(); if (next === rest || next === '') break; rest = next }
  const name = /\p{L}{2}/u.test(rest) ? short(rest) : ''
  if (no) return name ? `Helper ${no[1]}: ${name}` : `Helper ${no[1]}`
  return big(name) || PLAIN[kind]
}
/** Names that tell them apart: a second one of the same name gets a number. */
export function distinct(kids: Kid[]): Kid[] {
  const all = new Map<string, number>(), at = new Map<string, number>()
  for (const k of kids) all.set(k.name, (all.get(k.name) ?? 0) + 1)
  return kids.map(k => {
    if (all.get(k.name)! < 2) return k
    const n = (at.get(k.name) ?? 0) + 1
    at.set(k.name, n)
    return { ...k, name: `${k.name} ${n}` }
  })
}

// ---------- the sum over them ----------

const WORD: Record<KidKind, [string, string]> = { agent: ['sub-agent', 'sub-agents'], session: ['started session', 'started sessions'], run: ['helper run', 'helper runs'], job: ['background job', 'background jobs'] }
export const stateWord = (k: Pick<Kid, 'kind' | 'state'>): string =>
  k.state === 'work' ? 'working' : k.state === 'wait' ? (k.kind === 'session' ? 'needs you' : 'waiting') : k.state === 'stopped' ? (k.kind === 'session' ? 'paused' : 'stopped') : k.state
/** "10 helpers: 7 working, 3 done". */
export function sumUp(kids: Kid[]): string {
  if (kids.length === 0) return ''
  const kinds = (['agent', 'session', 'run', 'job'] as const).map(kind => ({ kind, n: kids.filter(k => k.kind === kind).length })).filter(x => x.n > 0)
  const what = kinds.map(x => `${x.n} ${WORD[x.kind][x.n === 1 ? 0 : 1]}`)
  const states = new Map<string, number>()
  for (const s of ['wait', 'work', 'failed', 'stopped', 'done'] as const) for (const k of kids) if (k.state === s) { const w = stateWord(k); states.set(w, (states.get(w) ?? 0) + 1) }
  return `${what.length < 2 ? what[0] : `${what.slice(0, -1).join(', ')} and ${what[what.length - 1]}`}: ${[...states].map(([w, n]) => `${n} ${w}`).join(', ')}`
}

// ---------- icons, used for nothing else ----------

const HUE: Record<KidKind, { dark: string; light: string }> = {
  agent: { dark: '#C6E65C', light: '#5B6E00' }, session: { dark: '#9DB8FF', light: '#3A5BC7' }, run: { dark: '#F4A6E2', light: '#A03A8C' }, job: { dark: '#E3C48F', light: '#86602A' },
}
export const kidColor = (kind: KidKind, look: Look) => HUE[kind][look]
/** A firefly for a sub-agent, a kite on its string for a started session, a comet for a helper run, a cog for a job. */
export function kidIcon(kind: KidKind, state: Kid['state'], look: Look, size: number): string {
  const h = kidColor(kind, look), isOff = state === 'done' || state === 'stopped'
  const move = state === 'work'
  const css = move ? `<style>@media (prefers-reduced-motion:no-preference){.w{animation:w ${kind === 'job' ? '6s linear' : '1.8s ease-in-out'} infinite;transform-origin:16px 16px}@keyframes w{${kind === 'job' ? 'to{transform:rotate(360deg)}' : '50%{transform:translateY(-1.6px)}'}}}</style>` : ''
  const pen = (w = 2) => `stroke="${h}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`, line = pen()
  const teeth = Array.from({ length: 8 }, (_, i) => `<rect x="14.1" y="3.4" width="3.8" height="6" rx="1.2" fill="${h}" transform="rotate(${i * 45} 16 16)"/>`).join('')
  const art =
    kind === 'agent' ? `<ellipse cx="9.4" cy="12" rx="6.2" ry="3.7" transform="rotate(28 9.4 12)" fill="${h}" fill-opacity=".38"/><ellipse cx="22.6" cy="12" rx="6.2" ry="3.7" transform="rotate(-28 22.6 12)" fill="${h}" fill-opacity=".38"/><circle cx="16" cy="9" r="3" fill="${h}"/><path d="M14.6 6.4L12.6 3.6M17.4 6.4L19.4 3.6" ${line} fill="none"/><path d="M12.2 15.2C12.2 13 13.8 12 16 12S19.8 13 19.8 15.2V20C19.8 24.4 18 27.6 16 27.6S12.2 24.4 12.2 20Z" fill="${h}"/><path d="M12.6 18.4H19.4M12.8 22H19.2" stroke="${look === 'dark' ? '#10121C' : '#FFFFFF'}" stroke-width="1.5"/>`
    : kind === 'session' ? `<path d="M18.5 3.5L28 12.5L17 21.5L9.5 11Z" fill="${h}" fill-opacity=".3" ${line}/><path d="M18.5 3.5L17 21.5M9.5 11L28 12.5" ${pen(1.5)} fill="none"/><path d="M17 21.5C13 21 14.5 25.5 10.5 25S7 27.5 4 28.5" ${line} fill="none"/>`
    : kind === 'run' ? `<circle cx="21.5" cy="10.5" r="6" fill="${h}"/><path d="M15.6 13.4L4.5 24.5M18 16.8L9 28M13 9.8L4.5 16.5" ${line} fill="none"/><circle cx="23.4" cy="8.8" r="1.7" fill="#FFFFFF" fill-opacity=".75"/>`
    : `${teeth}<circle cx="16" cy="16" r="7" fill="none" stroke="${h}" stroke-width="4"/>`
  const badge =
    state === 'done' ? `<circle cx="25" cy="25" r="6.4" fill="${look === 'dark' ? '#3FCF8E' : '#0E7A4B'}"/><path d="M22 25.2L24.2 27.3L28.2 22.9" stroke="${look === 'dark' ? '#06331F' : '#FFFFFF'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`
    : state === 'failed' ? `<circle cx="25" cy="25" r="6.4" fill="${look === 'dark' ? '#FF7B7B' : '#C22F3C'}"/><path d="M22.8 22.8L27.2 27.2M27.2 22.8L22.8 27.2" stroke="${look === 'dark' ? '#3A0B10' : '#FFFFFF'}" stroke-width="2" stroke-linecap="round"/>`
    : state === 'wait' ? `<circle cx="25" cy="25" r="6.4" fill="#FFB224"/><path d="M25 21.4V25.4" stroke="#3A2300" stroke-width="2.2" stroke-linecap="round"/><circle cx="25" cy="28.2" r="1.2" fill="#3A2300"/>`
    : state === 'stopped' ? `<circle cx="25" cy="25" r="6.4" fill="#8C9BFF"/><path d="M23.3 22.6V27.4M26.7 22.6V27.4" stroke="#10164A" stroke-width="1.9" stroke-linecap="round"/>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size}" height="${size}">${css}<g class="w"${isOff ? ' opacity=".6"' : ''}>${art}</g>${badge}</svg>`
}
const thin = (part: number, color: string, look: Look, width: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 6" width="${width}" height="6"><rect width="${width}" height="6" rx="3" fill="${look === 'dark' ? '#FFFFFF' : '#1A1D2B'}" fill-opacity=".14"/><rect width="${Math.max(6, width * Math.min(1, part)).toFixed(1)}" height="6" rx="3" fill="${color}"/></svg>`

// ---------- the rows ----------

export type KidKit = {
  ui: any
  /** Text of the app's own, in the panel's sizes. */
  T: (text: string, p?: Record<string, unknown>) => any
  c: Record<string, string>
  look: Look
  now: number
  columns: number
  canSvg: boolean
  /** Letters are drawn, and how large the session lines have them. */
  isDrawn: boolean
  letter: number
  /** The card above is closed or a single line: of the sub-agents only those that run get a row. */
  isBrief?: boolean
}
export type KidPress = {
  /** Folds or unfolds them all. */
  fold: () => void
  /** Opens one in place: only where it has a card of its own. */
  open?: (k: Kid) => (() => void) | undefined
  /** Small buttons at the end of a row. */
  buttons?: (k: Kid) => { key: string; label: string; text: string; press?: () => void }[]
  /** Stands in the place of a row: the card of an opened one. */
  instead?: (k: Kid) => any
}
/** So many rows at once. Of more, the ones that are over fold into a count. */
export const MOST_KIDS = 14

/** A sub-agent at work: its row is never folded away or left out. */
export const isRunning = (k: Kid) => k.kind === 'agent' && (k.state === 'work' || k.state === 'wait')
/** How large the letters of a sub-agent's row are, beside those of a session's line. */
export const subSize = (letter: number) => Math.max(12, Math.round(letter * 0.66))
/** "Sonnet 5.6 · medium". What is not known is left out. */
export const engineWords = (k: Pick<Kid, 'model' | 'effort'>): string => [modelName(k.model), levelName(k.effort).toLowerCase()].filter(Boolean).join(' · ')
/** Which rows are drawn, in their own order, and how many are left out. */
export function shownKids(kids: Kid[], most = MOST_KIDS): { list: Kid[]; more: Kid[] } {
  if (kids.length <= most) return { list: kids, more: [] }
  const isOver = (k: Kid) => k.state === 'done' || k.state === 'stopped'
  const first = [...kids.filter(isRunning), ...kids.filter(k => !isRunning(k) && !isOver(k)), ...kids.filter(isOver)].slice(0, Math.max(most, kids.filter(isRunning).length))
  return { list: kids.filter(k => first.includes(k)), more: kids.filter(k => !first.includes(k)) }
}

/** The line that sums them up and folds them, and under it one low row for each, along a thin guide line. */
export function kidRows(parent: string, all: Kid[], isOpen: boolean, press: KidPress, { ui, T, c, look, now, columns, canSvg, isDrawn, letter, isBrief }: KidKit): any {
  if (all.length === 0) return undefined
  const { Box, Button, Svg } = ui
  const kids = distinct(all)
  const isWide = columns >= 92, size = isDrawn ? Math.max(18, Math.round(letter * 0.84)) : 14
  const inner = columns * 8 - 110
  const row = (children: any[], p: Record<string, unknown> = {}) => Box({ flexDirection: 'row', alignItems: 'center', columnGap: 'sm', ...p, children: children.filter(Boolean) })
  const col = (children: any[], p: Record<string, unknown> = {}) => Box({ flexDirection: 'column', minWidth: 0, ...p, children: children.filter(Boolean) })
  /** One line of small letters, cut at `room` with a sign that there is more. */
  const say = (text: string, room: number, p: { color?: string; weight?: number; end?: boolean } = {}) =>
    isDrawn ? Svg(letters(text, { size, width: Math.max(24, Math.floor(room)), color: p.color ?? c.soft!, weight: p.weight ?? 400, end: p.end }))
      : T(text, { size: 'footnote', color: p.color ?? c.soft, weight: (p.weight ?? 400) >= 600 ? 'semibold' : 'regular', wrap: 'truncate-end', tabular: true })
  const cell = (room: number, child: any, isEnd = false) => Box({ width: Math.max(1, Math.floor(room / 8)), flexShrink: 0, minWidth: 0, flexDirection: 'column', ...(isEnd ? { alignItems: 'flex-end' } : {}), children: [child] })
  const flex = (child: any) => Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', children: [child] })
  const fixed = (child: any) => Box({ flexShrink: 0, children: [child] })
  // One helper, run or job alone needs no line over it: its own row says all there is.
  const isAlone = kids.length === 1 && kids[0]!.kind !== 'session'
  const words = sumUp(kids)
  const need = kids.some(k => k.state === 'wait' && k.kind === 'session'), bad = kids.some(k => k.state === 'failed')
  const tone = need ? c.ask! : bad ? c.slow! : c.soft!
  const turn = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12" width="12" height="12"><path d="${isOpen ? 'M2 4L6 8.4L10 4' : 'M4 2L8.4 6L4 10'}" stroke="${tone}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`
  const head = Button({
    key: `kids-${parent}`, label: `${words}. ${isOpen ? 'Fold them away' : 'Show them'}`, plain: true, onPress: press.fold,
    children: [row([canSvg ? Svg({ source: turn, alt: '', width: Math.round(size * 0.8), height: Math.round(size * 0.8) }) : T(isOpen ? '▾' : '▸', { color: tone }), say(words, Math.min(inner, breadth(words, size)), { color: tone, weight: 600 })], { columnGap: 'xs' })],
  })
  const wide = (text: string) => Math.ceil(breadth(text, size) / 8) * 8
  // Folded, only the sub-agents at work stay. Under a closed card, those that are over go into the count.
  const open_ = isOpen || isAlone
  const drawn = kids.filter(k => isRunning(k) || (open_ && !(isBrief && k.kind === 'agent')))
  const { list, more: cut } = shownKids(drawn)
  const more = open_ ? kids.filter(k => cut.includes(k) || (isBrief === true && k.kind === 'agent' && !isRunning(k))) : cut

  // A sub-agent's own row: small letters, its own colour, the word itself, and no card around it.
  const small = subSize(letter), pic = Math.round(small * 1.25), hueSub = kidColor('agent', look)
  const tiny = (text: string, room: number, p: { color?: string; weight?: number; end?: boolean } = {}) =>
    isDrawn ? Svg(letters(text, { size: small, width: Math.max(24, Math.floor(room)), color: p.color ?? c.soft!, weight: p.weight ?? 400, end: p.end }))
      : ui.Text({ children: [text], size: isWide ? 'footnote' : 'caption', color: p.color ?? c.soft, weight: (p.weight ?? 400) >= 600 ? 'semibold' : 'regular', wrap: 'truncate-end', tabular: true })
  const snug = (text: string) => Math.ceil(breadth(text, small) / 8) * 8
  const subRow = (k: Kid) => {
    const isLive = isRunning(k), on = engineWords(k)
    const hue = k.state === 'wait' ? c.ask! : k.state === 'failed' ? c.slow! : k.state === 'done' ? c.ok! : k.state === 'stopped' ? c.hold! : c.soft!
    const time = isLive ? (k.since !== undefined ? ticking(now - k.since) : stateWord(k)) : stateWord(k)
    const doing = k.doing && k.doing !== k.name ? k.doing : k.state === 'work' ? '' : k.state === 'done' ? 'Finished' : big(stateWord(k))
    const count = k.of ? `${k.done ?? 0} of ${k.of}` : ''
    const icon = fixed(canSvg ? Svg({ source: kidIcon('agent', k.state, look, pic), alt: `Sub-agent, ${stateWord(k)}`, width: pic, height: pic }) : T('◦', { color: hueSub }))
    const tag = fixed(tiny('Sub-agent', snug('Sub-agent'), { color: hueSub, weight: 700 }))
    const nameRoom = Math.round(inner * (isWide ? 0.2 : 0.5)), timeRoom = isDrawn ? snug('59 min 59 s') : 80, countRoom = isDrawn ? snug('10 of 10') : 56
    const modelRoom = isDrawn ? Math.min(snug('Sonnet 5.6 · extra high'), Math.round(inner * 0.3)) : 150
    const doingRoom = isWide ? inner - pic - snug('Sub-agent') - nameRoom - timeRoom - countRoom - modelRoom - 60 : inner - pic - (count ? snug(count) : 0) - (on ? snug(on) : 0) - 30
    const at = (room: number) => Math.floor(room / 8) * 8
    if (isWide) {
      return row([icon, tag, cell(nameRoom, tiny(k.name, nameRoom, { color: c.text })), flex(tiny(doing || '\u00a0', doingRoom, { color: k.state === 'wait' ? c.ask : c.soft })),
        cell(countRoom, tiny(count || '\u00a0', at(countRoom))), cell(modelRoom, tiny(on || '\u00a0', at(modelRoom))), cell(timeRoom, tiny(time, at(timeRoom), { color: hue, end: true }), true)], { key: `kid-${k.id}` })
    }
    return row([icon, col([
      row([tag, flex(tiny(k.name, inner - pic - snug('Sub-agent') - snug(time) - 30, { color: c.text })), fixed(tiny(time, snug(time), { color: hue }))]),
      row([flex(tiny(doing || '\u00a0', doingRoom, { color: k.state === 'wait' ? c.ask : c.soft })), count !== '' && fixed(tiny(count, snug(count))), on !== '' && fixed(tiny(on, snug(on), { color: c.faint }))]),
    ], { flexGrow: 1, flexShrink: 1 })], { key: `kid-${k.id}` })
  }

  // Rows with buttons and rows without keep the same columns.
  const keysRoom = isWide && list.some(k => (press.buttons?.(k) ?? []).length > 0) ? (isDrawn ? wide('Archiving…') + wide('Resuming…') + 48 : 200) : 0
  const one = (k: Kid) => {
    if (k.kind === 'agent') return subRow(k)
    const own = press.instead?.(k)
    if (own) return Box({ key: `kid-${k.id}`, flexDirection: 'column', children: [own] })
    const isOver = k.state === 'done' || k.state === 'stopped'
    const hue = k.state === 'wait' ? c.ask! : k.state === 'failed' ? c.slow! : k.state === 'done' ? c.ok! : k.state === 'stopped' ? c.hold! : kidColor(k.kind, look)
    const share = k.state === 'done' ? 1 : k.pct ?? (k.of ? (k.done ?? 0) / k.of : undefined)
    const count = k.of ? `${k.done ?? 0} of ${k.of}` : share !== undefined && k.state !== 'done' ? `${Math.floor(share * 100)}%` : ''
    const time = isOver || k.state === 'failed' ? stateWord(k) : k.left !== undefined && k.left > 0 ? `${left(k.left)} left` : k.state === 'wait' ? stateWord(k) : k.since !== undefined ? ticking(now - k.since) : 'working'
    const on = modelName(k.model)
    const doing = k.doing && k.doing !== k.name ? k.doing : k.state === 'work' ? '' : k.state === 'done' ? 'Finished' : big(stateWord(k))
    const icon = canSvg ? fixed(Svg({ source: kidIcon(k.kind, k.state, look, Math.round(size * 1.5)), alt: `${WORD[k.kind][0]}, ${stateWord(k)}`, width: Math.round(size * 1.5), height: Math.round(size * 1.5) })) : T('◦', { color: hue })
    const acts = press.buttons?.(k) ?? []
    
    const pills = acts.map(a => Button({ key: a.key, label: a.label, plain: true, onPress: a.press ?? (() => {}), children: [Box({ flexDirection: 'row', backgroundColor: c.lift, borderStyle: 'round', borderColor: c.line, paddingX: 'sm', children: [say(a.text, wide(a.text), { color: a.press ? c.text : c.faint, weight: 500 })] })] }))
    // The same columns on every row, whatever is missing, so the eye goes straight down.
    const nameRoom = Math.round(inner * (isWide ? 0.23 : 0.5)), timeRoom = isDrawn ? wide('0 h 00 min left') : 112, modelRoom = isDrawn ? wide('Sonnet 5.6') + 8 : 96, countRoom = isDrawn ? wide('100 of 100') : 80, barRoom = Math.round(inner * 0.09)
    const doingRoom = inner - size * 1.5 - nameRoom - timeRoom - modelRoom - countRoom - barRoom - keysRoom - 90
    const name = say(k.name, nameRoom, { color: isOver ? c.soft : c.text, weight: 600 })
    const body = isWide
      ? row([
          icon, cell(nameRoom, name), flex(say(doing || '\u00a0', doingRoom, { color: k.state === 'wait' ? c.ask : c.soft })),
          cell(barRoom, canSvg && share !== undefined ? Svg({ source: thin(share, hue, look, Math.floor(barRoom / 8) * 8), alt: `${Math.floor(share * 100)}% done`, width: Math.floor(barRoom / 8) * 8, height: 6 }) : say('\u00a0', barRoom)),
          cell(countRoom, say(count || '\u00a0', Math.floor(countRoom / 8) * 8, { color: c.text })), cell(modelRoom, say(on || '\u00a0', Math.floor(modelRoom / 8) * 8)), cell(timeRoom, say(time, Math.floor(timeRoom / 8) * 8, { color: isOver || k.state !== 'work' ? hue : c.text, weight: 600, end: true }), true),
        ])
      : row([icon, col([
          row([flex(name), fixed(say(time, 0, { color: isOver || k.state !== 'work' ? hue : c.text, weight: 600 }))]),
          row([flex(say([k.kind === 'session' ? '' : count, doing].filter(Boolean).join(' · '), 0, { color: k.state === 'wait' ? c.ask : c.soft })), on !== '' && fixed(say(on, 0, { color: c.faint }))]),
          canSvg && share !== undefined && Svg({ source: thin(share, hue, look, Math.max(120, columns * 8 - 150)), alt: `${Math.floor(share * 100)}% done` }),
        ], { flexGrow: 1, flexShrink: 1 })])
    const open = press.open?.(k)
    const face = open ? Button({ key: `card-${k.id}`, label: `${k.name}: ${stateWord(k)}, ${doing}. Show all of it`, plain: true, onPress: open, children: [body] }) : body
    return Box({ key: `kid-${k.id}`, flexDirection: 'row', alignItems: 'center', columnGap: 'sm', children: [flex(face), (pills.length > 0 || keysRoom > 0) && Box({ flexShrink: 0, flexDirection: 'row', justifyContent: 'flex-end', columnGap: 'xs', ...(keysRoom ? { width: Math.ceil(keysRoom / 8) } : {}), children: pills })].filter(Boolean) })
  }
  return Box({
    key: `under-${parent}`, flexDirection: 'column', rowGap: 'xs', paddingLeft: isWide ? 'lg' : 'sm',
    children: [
      !isAlone && head,
      list.length > 0 && Box({ key: 'rows', flexDirection: 'row', columnGap: isWide ? 'md' : 'sm', alignItems: 'stretch', paddingLeft: 'xs', children: [
        // The guide line: a strip as tall as the rows beside it.
        Box({ flexShrink: 0, flexDirection: 'column', width: canSvg ? undefined : 1, backgroundColor: c.line, children: canSvg ? [Svg({ source: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2" width="2" height="2"></svg>', alt: '', width: 2, height: 2 })] : [] }),
        Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'column', rowGap: 'xs', children: [...list.map(one), more.length > 0 && (more.every(k => k.kind === 'agent') ? tiny : say)(`${list.length > 0 ? 'and ' : ''}${sumUp(more)}`, inner, { color: c.faint })].filter(Boolean) }),
      ] }),
    ].filter(Boolean),
  })
}
