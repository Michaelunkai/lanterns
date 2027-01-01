// Which model and effort a session uses, and what it could change to. Plain functions.

export type Choice = { id: string; label: string; levels?: string[] }
/** What you asked one session to change to. `no`: why a part of it was not done. */
export type Want = { model?: string; effort?: string; at: number; no?: string; /** What it ran on when you asked, to notice a change made elsewhere. */ was?: { model?: string; effort?: string }; /** The app took the model on, so it can run here. */ isOk?: boolean; isTold?: boolean }

export const LEVELS = ['low', 'medium', 'high', 'xhigh', 'max']
export const levelName = (l: string | undefined) => (l === undefined || l === '' ? '' : l === 'xhigh' ? 'Extra high' : l[0]!.toUpperCase() + l.slice(1))

type Id = { family: string; major?: number; minor?: number }
export function parse(id: string | undefined): Id | undefined {
  const m = /(opus|sonnet|haiku|fable)(?:-(\d{1,2})(?!\d))?(?:-(\d{1,2})(?!\d))?/i.exec(id ?? '')
  return m ? { family: m[1]!.toLowerCase(), major: m[2] ? Number(m[2]) : undefined, minor: m[3] ? Number(m[3]) : undefined } : undefined
}
/** One model under two spellings: a date, a context size or a bare family name do not make it another. */
export function isSame(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false
  if (a === b) return true
  const x = parse(a), y = parse(b)
  if (!x || !y || x.family !== y.family) return false
  return x.major === undefined || y.major === undefined || (x.major === y.major && (x.minor ?? 0) === (y.minor ?? 0))
}
export function modelLabel(id: string | undefined): string {
  const p = parse(id)
  if (!p) return id ? id.replace(/^claude-/, '').slice(0, 24) : ''
  const name = p.family[0]!.toUpperCase() + p.family.slice(1)
  return p.major === undefined ? `${name} ${newest.get(p.family) ?? ''}`.trim() : `${name} ${p.major}${p.minor !== undefined ? '.' + p.minor : ''}`
}
/** The version a bare family name stands for: the newest released, or a newer one seen on this computer. */
const newest = new Map([['fable', '5.2'], ['opus', '5.6'], ['sonnet', '5.6'], ['haiku', '5.5']])
export function sawModel(id: string | undefined) {
  const p = parse(id)
  if (p?.major !== undefined && v(p) > Number(newest.get(p.family) ?? 0)) newest.set(p.family, `${p.major}${p.minor !== undefined ? '.' + p.minor : ''}`)
}
/** The name a request takes: "haiku" alone is no model there. One that is full already stays as it is. */
export function fullId(id: string): string {
  const p = parse(id)
  if (!p || /^claude-/.test(id)) return id
  const n = p.major === undefined ? newest.get(p.family) : p.minor === undefined ? `${p.major}` : `${p.major}.${p.minor}`
  return n ? `claude-${p.family}-${n.replace('.', '-')}` : id
}
const v = (p: Id) => (p.major === undefined ? 99 : p.major + (p.minor ?? 0) / 10)
/** The levels a model takes, as Claude Code's own documentation lists them. None: it has no effort setting. */
export function levelsOf(id: string | undefined, said?: Choice[]): string[] {
  const own = said?.find(c => c.levels && isSame(c.id, id))?.levels
  if (own) return own
  const p = parse(id)
  if (!p) return []
  if (p.family === 'fable') return LEVELS
  if (p.family === 'opus' && v(p) >= 4.7) return LEVELS
  if (p.family === 'sonnet' && v(p) >= 5) return LEVELS
  if (p.family === 'haiku') return v(p) >= 5.5 ? LEVELS : []
  return v(p) >= 4.6 ? ['low', 'medium', 'high', 'max'] : []
}
/** These take the level with a message, so a change needs one to reach a reply under way. They also keep what they had read. */
export function isPerMessage(id: string | undefined): boolean {
  const p = parse(id)
  return p !== undefined && (p.family === 'fable' ? v(p) >= 5.1 : v(p) >= 5.5)
}

/** The models the app names in an answer of its own, wherever it puts them. */
export function choicesIn(j: any): Choice[] {
  const out: Choice[] = []
  for (const [k, list] of Object.entries(j ?? {})) {
    if (!/models?$|modelOptions$/i.test(k) || !Array.isArray(list)) continue
    for (const x of list as any[]) {
      const id = typeof x === 'string' ? x : x?.id ?? x?.value ?? x?.model
      if (typeof id !== 'string' || !parse(id) || x?.disabled === true || x?.isDisabled === true || out.some(c => c.id === id)) continue
      const levels = x?.supportedEffortLevels ?? x?.effortLevels ?? x?.efforts
      out.push({ id, label: String(x?.label ?? x?.displayName ?? x?.name ?? modelLabel(id)), ...(Array.isArray(levels) ? { levels: levels.map(String) } : {}) })
    }
  }
  return out
}
/** What to offer: the app's own list, or else what your sessions have run on and the newest of each family. */
export function offer(said: Choice[], used: string[], refused: string[]): Choice[] {
  for (const id of [...used, ...said.map(c => c.id)]) sawModel(id)
  // Every button names one model exactly, and each model has one button: the plain id before a 1M or plan variant.
  const plain = (c: Choice) => (/\[1m\]|plan/i.test(c.id) ? 1 : 0)
  const out: Choice[] = []
  for (const c of [...said].sort((a, b) => plain(a) - plain(b))) if (!out.some(o => o.label === modelLabel(c.id))) out.push(parse(c.id) ? { ...c, label: modelLabel(c.id) } : c)
  if (said.length === 0) {
    for (const id of used) if (parse(id) && !out.some(c => isSame(c.id, id))) out.push({ id, label: modelLabel(id) })
    out.sort((a, b) => modelLabel(a.id).localeCompare(modelLabel(b.id)))
    for (const f of ['fable', 'opus', 'sonnet', 'haiku']) if (!out.some(c => parse(c.id)?.family === f)) out.push({ id: f, label: modelLabel(f) })
  }
  return out.filter(c => !refused.includes(c.id))
}
