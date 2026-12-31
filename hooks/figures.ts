// The lantern spirits: original drawings, one per session, as small animated SVGs.
// A drawing depends only on the spirit, its mood and its progress, never on the clock,
// so a redraw every second leaves a running animation alone.

export type Mood = 'work' | 'ask' | 'rest' | 'done' | 'plain' | 'hold'
export type Look = 'dark' | 'light'

type Spirit = { name: string; a: string; b: string; c: string; ink: string }
/** a: lit top, b: body, c: deep edge and glow. */
export const SPIRITS: Spirit[] = [
  { name: 'Wisp', a: '#C9F7FF', b: '#54D3F2', c: '#1C7FC4', ink: '#0B2C45' },
  { name: 'Bloom', a: '#FFE0F0', b: '#FF8FC4', c: '#C63C8B', ink: '#4A1035' },
  { name: 'Moss', a: '#E9FFD0', b: '#93DC6B', c: '#3C8F4B', ink: '#15361C' },
  { name: 'Ember', a: '#FFF0C2', b: '#FFB04D', c: '#DD5B2B', ink: '#4C1B0A' },
  { name: 'Dusk', a: '#EBE0FF', b: '#AE92FF', c: '#6447D6', ink: '#24145C' },
  { name: 'Tide', a: '#D3FFF1', b: '#4FDDB9', c: '#12868A', ink: '#063A3D' },
  { name: 'Frost', a: '#F4F8FF', b: '#A9C3F5', c: '#5272BF', ink: '#182A57' },
  { name: 'Rust', a: '#FFE4D6', b: '#F5907A', c: '#B23F55', ink: '#470F20' },
]

// Eight silhouettes on a 64 x 64 board, body centred near (32, 35).
const BODY: string[] = [
  // Wisp: a drop of light with a curled tip
  'M33 9C36 16 49 23 49 37C49 47 41 53 32 53C23 53 15 47 15 37C15 25 27 21 29 14C30 11 31 9 33 9Z',
  // Bloom: a five-lobed flower
  'M32 14C38 9 46 14 44 21C52 21 55 31 48 35C53 42 46 51 39 48C36 54 28 54 25 48C18 51 11 42 16 35C9 31 12 21 20 21C18 14 26 9 32 14Z',
  // Moss: a low dome
  'M12 42C12 27 20 18 32 18C44 18 52 27 52 42C52 50 46 53 32 53C18 53 12 50 12 42Z',
  // Ember: a small flame
  'M31 8C33 16 41 18 45 26C50 36 47 52 32 53C17 52 14 38 19 28C21 31 23 32 25 31C24 22 27 14 31 8Z',
  // Dusk: a moth-soft diamond
  'M32 12C38 18 50 22 51 33C51 44 42 53 32 53C22 53 13 44 13 33C14 22 26 18 32 12Z',
  // Tide: a jelly bell
  'M13 36C13 22 21 14 32 14C43 14 51 22 51 36C51 40 48 42 45 40C42 38 40 42 37 43C34 44 30 44 27 43C24 42 22 38 19 40C16 42 13 40 13 36Z',
  // Frost: a rounded crystal
  'M32 10C34 10 36 11 37 13L49 27C51 30 51 34 49 37L38 51C35 54 29 54 26 51L15 37C13 34 13 30 15 27L27 13C28 11 30 10 32 10Z',
  // Rust: a paper lantern
  'M21 18C24 15 40 15 43 18C52 24 52 44 43 50C40 53 24 53 21 50C12 44 12 24 21 18Z',
]
// What makes each one itself, drawn behind (0) or in front (1) of its body.
const EXTRA = (k: number, s: Spirit): [string, string] => {
  const L = `stroke="${s.c}" stroke-width="2.2" stroke-linecap="round" fill="none"`
  switch (k) {
    case 0:
      return ['', `<circle cx="34" cy="8" r="2.6" fill="${s.a}"/>`]
    case 1:
      return ['', `<circle cx="32" cy="34" r="14.5" fill="${s.a}" opacity=".5"/>`]
    case 2:
      return [`<path d="M32 20C32 14 30 11 27 9" ${L}/><path d="M27 10C21 11 18 7 18 4C24 3 28 5 27 10Z" fill="${s.b}"/><path d="M31 14C33 9 38 8 42 10C40 15 36 16 31 14Z" fill="${s.a}"/>`, '']
    case 3:
      return ['', `<path d="M32 30C36 36 41 39 39 46C37 51 27 51 25 46C23 40 30 38 32 30Z" fill="${s.a}" opacity=".55"/>`]
    case 4:
      return [`<path d="M26 17C22 11 18 9 14 10M38 17C42 11 46 9 50 10" ${L}/><circle cx="13.5" cy="10" r="2.4" fill="${s.a}"/><circle cx="50.5" cy="10" r="2.4" fill="${s.a}"/><path d="M15 34C6 30 4 40 9 45C13 48 17 45 18 42ZM49 34C58 30 60 40 55 45C51 48 47 45 46 42Z" fill="${s.b}" opacity=".75"/>`, '']
    case 5:
      return [`<g ${L}><path d="M22 40C20 46 25 48 22 55"><animate attributeName="d" dur="2.6s" repeatCount="indefinite" values="M22 40C20 46 25 48 22 55;M22 40C25 46 20 49 24 55;M22 40C20 46 25 48 22 55"/></path><path d="M32 42C30 48 35 51 32 58"><animate attributeName="d" dur="2.6s" repeatCount="indefinite" values="M32 42C30 48 35 51 32 58;M32 42C35 48 30 52 33 58;M32 42C30 48 35 51 32 58"/></path><path d="M42 40C40 46 45 48 42 55"><animate attributeName="d" dur="2.6s" repeatCount="indefinite" values="M42 40C40 46 45 48 42 55;M42 40C45 46 40 49 43 55;M42 40C40 46 45 48 42 55"/></path></g>`, '']
    case 6:
      return ['', `<path d="M27 13L23 27L32 10ZM23 27L15 31L26 14Z" fill="#fff" opacity=".35"/><path d="M41 27L49 32L38 14Z" fill="${s.c}" opacity=".25"/>`]
    default:
      return [`<path d="M32 15V7M27 7H37" ${L}/><path d="M32 53V59" ${L}/>`, `<path d="M18 25C27 28 37 28 46 25M17 46C26 49 38 49 47 46" stroke="${s.c}" stroke-width="1.3" fill="none" opacity=".45"/><rect x="24" y="13" width="16" height="4" rx="2" fill="${s.c}"/>`]
  }
}

function face(k: number, s: Spirit, m: Mood): string {
  const y = k === 5 ? 30 : k === 1 ? 33 : 36
  const eye = (x: number) =>
    m === 'rest' || m === 'hold'
      ? `<path d="M${x - 3} ${y}q3 2.6 6 0" stroke="${s.ink}" stroke-width="1.9" stroke-linecap="round" fill="none"/>`
      : m === 'done'
        ? `<path d="M${x - 3} ${y + 1}q3 -4.6 6 0" stroke="${s.ink}" stroke-width="2.1" stroke-linecap="round" fill="none"/>`
        : `<g><ellipse cx="${x}" cy="${y}" rx="2.6" ry="3.5" fill="${s.ink}"><animate attributeName="ry" dur="${3.7 + k * 0.4}s" repeatCount="indefinite" keyTimes="0;.93;.96;1" values="3.5;3.5;.4;3.5"/></ellipse><circle cx="${x + 0.9}" cy="${y - 1.3}" r=".95" fill="#fff"/></g>`
  const mouth =
    m === 'ask'
      ? `<circle cx="32" cy="${y + 6.4}" r="1.7" fill="${s.ink}"/>`
      : m === 'rest' || m === 'hold'
        ? ''
        : `<path d="M29.4 ${y + 5}q2.6 ${m === 'done' ? 4 : 2.6} 5.2 0" stroke="${s.ink}" stroke-width="1.8" stroke-linecap="round" fill="${m === 'done' ? s.ink : 'none'}"/>`
  const blush = m === 'rest' ? '' : `<g fill="${s.c}" opacity=".38"><ellipse cx="21.6" cy="${y + 4}" rx="2.8" ry="1.6"/><ellipse cx="42.4" cy="${y + 4}" rx="2.8" ry="1.6"/></g>`
  return eye(25.5) + eye(38.5) + mouth + blush
}

const TONE = { ask: '#FFB224', done: '#3FCF8E', hold: '#8C9BFF' }

/** One spirit in its ring of progress. `pct` is 0 to 1, or undefined for no ring figure. */
export function figure(kind: number, mood: Mood, pct: number | undefined, look: Look, size = 72): string {
  const k = kind % SPIRITS.length
  const s = SPIRITS[k]!
  const [behind, front] = EXTRA(k, s)
  const ring = mood === 'ask' ? TONE.ask : mood === 'done' ? TONE.done : mood === 'hold' ? TONE.hold : s.b
  const R = 41
  const C = 2 * Math.PI * R
  const p = mood === 'done' ? 1 : Math.round((pct ?? 0) * 50) / 50
  const track = look === 'dark' ? '#FFFFFF' : '#1A1D2B'
  const dim = mood === 'rest' || mood === 'plain'
  const lift = mood === 'work' ? '0 0;0 -3;0 0' : mood === 'ask' ? '0 0;0 -4;0 0;0 -2;0 0;0 0;0 0' : '0 0;0 -1;0 0'
  const beat = mood === 'work' ? 2.4 + k * 0.17 : mood === 'ask' ? 1.8 : 4.6
  const sparks =
    mood === 'work'
      ? [0, 1, 2]
          .map(i => `<circle r="${1.9 - i * 0.35}" fill="${i === 1 ? '#fff' : s.a}"><animateMotion dur="${4.2 + i * 1.3}s" begin="-${i * 1.6}s" repeatCount="indefinite" path="M50 21A29 29 0 1 1 49.9 21Z"/><animate attributeName="opacity" dur="${2.1 + i}s" repeatCount="indefinite" values=".9;.25;.9"/></circle>`)
          .join('')
      : mood === 'done'
        ? [[23, 27], [77, 31], [72, 73]]
            .map(([x, y], i) => `<path transform="translate(${x} ${y})" d="M0-4.6L1.2-1.2L4.6 0L1.2 1.2L0 4.6L-1.2 1.2L-4.6 0L-1.2-1.2Z" fill="${i ? s.a : '#fff'}"><animate attributeName="opacity" dur="${2 + i * 0.7}s" repeatCount="indefinite" values="1;.15;1"/></path>`)
            .join('')
        : mood === 'rest'
          ? `<g fill="none" stroke="${look === 'dark' ? s.a : s.c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" opacity=".9"><path d="M72 27h6l-6 7h6"><animate attributeName="opacity" dur="3.4s" repeatCount="indefinite" values="0;1;0"/></path><path d="M80 16h4.4l-4.4 5h4.4"><animate attributeName="opacity" dur="3.4s" begin="1.1s" repeatCount="indefinite" values="0;1;0"/></path></g>`
          : ''
  const badge =
    mood === 'ask'
      ? `<g><animateTransform attributeName="transform" type="translate" dur="1.8s" repeatCount="indefinite" values="0 0;0 -2;0 0"/><circle cx="78" cy="22" r="12" fill="${TONE.ask}" stroke="${look === 'dark' ? '#171926' : '#FFFFFF'}" stroke-width="3"/><path d="M78 15.5V23" stroke="#3A2300" stroke-width="3.4" stroke-linecap="round"/><circle cx="78" cy="28.2" r="2" fill="#3A2300"/></g>`
      : mood === 'done'
        ? `<circle cx="79" cy="78" r="11" fill="${TONE.done}" stroke="${look === 'dark' ? '#171926' : '#FFFFFF'}" stroke-width="3"/><path d="M74 78.4l3.6 3.4 6.4-7" stroke="#06331F" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`
        : ''
  const bars = mood === 'hold' ? `<circle cx="79" cy="78" r="11" fill="${TONE.hold}" stroke="${look === 'dark' ? '#171926' : '#FFFFFF'}" stroke-width="3"/><path d="M75.6 74.2V81.8M82.4 74.2V81.8" stroke="#10164A" stroke-width="3.2" stroke-linecap="round"/>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}"><defs><radialGradient id="g" cx=".38" cy=".25" r=".85"><stop offset="0" stop-color="${s.a}"/><stop offset=".5" stop-color="${s.b}"/><stop offset="1" stop-color="${s.c}"/></radialGradient><radialGradient id="h"><stop offset="0" stop-color="${mood === 'ask' ? TONE.ask : s.b}" stop-opacity="${dim ? 0.16 : look === 'dark' ? 0.5 : 0.34}"/><stop offset="1" stop-color="${s.b}" stop-opacity="0"/></radialGradient></defs><circle cx="50" cy="50" r="37" fill="url(#h)">${dim ? '' : `<animate attributeName="r" dur="${beat}s" repeatCount="indefinite" values="34;39;34"/>`}</circle><circle cx="50" cy="50" r="${R}" fill="none" stroke="${track}" stroke-opacity=".11" stroke-width="4.5"/>${p > 0 ? `<circle cx="50" cy="50" r="${R}" fill="none" stroke="${ring}" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="${(C * p).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 50 50)"${dim ? ' opacity=".55"' : ''}/>` : ''}<g transform="translate(10.6 8.6) scale(1.23)"${dim ? ' opacity=".72"' : ''}><g><animateTransform attributeName="transform" type="translate" dur="${beat}s" repeatCount="indefinite" values="${lift}"/>${behind}<path d="${BODY[k]}" fill="url(#g)"/><path d="${BODY[k]}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1"/>${front}${k === 3 ? '' : `<ellipse cx="24" cy="${k === 2 ? 27 : k === 0 ? 28 : 24}" rx="4.4" ry="2.4" transform="rotate(-32 24 25)" fill="#fff" opacity=".5"/>`}${face(k, s, mood)}</g></g>${sparks}${badge}${bars}</svg>`
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** One bar, `part` of it lit. */
export function gauge(part: number, color: string, look: Look, width: number): string {
  const w = Math.max(6, width * Math.min(1, part))
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 6" width="${width}" height="6"><rect width="${width}" height="6" rx="3" fill="${look === 'dark' ? '#FFFFFF' : '#1A1D2B'}" fill-opacity=".13"/><rect width="${w.toFixed(1)}" height="6" rx="3" fill="${color}"/></svg>`
}

/** The steps of one session as lit segments, each with its own minutes under it. */
export function segments(marks: ('done' | 'now' | 'todo')[], part: number, color: string, look: Look, width: number, times: string[] = []): string {
  const off = look === 'dark' ? '#FFFFFF' : '#1A1D2B'
  const n = Math.max(1, marks.length)
  const gap = n > 24 ? 1 : 3
  const w = (width - gap * (n - 1)) / n
  const hasTimes = w >= 34 && times.some(t => t !== '')
  const H = hasTimes ? 24 : 6
  const ink = (m: string) => (look === 'dark' ? (m === 'now' ? '#F3F4FB' : '#8A91AE') : m === 'now' ? '#1B1E2C' : '#676D85')
  const label = (i: number, m: string) => (hasTimes && times[i] ? `<text x="${(i * (w + gap) + w / 2).toFixed(1)}" y="20" text-anchor="middle" font-size="12.5" font-weight="${m === 'now' ? 600 : 400}" fill="${ink(m)}">${esc(times[i]!)}</text>` : '')
  const body = marks
    .map((m, i) => {
      const x = (i * (w + gap)).toFixed(1)
      const base = `<rect x="${x}" y="0" width="${w.toFixed(1)}" height="6" rx="3" fill="${m === 'done' ? color : off}"${m === 'done' ? '' : ' fill-opacity=".13"'}/>${label(i, m)}`
      if (m !== 'now') return base
      const in_ = Math.max(4, w * Math.min(0.94, Math.round(part * 20) / 20))
      return `${base}<rect x="${x}" y="0" width="${in_.toFixed(1)}" height="6" rx="3" fill="${color}"><animate attributeName="opacity" dur="1.7s" repeatCount="indefinite" values="1;.45;1"/></rect>`
    })
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${H}" width="${width}" height="${H}" font-family="Segoe UI, Inter, system-ui, sans-serif">${body}</svg>`
}

export type Lane = { kind: number; mood: Mood; lo: number; mid: number; hi: number; label: string }
/** The horizon: every session on one time axis, its light at the likely finish and its range as a glow. */
export function horizon(lanes: Lane[], ticks: { at: number; text: string }[], span: number, look: Look, width: number): string {
  const row = lanes.length > 6 ? 22 : 30
  const top = 10
  const H = top + lanes.length * row + 26
  const left = 44
  const right = width - 18
  // Early minutes get more room than late ones, so close finishes stay apart.
  const x = (m: number) => left + (right - left) * Math.sqrt(Math.min(1, Math.max(0, m / span)))
  const ink = look === 'dark' ? '#AEB4CC' : '#565C74'
  const line = look === 'dark' ? '#FFFFFF' : '#1A1D2B'
  let lastX = -99
  const grid = ticks
    .filter(t => { const at = x(t.at); if (at - lastX < 52) return false; lastX = at; return true })
    .map(t => `<path d="M${x(t.at).toFixed(1)} 4V${H - 22}" stroke="${line}" stroke-opacity=".1" stroke-dasharray="2 4"/><text x="${Math.min(right - 2, x(t.at)).toFixed(1)}" y="${H - 7}" fill="${ink}" font-size="13" text-anchor="middle">${esc(t.text)}</text>`)
    .join('')
  const body = lanes
    .map((l, i) => {
      const s = SPIRITS[l.kind % SPIRITS.length]!
      const y = top + i * row + row / 2
      const a = x(l.lo)
      const b = Math.max(a + 8, x(l.hi))
      const m = Math.min(b, Math.max(a, x(l.mid)))
      const col = l.mood === 'ask' ? TONE.ask : s.b
      return `<defs><linearGradient id="r${i}"><stop offset="0" stop-color="${col}" stop-opacity=".12"/><stop offset="${((m - a) / (b - a)).toFixed(2)}" stop-color="${col}" stop-opacity=".95"/><stop offset="1" stop-color="${col}" stop-opacity=".08"/></linearGradient></defs><g transform="translate(3 ${y - 13}) scale(.38)">${EXTRA(l.kind % SPIRITS.length, s)[0]}<path d="${BODY[l.kind % SPIRITS.length]}" fill="${s.b}"/><ellipse cx="25" cy="35" rx="3.4" ry="4.4" fill="${s.ink}"/><ellipse cx="39" cy="35" rx="3.4" ry="4.4" fill="${s.ink}"/></g><path d="M${left - 8} ${y}H${a.toFixed(1)}" stroke="${col}" stroke-opacity=".3" stroke-width="2" stroke-linecap="round"${l.mood === 'ask' ? ' stroke-dasharray="1 5"' : ''}/><rect x="${a.toFixed(1)}" y="${y - 5}" width="${(b - a).toFixed(1)}" height="10" rx="5" fill="url(#r${i})"/><circle cx="${m.toFixed(1)}" cy="${y}" r="9" fill="${col}" opacity=".28"><animate attributeName="r" dur="${2.2 + i * 0.3}s" repeatCount="indefinite" values="7;12;7"/></circle><circle cx="${m.toFixed(1)}" cy="${y}" r="4.6" fill="#fff"/><circle cx="${m.toFixed(1)}" cy="${y}" r="4.6" fill="none" stroke="${col}" stroke-width="2"/>`
    })
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${H}" width="${width}" height="${H}" font-family="Segoe UI, Inter, system-ui, sans-serif">${grid}${body}</svg>`
}

/** The glyph on a pause or resume button. */
export const glyph = (kind: 'pause' | 'run' | 'hand' | 'off' | 'box', color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12" width="12" height="12">${kind === 'box' ? `<path d="M1.2 1.8H10.8V4.4H1.2ZM2.1 4.4V10.2H9.9V4.4M4.6 6.7H7.4" stroke="${color}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>` : kind === 'pause' ? `<rect x="1.6" y="1" width="3.2" height="10" rx="1.4" fill="${color}"/><rect x="7.2" y="1" width="3.2" height="10" rx="1.4" fill="${color}"/>` : kind === 'hand' ? `<path d="M1.2 6H7.4M5 3.2L7.8 6L5 8.8M10.6 1.6V10.4" stroke="${color}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>` : kind === 'off' ? `<path d="M6 1V5.4M3.3 2.7A4.4 4.4 0 1 0 8.7 2.7" stroke="${color}" stroke-width="1.7" stroke-linecap="round" fill="none"/>` : `<path d="M2.6 1.9C2.6 1 3.6 .5 4.3 1L10.4 5.1C11.1 5.5 11.1 6.5 10.4 6.9L4.3 11C3.6 11.5 2.6 11 2.6 10.1Z" fill="${color}"/>`}</svg>`

/** An unlit lantern for the empty panel. */
export const unlit = (look: Look) => figure(7, 'rest', undefined, look, 120)
