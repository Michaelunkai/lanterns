// Model and effort as buttons: what is on is named in full, and one press changes it. Plain functions.

import { modelLabel, parse } from './models'

export type Dial = { options: { value: string; label: string }[]; value: string }

/** The name of one model id, with its 1M context where the id says so. */
export const exactName = (id: string, label: string) => (parse(id)?.major === undefined ? label : modelLabel(id) + (/\[1m\]/i.test(id) ? ' (1M)' : ''))
/** Of two ids for one session, the one that says which version. */
export const moreExact = (a: string | undefined, b: string | undefined) => (a && (parse(a)?.major !== undefined || parse(b)?.major === undefined) ? a : b ?? a)

/**
 * A dropdown: one button that names what is on, and its choices right below it once it is pressed. A choice folds it
 * again. Claude Code has one of its own on the desktop only, in small type; this one is the same in a terminal.
 */
export function menu(ui: any, pill: (key: string, label: string, onPress: () => void, isMain?: boolean) => any, key: string, d: Dial, isOpen: boolean, flip: () => void, onSelect: (v: string) => void, plain: (text: string) => any, edge: string) {
  const { Box } = ui
  const on = d.options.find(o => o.value === d.value)?.label ?? '', choices = d.options.filter(o => o.value !== '')
  if (choices.length === 0) return Box({ key, flexShrink: 0, children: [plain(on)] })
  const wide = Math.max(...choices.map(o => o.label.length))
  return Box({ key, flexDirection: 'column', alignItems: 'flex-start', flexShrink: 0, children: [
    pill(`dd-${key}`, `${on} ${isOpen ? '▴' : '▾'}`, flip, isOpen),
    ...(isOpen ? [Box({ key: `menu-${key}`, flexDirection: 'column', borderStyle: 'round', borderColor: edge, ...(ui.isTerminal ? {} : { paddingX: 'xs', paddingY: 'xs', rowGap: 'xs' }), children: choices.map(o => pill(`${key}=${o.value}`, ui.isTerminal ? `${o.value === d.value ? '✓' : ' '} ${o.label.padEnd(wide)}` : `${o.value === d.value ? '✓ ' : ''}${o.label}`, () => { flip(); if (o.value !== d.value) onSelect(o.value) }, o.value === d.value)) })] : []),
  ] })
}
