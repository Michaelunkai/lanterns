// The buttons of moves.ts: a calm row on each card, the rest behind its "More", and one row above the cards.
import type { Beat } from './beat'
import type { Mood } from './figures'
import { aimed, isShown, SHOWS, SORTS, stepKey, troubleOf, type Move, type Moves } from './moves'

type Kit = { ui: any; T: (text: string, p?: Record<string, unknown>) => any; row: (c: any[], p?: any) => any; col: (c: any[], p?: any) => any; pill: (key: string, label: string, onPress: () => void, isMain?: boolean, more?: Record<string, unknown>) => any; c: Record<string, string>; /** A row of buttons with its name before it. */ lane?: (name: string, buttons: any[]) => any }
type Act = (p: Move) => void

const wrap = { flexWrap: 'wrap', columnGap: 'xs', rowGap: 'xs' }
const boxed = (k: Kit, children: any[], key: string) => k.col(children, { key, rowGap: 'xs', backgroundColor: k.c.lift, borderStyle: 'round', borderColor: k.c.line, paddingX: 'md', paddingY: 'sm' })
const field = (k: Kit, key: string, placeholder: string, submitLabel: string, go: (text: string) => void, more: Record<string, unknown> = {}) =>
  k.ui.Input({ key, label: '', placeholder, submitLabel, ...more, onSubmit: (text: string) => { if (text.trim()) go(text) } })

/** What the last press here did, or why it did not, with Undo where there is one. */
export function saidLine(k: Kit, m: Moves, at: string, act: Act, isNewest = false): any {
  const s = m.said.get(at)
  return s && k.row([
    k.ui.Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [k.T(s.text, { size: 'footnote', color: s.isBad ? k.c.slow : k.c.soft })] }),
    s.back && k.ui.Box({ flexShrink: 0, children: [k.pill(`mv-undo-${at}`, 'Undo', () => act({ do: 'undo', at }), false, isNewest ? { hotkey: 'u' } : {})] }),
  ])
}
/** The one that `u` takes back: the last press that has an Undo. */
export const newest = (m: Moves): string | undefined => [...m.said].filter(([, s]) => s.back).sort(([, a], [, b]) => b.at - a.at)[0]?.[0]

/** Above the cards: which are shown, in what order, one demand for several, and a new session. */
export function topRow(k: Kit, m: Moves, list: { b: Beat; mood: Mood }[], hidden: number, act: Act): any {
  const { pill, row, col, T, c } = k
  const n = (show: (typeof SHOWS)[number][0]) => (show === 'need' ? list.filter(s => s.mood === 'ask').length : list.filter(s => (show === 'every' || s.mood !== 'ask') && isShown(s.mood, show)).length)
  const at = SORTS.findIndex(([s]) => s === m.view.sort), next = SORTS[(at + 1) % SORTS.length]![0]
  const keys: Record<string, string> = { every: 'a', need: 'n', work: 'w', held: 'p' }
  const last = newest(m)
  // With names before the rows: which are shown, and apart from that what you can start.
  const rowsOf = (all: any[]) => (k.lane ? [k.lane('Show', all.slice(0, list.length > 1 ? SHOWS.length : 0)), k.lane('Sessions', all.slice(list.length > 1 ? SHOWS.length : 0))] : [row(all, wrap)])
  const kept = m.said.get('start')?.kept, unsent = m.said.get('many')?.kept
  return col([
    ...rowsOf([
      ...(list.length > 1 ? SHOWS.map(([show, name]) => pill(`mv-show-${show}`, `${name} ${n(show)}`, () => act({ do: 'show', show }), m.view.show === show, { hotkey: keys[show] })) : []),
      list.length > 1 && pill('mv-sort', `Order: ${SORTS[at]![1].toLowerCase()}`, () => act({ do: 'sort', sort: next }), false, { hotkey: 'o' }),
      list.length > 1 && pill('mv-many', 'Tell several', () => act({ do: 'box', box: 'many' }), m.box === 'many', { hotkey: 't' }),
      pill('mv-start', 'New session', () => act({ do: 'box', box: 'start' }), m.box === 'start', { hotkey: 's' }),
    ].filter(Boolean)),
    m.box !== '' && T('On the keyboard, once you have clicked the panel: Tab goes from button to button and Enter presses. A all, N needs you, W working, P paused, O order, T tell several, S new session, U undo.', { size: 'caption', color: c.faint }),
    hidden > 0 && T(`${hidden} not shown: you chose "${SHOWS.find(([s]) => s === m.view.show)![1]}". One that needs you always shows.`, { size: 'caption', color: c.faint }),
    saidLine(k, m, '', act, last === ''),
    m.box === 'many' && boxed(k, [
      T('The same demand for several sessions', { size: 'footnote', weight: 'semibold', color: c.text }),
      row([pill('mv-tick-every', list.every(s => m.ticked.has(s.b.id)) ? 'Tick none' : 'Tick all', () => act({ do: 'tick', ids: list.map(s => s.b.id) })), ...list.map(s => pill(`mv-tick-${s.b.id}`, `${m.ticked.has(s.b.id) ? '✓ ' : ''}${s.b.title.slice(0, 40)}`, () => act({ do: 'tick', ids: [s.b.id] }), m.ticked.has(s.b.id)))], wrap),
      field(k, `mv-tell-${m.n}`, 'What should they all do?', 'Send', text => act({ do: 'tell', list: list.filter(s => m.ticked.has(s.b.id)).map(s => s.b), text }), { rows: 2 }),
      unsent !== undefined && row([T(unsent, { size: 'footnote', color: c.text, maxLines: 4 }), pill('mv-tell-kept', 'Send it', () => act({ do: 'tell', list: list.filter(s => m.ticked.has(s.b.id)).map(s => s.b), text: unsent }))]),
      T('Each session gets it once, at its next action. Undo works until a session has read it.', { size: 'caption', color: c.faint }),
    ], 'mv-box-many'),
    saidLine(k, m, 'many', act, last === 'many'),
    m.box === 'start' && boxed(k, [
      T('Start a new session', { size: 'footnote', weight: 'semibold', color: c.text }),
      field(k, `mv-new-${m.n}`, 'What should it do?', 'Prepare', text => act({ do: 'start', text }), { rows: 3 }),
      T(k.ui.isTerminal ? 'It opens beside this session, in a split pane of the same tab, and begins at once.' : 'The app starts a session only from a message you send. This puts your task into the message box of this session, and you press Enter there.', { size: 'caption', color: c.faint }),
      m.saved.length > 0 && row([T('From a handoff of:', { size: 'caption' }), ...m.saved.map((name, i) => pill(`mv-saved-${i}`, name.slice(0, 40), () => act({ do: 'saved', text: name })))], wrap),
      field(k, `mv-name-${m.n}`, 'Or the name of a saved handoff', 'Prepare', text => act({ do: 'saved', text })),
    ], 'mv-box-start'),
    saidLine(k, m, 'start', act, last === 'start'),
    kept !== undefined && m.said.get('start')?.isBad && row([T(kept, { size: 'caption', color: c.text, maxLines: 6 }), pill('copy-start', 'Copy', () => act({ do: 'copy-kept' }))]),
  ], { rowGap: 'xs' })
}

/** On every card: open it, copy its last answer, and the way to the rest. */
export const toolRow = (k: Kit, m: Moves, b: Beat, visit: any, act: Act, isShort = false): any => k.row([
  visit,
  !isShort && k.pill(`copy-said-${b.id}`, 'Copy answer', () => act({ do: 'copy', b })),
  k.pill(`mv-more-${b.id}`, m.more === b.id ? 'Less' : 'More', () => act({ do: 'more', id: b.id })),
], wrap)

/** Under the head of a card: what goes wrong in it with the press that helps, and what your last press did. */
export function news(k: Kit, m: Moves, b: Beat, now: number, act: Act): any[] {
  const t = troubleOf(b, now)
  return [
    t && k.row([
      k.ui.Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [k.T(`${t.why}.${t.fix === 'unstick' ? ' The reply is stopped for good.' : ''}`, { size: 'footnote', weight: 'semibold', color: k.c.slow, maxLines: 4 })] }),
      k.ui.Box({ flexShrink: 0, children: [k.pill(`mv-fix-${b.id}`, t.label, () => act({ do: 'fix', b, trouble: t }))] }),
    ]),
    saidLine(k, m, b.id, act, newest(m) === b.id),
  ].filter(Boolean)
}

/** Behind "More": the steps, the reply, and its place, name and pin. `ids`: the cards as they stand. */
export function moreBox(k: Kit, m: Moves, b: Beat, ids: string[], act: Act): any {
  if (m.more !== b.id) return undefined
  const { pill, row, T, c } = k
  const step = aimed(b, m.aim.get(b.id)), at = step ? b.steps.indexOf(step) : -1
  const to = (i: number) => () => act({ do: 'aim', id: b.id, step: stepKey(b.steps[i]!) })
  const isPinned = m.isPinned(b)
  return boxed(k, [
    step && T(`Step ${at + 1} of ${b.steps.length}${step.status === 'skip' ? ' (skipped)' : step.status === 'done' ? ' (done)' : step.status === 'now' ? ' (under way)' : ''}: ${step.text}`, { size: 'footnote', color: c.text, maxLines: 3 }),
    step && row([
      at > 0 && pill(`mv-back-${b.id}`, 'Step before', to(at - 1)), at < b.steps.length - 1 && pill(`mv-next-${b.id}`, 'Next step', to(at + 1)),
      (step.status === 'now' || step.status === 'todo') && pill(`mv-skip-${b.id}`, 'Skip this step', () => act({ do: 'skip', b, step })), step.status !== 'todo' && pill(`mv-redo-${b.id}`, 'Do it again', () => act({ do: 'redo', b, step })),
    ], wrap),
    row([
      b.state === 'work' && pill(`mv-stop-${b.id}`, 'Stop this reply', () => act({ do: 'stop', b })),
      pill(`copy-more-${b.id}`, 'Copy last answer', () => act({ do: 'copy', b })),
      pill(`mv-pin-${b.id}`, isPinned ? 'Unpin' : 'Pin', () => act({ do: 'pin', b, isOn: !isPinned })),
      ids.length > 1 && pill(`mv-up-${b.id}`, 'Move up', () => act({ do: 'shift', b, by: -1, ids })), ids.length > 1 && pill(`mv-down-${b.id}`, 'Move down', () => act({ do: 'shift', b, by: 1, ids })),
    ], wrap),
    field(k, `mv-name-${b.id}-${m.n}`, `New name for "${b.title.slice(0, 50)}"`, 'Rename', text => act({ do: 'rename', b, text })),
    !b.term && field(k, `mv-section-${b.id}-${m.n}`, "Put it under a section of the app's sidebar", 'Move', text => act({ do: 'section', b, text })),
    T('A stopped reply and a handoff cannot be undone. Everything else here has Undo for a minute. The app may ask you before it renames, pins or moves a session.', { size: 'caption', color: c.faint }),
  ], `mv-box-${b.id}`)
}
