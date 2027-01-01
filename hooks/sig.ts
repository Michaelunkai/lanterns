// What a drawing looks like, as one text: every visible property once, and nothing of what its buttons do.
export function sigOf(tree: unknown): string {
  const out: string[] = []
  const walk = (x: any): void => {
    if (x === null || x === undefined || x === false) return
    if (typeof x !== 'object') return void out.push(String(x))
    if (Array.isArray(x)) { for (const y of x) walk(y); return }
    out.push('<', String(x.type ?? ''))
    const p = x.props ?? {}
    for (const k in p) if (k !== 'children' && typeof p[k] !== 'function') out.push(k, typeof p[k] === 'object' ? JSON.stringify(p[k]) : String(p[k]))
    walk(x.children ?? p.children)
    out.push('>')
  }
  walk(tree)
  return out.join('\u0001')
}
