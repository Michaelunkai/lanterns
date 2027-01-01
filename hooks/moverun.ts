// Carries out what you press in moveview.ts. Every press is drawn from memory first; the store, the app and the
// session are told after that, and what they refuse is said on the card in plain words.
import { yours } from './naming'
import type { Beat } from './beat'
import type { Demand } from './demand'
import type { Step } from './estimate'
import { aimed, blockText, isFresh, lastAnswerIn, ranks, redoText, refusedWhy, savedText, shifted, skipText, startText, stepKey, unskipText, VIEW, viewIn, withSkips, type Move, type Moves, type Said, type View } from './moves'
import { modelLabel } from './models'
import { put, take } from './store'

const TITLE = 'mcp__ccd_session_mgmt__set_session_title'
const SIDE = 'mcp__ccd_sidebar__'
const KEY = 'mv'

/** The panel's session, as register.ts lends it. */
export type Desk = {
  self: () => string | undefined
  /** Asks the app for something: why not, or its answer. */
  app: (tool: string, args: Record<string, unknown>) => Promise<{ no?: string; r?: any }>
  /** Saves words for a session, told once at its next action. Answers their id, or nothing when they could not be saved. */
  demand: (b: Beat, text: string, order?: { ms: number; skip?: string; unskip?: string }) => Promise<string | undefined>
  /** Takes them back, as long as they have not gone out. */
  unsay: (sid: string, id: string) => Promise<boolean>
  /** Ends the present reply and leaves the session as it is. Why not, or nothing. */
  stop: (b: Beat) => Promise<string | undefined>
  change: (list: Beat[], what: 'model' | 'effort', value: string) => Promise<unknown>
  /** The file of a session's conversation, if it can be found. */
  file: (b: Beat) => Promise<string | undefined>
  cards: () => Beat[]
  isDemo: () => boolean
  /** The panel's own session runs in a terminal. */
  isTerm?: () => boolean
  /** Asks a terminal session for what the app does for its own. Why not, or nothing. */
  wish?: (b: Beat, w: { title?: string; pin?: boolean }) => Promise<string | undefined>
  /** Opens a split pane with a new session on this task. Why not, or nothing. */
  start?: (task: string) => Promise<{ no?: string; isTab?: boolean }>
  /** The press came from a panel that another session draws for an older one. */
  isLent: () => boolean
  keep: () => void
  redraw: () => void
}
export type State = {
  view: View; viewAt: number; more: string; box: '' | 'many' | 'start'; ticked: Set<string>; aim: Map<string, string>; said: Map<string, Said>
  names: Map<string, { title: string; at: number }>; pins: Map<string, { isOn: boolean; at: number }>; ranks: ReturnType<typeof ranks>; n: number
}
export const newMoves = (): State => ({ view: VIEW, viewAt: 0, more: '', box: '', ticked: new Set(), aim: new Map(), said: new Map(), names: new Map(), pins: new Map(), ranks: ranks(), n: 0 })

/** What the store holds of your choice, read with the rest. A press of a moment ago is newer than that. */
export async function readView($: any, m: State, now: number) {
  if (now - m.viewAt < 5000) return
  const v = await take($, KEY)
  if (v !== undefined) m.view = viewIn(v)
}
/** The app's word on a pin, unless you have just pressed it here. */
export function notePin(m: State, lid: string | undefined, isPinned: unknown, now: number) {
  if (!lid || typeof isPinned !== 'boolean') return
  const p = m.pins.get(lid)
  if (!p || now - p.at > 15_000) m.pins.set(lid, { isOn: isPinned, at: 0 })
}
/** A card with your last presses on it that the session or the app has not reported back yet. */
export function asMoved(m: State, b: Beat, list: Demand[] | undefined, now: number): Beat {
  const n = m.names.get(b.id)
  if (n && (b.title === n.title || now - n.at > 60_000)) m.names.delete(b.id)
  const x = withSkips(b, list)
  return m.names.has(b.id) ? { ...x, title: n!.title } : x
}
export function movesNow(m: State, all: Beat[], now: number): Moves {
  for (const [k, s] of m.said) if (!isFresh(s, now)) m.said.delete(k)
  return { n: m.n, view: m.view, ranks: m.ranks, more: m.more, box: m.box, ticked: m.ticked, aim: m.aim, said: m.said, isPinned: b => (b.term ? m.pins.get(b.id)?.isOn ?? b.pin === true : b.lid !== undefined && m.pins.get(b.lid)?.isOn === true), saved: [...new Set(all.filter(b => b.handoff?.state === 'done').map(b => b.title))].slice(0, 6) }
}
const plain = (no: string) => no.replace(/\s+/g, ' ').trim().replace(/[.:]+$/, '').slice(0, 160)
const some = (n: number) => `${n} ${n === 1 ? 'session' : 'sessions'}`

export async function move($: any, m: State, d: Desk, p: Move): Promise<void> {
  const now = await $.clock.now()
  const say = (at: string, text: string, more: Partial<Said> = {}) => { m.said.set(at, { text, at: Math.max(now, m.said.get(at)?.at ?? 0), ...more }); d.redraw() }
  const wrong = (at: string, text: string, more: Partial<Said> = {}) => say(at, text, { isBad: true, ...more })
  const see = (v: View) => { m.view = v; m.viewAt = now; d.redraw(); return put($, KEY, v).catch(() => wrong('', 'Your choice is on this panel only: it could not be saved just now.')) }

  // Only what is drawn: nothing leaves this panel.
  if (p.do === 'more') { m.more = m.more === p.id ? '' : p.id; d.keep(); return d.redraw() }
  if (p.do === 'aim') { m.aim.set(p.id, p.step); return d.redraw() }
  if (p.do === 'box') { m.box = m.box === p.box ? '' : p.box; d.keep(); return d.redraw() }
  if (p.do === 'tick') { const isOff = p.ids.every(id => m.ticked.has(id)); for (const id of p.ids) if (isOff) m.ticked.delete(id); else m.ticked.add(id); return d.redraw() }
  if (p.do === 'show') return void (await see({ ...m.view, show: p.show }))
  if (p.do === 'sort') return void (await see({ ...m.view, sort: p.sort }))
  if (p.do === 'shift') {
    const was = m.view, next = shifted(p.ids, p.b.id, p.by)
    if (!next) return say(p.b.id, `It stands ${p.by < 0 ? 'first' : 'last'} already.`)
    say(p.b.id, `Moved ${p.by < 0 ? 'up' : 'down'}. The cards stand in your own order now.`, { back: async () => { m.viewAt = (await $.clock.now()); m.view = was; await put($, KEY, was); return 'Back in the order before.' } })
    // Those that are filtered away or gone for now keep their place behind.
    return void (await see({ ...m.view, sort: 'own', order: [...next, ...m.view.order.filter(id => !next.includes(id))].slice(0, 300) }))
  }
  if ('text' in p) m.n++
  if (p.do === 'undo') {
    const s = m.said.get(p.at)
    if (!s?.back) return
    m.said.set(p.at, { text: 'Taking it back', at: now })
    d.redraw()
    return s.back().then(t => say(p.at, t), (err: unknown) => wrong(p.at, `It could not be taken back: ${plain(String((err as Error)?.message ?? err))}.`))
  }
  if (p.do === 'copy-kept') {
    const kept = m.said.get('start')?.kept
    if (kept) await $.ui.copy({ text: kept }).then((r: any) => (r?.isCopied === false ? wrong('start', 'It could not reach the clipboard.', { kept }) : say('start', 'Copied. Paste it into a message box and send it.', { kept })), () => wrong('start', 'It could not reach the clipboard.', { kept }))
    return
  }
  if (d.isDemo()) return say('b' in p ? p.b.id : p.do === 'tell' ? 'many' : 'start', 'This is sample data, so nothing was done.')

  if (p.do === 'start' || p.do === 'saved') {
    if (p.text.trim() === '') return
    if (d.isTerm?.() && d.start) {
      const task = p.do === 'start' ? p.text.trim() : `/hand handoff ${p.text.trim()}`
      say('start', 'Opening a split pane for it', { kept: task })
      const { no, isTab } = await d.start(task)
      return no === undefined ? say('start', `${isTab ? 'There was no room for one more pane, so a new tab' : 'A new pane beside this one'} is open with the session at work on it. Its card shows here in a few seconds.`) : wrong('start', `No terminal could be opened: ${plain(no)}. Your words are kept here.`, { kept: task })
    }
    const text = p.do === 'start' ? startText(p.text) : savedText(p.text)
    if (d.isLent()) return wrong('start', 'Another session draws this panel until the reply here ends, so your task could not go into the message box. Copy it, or try again then.', { kept: text })
    say('start', 'Putting it into the message box', { kept: text })
    const box = await $.prompt.read().catch(() => undefined)
    const had = String(box?.text ?? '')
    const r = await $.prompt.fill(had.trim() ? { text: '\n\n' + text, mode: 'append' } : { text }).catch((err: unknown) => ({ isFilled: false, err }))
    if (!r?.isFilled) return wrong('start', `Not in the message box: ${refusedWhy(r?.refusal)}. Your words are kept here.`, { kept: text })
    return say('start', `It stands in this session's message box${had.trim() ? ', after what you had typed' : ''}. Press Enter there and the new session starts. The app starts one only when you send it yourself.`, {
      back: async () => {
        const is = String((await $.prompt.read())?.text ?? '')
        if (!is.includes(text)) return 'You have sent or changed it, so the message box was left alone.'
        const q = await $.prompt.fill({ text: had })
        if (!q?.isFilled) throw new Error(refusedWhy(q?.refusal))
        return 'Taken out of the message box.'
      },
    })
  }
  if (p.do === 'tell') {
    const text = p.text
    if (text.trim() === '') return
    if (p.list.length === 0) return wrong('many', 'No session is ticked, so nothing was sent. Tick at least one.', { kept: text })
    say('many', `Adding it to ${some(p.list.length)}`)
    const got = await Promise.all(p.list.map(async b => ({ b, id: await d.demand(b, text).catch(() => undefined) })))
    const ok = got.filter(x => x.id !== undefined), bad = got.filter(x => x.id === undefined)
    const back = ok.length === 0 ? undefined : async () => {
      const gone = (await Promise.all(ok.map(x => d.unsay(x.b.id, x.id!)))).filter(Boolean).length
      return gone === ok.length ? `Taken back from ${some(gone)}.` : `Taken back from ${gone}. ${some(ok.length - gone)} had it already, and that cannot be undone.`
    }
    return say('many', `Added to ${some(ok.length)}, once each. Each card shows when it has arrived.${bad.length ? ` It could not be saved for ${bad.map(x => `"${x.b.title}"`).join(', ')}: their cards say why.` : ''}`, { isBad: bad.length > 0, back })
  }

  const b = p.b, at = b.id
  /** Tells the session something at its next action, drawn at once and taken back while it has not gone out. */
  const order = async (now_: string, done: string, text: string, o: { ms: number; skip?: string }, late?: string) => {
    say(at, now_)
    const id = await d.demand(b, text, o).catch(() => undefined)
    if (id === undefined) return wrong(at, 'It could not be saved just now, so the session was not told. Press again.')
    say(at, done, {
      back: async () => {
        if (await d.unsay(at, id)) return 'Taken back before the session read it.'
        if (late === undefined) throw new Error('the session has read it already')
        if ((await d.demand(b, late, { ms: 0, unskip: o.skip })) === undefined) throw new Error('it could not be saved just now')
        return 'The session had read it already, so it is told to do the step after all.'
      },
    })
  }
  const redo = (s: Step, isStuck: boolean) => order(`Asking for step "${s.text.slice(0, 60)}" again`, 'It does the step again, from its next action on.', redoText(s, isStuck), { ms: Math.max(60_000, s.h ?? (s.a !== undefined && s.b !== undefined ? s.b - s.a : 0)) })

  if (p.do === 'skip') return order(`Skipping "${p.step.text.slice(0, 60)}"`, 'Skipped. The session is told at its next action.', skipText(p.step), { ms: 0, skip: stepKey(p.step) }, unskipText(p.step))
  if (p.do === 'redo') return redo(p.step, false)
  if (p.do === 'stop') {
    say(at, 'Stopping this reply')
    const no = await d.stop(b)
    return no === undefined ? say(at, 'The reply is stopped. The session is open and not paused: it goes on with your next message, or with a demand you add here.') : wrong(at, `The reply was not stopped: ${plain(no)}. Open the session and press Stop.`)
  }
  if (p.do === 'fix') {
    const s = aimed(b, undefined)
    if (p.trouble.fix === 'ask') return s && order('Asking what blocks it', 'Asked. Its answer comes with its next action.', blockText(s), { ms: 0 })
    if (p.trouble.fix === 'unstick') {
      say(at, 'Stopping the reply that hangs')
      const no = await d.stop(b)
      if (no !== undefined) return wrong(at, `The reply was not stopped: ${plain(no)}. Open the session and press Stop.`)
    }
    return s ? redo(s, true) : order('Setting it going again', 'It goes on from its next action.', 'You got nowhere the way you were going. Say in one line what went wrong, then go on in another way.', { ms: 0 })
  }
  if (p.do === 'copy') {
    say(at, 'Copying its last answer')
    const path = await d.file(b).catch(() => undefined)
    let text: string | undefined
    if (path) try {
      const size = Number((await $.fs.stat(path)).size ?? 0)
      for (const part of [400_000, 3_000_000]) {
        text = lastAnswerIn(String(await $.fs.read(path, { offset: Math.max(0, size - part), length: part })))
        if (text !== undefined || size <= part) break
      }
    } catch { /* its last words on the card do instead */ }
    const isWhole = text !== undefined
    text ??= b.says?.[b.says.length - 1]?.text
    if (!text) return wrong(at, 'It has not written an answer yet, so nothing was copied.')
    const r = await $.ui.copy({ text }).catch(() => ({ isCopied: false }))
    return r?.isCopied === false ? wrong(at, 'It could not reach the clipboard.') : say(at, `Copied its last answer, ${text.length.toLocaleString('en-US')} letters.${isWhole || text.length < 3000 ? '' : ' That is the start of it: the rest could not be read.'}`)
  }

  // The app's own list holds these: the same name, pin and section show in its sidebar.
  const lid = b.term ? 'terminal' : at === d.self() ? 'self' : b.lid
  if (!lid) return wrong(at, 'The app has no link to this session yet. Try again in a few seconds.')
  if (p.do === 'rename') {
    const title = p.text.replace(/\s+/g, ' ').trim().slice(0, 200), was = b.title
    if (title === '' || title === was) return
    const call = async (t: string) => {
      // You chose it: no name is ever found for this session again.
      await yours($, undefined, b.id)
      m.names.set(at, { title: t, at: await $.clock.now() })
      d.redraw()
      const no = b.term ? await d.wish?.(b, { title: t }) : (await d.app(TITLE, { session_id: lid, title: t })).no
      if (no !== undefined) { m.names.delete(at); throw new Error(plain(no)) }
    }
    say(at, `Renaming it to "${title}"`)
    return call(title).then(() => say(at, `Renamed from "${was}".`, { back: async () => { await call(was); return `It is "${was}" again.` } }), (err: unknown) => wrong(at, `Not renamed: ${(err as Error).message}.`))
  }
  if (p.do === 'pin') {
    const key = b.term ? b.id : b.lid ?? ''
    const call = async (isOn: boolean) => {
      const old = m.pins.get(key)
      m.pins.set(key, { isOn, at: await $.clock.now() })
      d.redraw()
      const no = b.term ? await d.wish?.(b, { pin: isOn }) : (await d.app(SIDE + 'set_pinned', { session_id: lid, pinned: isOn })).no
      if (no !== undefined) { if (old) m.pins.set(key, old); else m.pins.delete(key); throw new Error(plain(no)) }
    }
    say(at, p.isOn ? 'Pinned' : 'Unpinned')
    return call(p.isOn).then(() => say(at, p.isOn ? (b.term ? 'Pinned.' : 'Pinned, here and in the app.') : 'No longer pinned.', { back: async () => { await call(!p.isOn); return p.isOn ? 'No longer pinned.' : 'Pinned again.' } }), (err: unknown) => wrong(at, `${p.isOn ? 'Not pinned' : 'Still pinned'}: ${(err as Error).message}.`))
  }
  if (p.do === 'section') {
    const name = p.text.replace(/\s+/g, ' ').trim().slice(0, 200)
    if (name === '') return
    if (b.term) return wrong(at, "Sections belong to the desktop app's sidebar, and this session runs in a terminal.")
    say(at, `Putting it into "${name}"`)
    const own = (await d.app('mcp__ccd_session_mgmt__get_session', { session_id: lid })).r
    const was: string = typeof own?.group?.id === 'string' ? own.group.id : 'sessions'
    // Made only if there is none of that name yet: the app then answers with the one there is.
    const made = await d.app(SIDE + 'create_section', { name })
    const id = made.r?.id ?? made.r?.section_id
    const file = async (to: string) => { const { no } = await d.app(SIDE + 'move_sessions', { session_ids: [lid], section_id: to }); if (no !== undefined) throw new Error(plain(no)) }
    if (made.no !== undefined || typeof id !== 'string') return wrong(at, `Not moved: ${made.no !== undefined ? plain(made.no) : 'the app gave no answer that could be read'}.`)
    return file(id).then(() => say(at, `It stands under "${name}" in the app's sidebar.${m.pins.get(b.lid ?? '')?.isOn ? ' The app takes its pin off for that.' : ''}`, { back: async () => { await file(was); return 'Back where it was in the sidebar.' } }), (err: unknown) => wrong(at, `Not moved: ${(err as Error).message}.`))
  }
}

/** What you hid with Clean finished comes back whole. */
export function noteClean(m: State, d: Desk, now: number, n: number, back: () => Promise<unknown>) {
  m.said.set('', n === 0 ? { text: 'No finished step to hide.', at: now } : { text: `Hidden: ${n} finished ${n === 1 ? 'step' : 'steps'}.`, at: now, back: async () => { await back(); return 'The finished steps show again.' } })
  d.redraw()
}
/** Lets a change of model or effort be taken back: each session gets what it had before. `did`: whom it did not reach, and why. */
export async function noteChange($: any, m: State, d: Desk, list: Beat[], what: 'model' | 'effort', value: string, isAll: boolean, did: Promise<Map<string, string>>) {
  const was = list.map(b => ({ b, v: (b.want?.no ? undefined : b.want?.[what]) ?? b[what] })).filter(x => x.v !== undefined && x.v !== value)
  if (was.length === 0 || d.isDemo()) return
  const name = (v: string) => (what === 'model' ? modelLabel(v) || v : v + ' effort')
  const at = isAll ? '' : list[0]!.id
  m.said.set(at, { text: `Changing to ${name(value)}`, at: await $.clock.now() })
  d.redraw()
  const no = await did.catch(() => new Map<string, string>([[at, 'it could not be saved just now']]))
  const on = was.filter(x => !no.has(x.b.id) && !no.has(at))
  const back = async () => {
    for (const v of new Set(on.map(x => x.v!))) await d.change(on.filter(x => x.v === v).map(x => x.b), what, v)
    return isAll ? 'Each is back on what it had before.' : `Back to ${name(on[0]!.v!)}.`
  }
  m.said.set(at, { text: on.length === 0 ? `Not changed: ${[...no.values()][0] ?? 'the app did not take it'}.` : `Changed to ${name(value)}${isAll ? ` for ${some(on.length)}` : ''}.`, isBad: on.length === 0, at: await $.clock.now(), ...(on.length ? { back } : {}) })
  d.redraw()
}
