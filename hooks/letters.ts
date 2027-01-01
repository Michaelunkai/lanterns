// Letters of any size. The app's own text stops at its title size, which is small on a very wide panel,
// so the figures that count there are drawn as a picture, with the same words as its description.

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * The room one letter takes, as a share of the letter size. Measured in bold Segoe UI, the widest face used here, and
 * rounded up a little: nothing is cut off, and nothing is shortened that would have fitted.
 */
const ROOM: [number, string][] = [
  [0.31, " ,.:;·ijl'’"], [0.34, 'I`!|'], [0.41, '()[]{}ftr-_'], [0.47, 's?*/\\J'], [0.53, 'cz"–LF'], [0.58, 'Eayevkx'], [0.6, 'S$0123456789T'],
  [0.65, '#YZhnuPdgoqCbp●'], [0.69, 'BKRXV'], [0.75, 'A+<=>^~GUD'], [0.8, 'OQH'], [0.87, 'Nw&'], [0.94, 'm%▸▾○'], [1.03, 'M@W…—'],
]
const SIZES = new Map(ROOM.flatMap(([n, l]) => [...l].map(ch => [ch, n] as [string, number])))
function room(ch: string): number {
  const known = SIZES.get(ch)
  if (known !== undefined) return known
  if (/\p{M}|\u200d|\ufe0f/u.test(ch)) return 0
  if (/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uff00-\uff60]|\p{Extended_Pictographic}/u.test(ch)) return 1.3
  // Marks such as a ring or a tick.
  if (/[\p{S}\u2190-\u27bf]/u.test(ch)) return 1.1
  return /\p{Lu}/u.test(ch) ? 0.8 : 0.68
}
const sum = (text: string): number => { let n = 0; for (const ch of text) n += room(ch); return n }
/** `weight`: up to 600 the letters are narrower, and plain ones narrower still. Running text in plain letters measures 0.87 to 0.88. */
const share = (weight: number) => (weight < 500 ? 0.91 : weight <= 600 ? 0.94 : 1)
export const breadth = (text: string, size: number, weight = 700): number => Math.ceil(sum(text) * size * share(weight))

/** The text, or as much of its start as fits, with a sign that there is more. */
export function fit(text: string, size: number, width: number, weight = 700): string {
  if (breadth(text, size, weight) <= width) return text
  // One look at each letter: this runs for every text of every session at every drawing.
  const most = width / (size * share(weight)) - room('…')
  let n = 0, out = ''
  for (const ch of text) { n += room(ch); if (n > most && out !== '') break; out += ch }
  return out.trimEnd() + '…'
}

export type Line = { size: number; width: number; color: string; end?: boolean; mid?: boolean; weight?: number }
/** One line of letters, ready for the app's Svg. The description keeps the whole text. */
export function letters(text: string, { size, width, color, end, weight = 700 }: Line): { source: string; alt: string; width: number; height: number } {
  const height = Math.round(size * 1.35)
  return {
    source: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><text x="${end ? width : 0}" y="${Math.round(size * 1.02)}"${end ? ' text-anchor="end"' : ''} font-family="'Segoe UI',system-ui,-apple-system,sans-serif" font-size="${size}" font-weight="${weight}" fill="${color}" style="font-variant-numeric:tabular-nums">${esc(fit(text, size, width, weight))}</text></svg>`,
    alt: text, width, height,
  }
}

/** The words in lines no wider than the room. What does not fit in the last line ends with a sign that there is more. */
export function lined(text: string, size: number, width: number, most: number, weight = 700): string[] {
  const words = text.split(/\s+/).filter(Boolean), lines: string[] = []
  let line = ''
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i]!
    if (breadth(next, size, weight) <= width) { line = next; continue }
    if (lines.length + 1 >= most) return [...lines, fit(line ? `${line} ${words.slice(i).join(' ')}` : words.slice(i).join(' '), size, width, weight)]
    if (line) { lines.push(line); line = ''; i--; continue }
    // One word longer than a whole line, such as a path, goes on in the next.
    let n = 1
    const letters = [...words[i]!]
    while (n < letters.length && breadth(letters.slice(0, n + 1).join(''), size, weight) <= width) n++
    lines.push(letters.slice(0, n).join(''))
    words[i] = letters.slice(n).join('')
    if (words[i]) i--
  }
  return line ? [...lines, line] : lines
}
export function wrapped(text: string, { size, width, color, end, mid, weight = 400 }: Line, most: number): { source: string; alt: string; width: number; height: number } {
  const lines = lined(text, size, width, most, weight), step = Math.round(size * 1.35), height = step * Math.max(1, lines.length)
  return {
    source: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><g font-family="'Segoe UI',system-ui,-apple-system,sans-serif" font-size="${size}" font-weight="${weight}" fill="${color}" style="font-variant-numeric:tabular-nums">${lines.map((l, i) => `<text x="${end ? width : mid ? width / 2 : 0}" y="${i * step + Math.round(size * 1.02)}"${end ? ' text-anchor="end"' : mid ? ' text-anchor="middle"' : ''}>${esc(l)}</text>`).join('')}</g></svg>`,
    alt: text, width, height,
  }
}
