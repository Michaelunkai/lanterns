// Model and effort as buttons: what is on is named in full, and one press changes it. Plain functions.

import { modelLabel, parse } from './models'

export type Dial = { options: { value: string; label: string }[]; value: string }

/** The name of one model id, with its 1M context where the id says so. */
export const exactName = (id: string, label: string) => (parse(id)?.major === undefined ? label : modelLabel(id) + (/\[1m\]/i.test(id) ? ' (1M)' : ''))
/** Of two ids for one session, the one that says which version. */
export const moreExact = (a: string | undefined, b: string | undefined) => (a && (parse(a)?.major !== undefined || parse(b)?.major === undefined) ? a : b ?? a)

/** A heading with what is on now, and a button for each choice. With nothing shared or known, the choice with an empty value says so. */
export function dial(ui: any, pill: (key: string, label: string, onPress: () => void, isMain?: boolean) => any, key: string, label: string, d: Dial, onSelect: (v: string) => void, heading: (text: string) => any) {
  const { Box } = ui
  const on = d.options.find(o => o.value === d.value)?.label ?? ''
  // In a terminal the heading and its choices stand in one row.
  if (ui.isTerminal) return Box({ key, flexDirection: 'row', flexWrap: 'wrap', columnGap: 1, children: [Box({ flexShrink: 0, children: [heading(label)] }), ...d.options.map(o => Box({ flexShrink: 0, children: [o.value === '' ? heading(o.label) : pill(`${key}=${o.value}`, o.label, () => { if (o.value !== d.value) onSelect(o.value) }, o.value === d.value)] }))] })
  return Box({ key, flexDirection: 'column', rowGap: 'xs', minWidth: 0, children: [
    heading(`${label}: ${on}`),
    Box({ flexDirection: 'row', flexWrap: 'wrap', columnGap: 'xs', rowGap: 'xs', children: d.options.filter(o => o.value !== '').map(o => pill(`${key}=${o.value}`, o.label, () => { if (o.value !== d.value) onSelect(o.value) }, o.value === d.value)) }),
  ] })
}
