// Letters of any size. The app's own text stops at its title size, which is small on a very wide panel,
// so the figures that count there are drawn as a picture, with the same words as its description.

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** The room one letter takes, as a share of the letter size, in bold. On the large side, so nothing is cut off. */
function room(ch: string): number {
  if (/\p{M}|\u200d|\ufe0f/u.test(ch)) return 0
  if (/[iljtfrI.,:;'|!()[\] ]/.test(ch)) return 0.38
  if (/[mwMW@%—…]/.test(ch)) return 0.96
  if (/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uff00-\uff60]|\p{Extended_Pictographic}/u.test(ch)) return 1.3
  if (/[A-Z]/.test(ch)) return 0.72
  // Marks such as a ring or a tick.
  if (/[\p{S}\u2190-\u27bf]/u.test(ch)) return 1.1
  return 0.62
}
export const breadth = (text: string, size: number): number => Math.ceil([...text].reduce((n, ch) => n + room(ch), 0) * size)

/** The text, or as much of its start as fits, with a sign that there is more. */
export function fit(text: string, size: number, width: number): string {
  if (breadth(text, size) <= width) return text
  const letters = [...text]
  while (letters.length > 1 && breadth(letters.join('') + '…', size) > width) letters.pop()
  return letters.join('').trimEnd() + '…'
}

export type Line = { size: number; width: number; color: string; end?: boolean; mid?: boolean; weight?: number }
/** One line of letters, ready for the app's Svg. The description keeps the whole text. */
export function letters(text: string, { size, width, color, end, weight = 700 }: Line): { source: string; alt: string; width: number; height: number } {
  const height = Math.round(size * 1.35)
  return {
    source: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><text x="${end ? width : 0}" y="${Math.round(size * 1.02)}"${end ? ' text-anchor="end"' : ''} font-family="'Segoe UI',system-ui,-apple-system,sans-serif" font-size="${size}" font-weight="${weight}" fill="${color}" style="font-variant-numeric:tabular-nums">${esc(fit(text, size, width))}</text></svg>`,
    alt: text, width, height,
  }
}

/** The words in lines no wider than the room. What does not fit in the last line ends with a sign that there is more. */
export function lined(text: string, size: number, width: number, most: number): string[] {
  const words = text.split(/\s+/).filter(Boolean), lines: string[] = []
  let line = ''
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i]!
    if (breadth(next, size) <= width) { line = next; continue }
    if (lines.length + 1 >= most) return [...lines, fit(line ? `${line} ${words.slice(i).join(' ')}` : words.slice(i).join(' '), size, width)]
    if (line) { lines.push(line); line = ''; i--; continue }
    // One word longer than a whole line, such as a path, goes on in the next.
    let n = 1
    const letters = [...words[i]!]
    while (n < letters.length && breadth(letters.slice(0, n + 1).join(''), size) <= width) n++
    lines.push(letters.slice(0, n).join(''))
    words[i] = letters.slice(n).join('')
    if (words[i]) i--
  }
  return line ? [...lines, line] : lines
}
export function wrapped(text: string, { size, width, color, end, mid, weight = 400 }: Line, most: number): { source: string; alt: string; width: number; height: number } {
  const lines = lined(text, size, width, most), step = Math.round(size * 1.35), height = step * Math.max(1, lines.length)
  return {
    source: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><g font-family="'Segoe UI',system-ui,-apple-system,sans-serif" font-size="${size}" font-weight="${weight}" fill="${color}" style="font-variant-numeric:tabular-nums">${lines.map((l, i) => `<text x="${end ? width : mid ? width / 2 : 0}" y="${i * step + Math.round(size * 1.02)}"${end ? ' text-anchor="end"' : mid ? ' text-anchor="middle"' : ''}>${esc(l)}</text>`).join('')}</g></svg>`,
    alt: text, width, height,
  }
}
