// How long a reply runs, from your own past ones: how long your message is, whether it opens the
// session, how long the reply before it ran, which command it calls, and what replies to messages with
// the same words took. Only numbers are kept, never text.
import { kindOf, wordsOf, type Learned } from './estimate'

/** What is known of a message when it comes in. `n`: log of its length. `f`: it opens the session. `p`: log ms of the reply before. `c`: the command it calls. */
export type Asked = { k: number; w: number[]; n?: number; f?: 0 | 1; p?: number; c?: number }
export type Talk = Asked & { y: number }

/** Fewer past replies than this say too little, and the plain average is used. */
export const TALKS = 12
const KEPT = 400

const COMMAND = /<command-(?:message|name)>\s*\/?([^<]+)<|^\s*\/([\w:-]+)/
export function askedOf(text: string, isFirst: boolean, before?: number): Asked {
  const m = COMMAND.exec(text)
  const name = m?.[1] ?? m?.[2]
  const bare = text.replace(/<command-(message|name)>[^<]*<\/command-\1>/g, ' ').replace(/<[^>]+>/g, ' ').trim()
  return {
    k: kindOf(bare), w: wordsOf(bare), n: Math.log(1 + bare.length), f: isFirst ? 1 : 0,
    ...(before !== undefined && before >= 3000 ? { p: Math.log(before) } : {}),
    // The words the engine makes of a name are numbers already.
    ...(name ? { c: wordsOf(name.split(':').pop()!)[0] ?? 0 } : {}),
  }
}
export function learnTalk(l: Learned, ms: number, asked: Asked): Learned {
  if (ms < 3000) return l
  const y = Math.log(ms)
  // A copy of a session carries the same replies again.
  if (l.talks?.some(x => x.y === y && x.n === asked.n)) return l
  return { ...l, talks: [...(l.talks ?? []), { ...asked, y }].slice(-KEPT) }
}

const factsOf = (x: Asked) => [1, (x.n ?? 5) - 5, x.f ?? 0, x.p === undefined ? 0 : x.p - 12.5, x.c === undefined ? 0 : 1]
/** Solves a small, well-behaved set of equations. */
function solve(rows: number[][], b: number[]): number[] {
  const n = b.length
  const a = rows.map((r, i) => [...r, b[i]!])
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const f = a[j]![i]! / a[i]![i]!
    for (let k = i; k <= n; k++) a[j]![k]! -= f * a[i]![k]!
  }
  const x = Array<number>(n).fill(0)
  for (let i = n - 1; i >= 0; i--) {
    let v = a[i]![n]!
    for (let k = i + 1; k < n; k++) v -= a[i]![k]! * x[k]!
    x[i] = v / a[i]![i]!
  }
  return x
}

type Prior = { mean: (x: Asked) => number; sd: number; n: number }
const cache = new WeakMap<Learned, Prior>()
/** `mu`: the log length to lean on while there is little. */
export function talkPrior(l: Learned, mu: number): Prior | undefined {
  const all = l.talks ?? []
  if (all.length < TALKS) return undefined
  const hit = cache.get(l)
  if (hit) return hit
  const x = all.map(factsOf)
  const d = 5
  const a = Array.from({ length: d }, (_, i) => Array.from({ length: d }, (_, j) => (i !== j ? 0 : i === 0 ? 4 : 8)))
  const b = [4 * mu, 0, 0, 0, 0]
  x.forEach((r, n) => { for (let i = 0; i < d; i++) { b[i]! += r[i]! * all[n]!.y; for (let j = 0; j < d; j++) a[i]![j]! += r[i]! * r[j]! } })
  const beta = solve(a, b)
  const line = (r: number[]) => r.reduce((s, v, i) => s + v * beta[i]!, 0)
  const off = all.map((t, i) => t.y - line(x[i]!))
  const near = (q: Asked, skip = -1) => {
    let top = 0
    let low = 3
    all.forEach((t, i) => {
      if (i === skip) return
      const same = q.w.length ? t.w.filter(v => q.w.includes(v)).length / Math.sqrt(q.w.length * Math.max(1, t.w.length)) : 0
      const g = 2 * same * same + (q.c !== undefined && q.c === t.c ? 0.5 : 0)
      top += g * off[i]!
      low += g
    })
    return top / low
  }
  // Its spread is what is left over when each reply is told from the others.
  const miss = all.map((t, i) => off[i]! - near(t, i))
  const sd = Math.sqrt((8 * 1.2 ** 2 + miss.reduce((s, v) => s + v * v, 0)) / (8 + all.length))
  const p = { mean: (q: Asked) => line(factsOf(q)) + near(q), sd, n: all.length }
  cache.set(l, p)
  return p
}
