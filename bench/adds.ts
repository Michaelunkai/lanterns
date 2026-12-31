// Thousands of random additions, with processes that close at any call, reboots, summaries, pauses,
// questions, refusals, several panels at once and a planner that fails. Each demand has to stand
// in its session's conversation exactly once and word for word.
// Updates load in the middle of it all too: FROM=<folder of the version before> starts sessions on that one.
//   bun bench/adds.ts [worlds] [first seed]      HOOKS=<folder> tests another version
import { World } from './world'
const worlds = Number(process.argv[2] ?? 1000), from = Number(process.argv[3] ?? 1)
const HERE = import.meta.dir + '/../hooks', FROM = process.env.FROM
const isOld = process.env.IS_OLD === '1'
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const tally = { added: 0, once: 0, lost: 0, doubled: 0, changed: 0, shown: 0, unproven: 0, false: 0, unsaved: 0, crashes: 0, updates: 0, same: 0 }
const bad: string[] = []
const flavours = ['Add a dark theme', 'תוסיף כפתור ייצוא לקובץ', 'Use “curly” and "straight" quotes, \\ and `ticks`', 'Line one\n\n  - line two\n\tline three', 'Ship it 🚀👩‍💻 today', '/handoff is only a word here', '{"steps":["not a plan"]}', '<b>&amp; $& $1 %s</b>', 'x'.repeat(9000), 'Finish.']
for (let seed = from; seed < from + worlds; seed++) {
  const R = rng(seed * 7919), pick = <T,>(l: T[]) => l[Math.floor(R() * l.length)]!, chance = (x: number) => R() < x
  const w = new World()
  w.isBlunt = () => chance(0.5)
  w.planner = pick(['ok', 'ok', 'ok', 'down', 'throw', 'junk'])
  w.planMs = pick([300, 2500, 7000, 20_000])
  w.isShyOfQueue = chance(0.3)
  w.hasDisk = chance(0.6)
  const ids = ['p1', 'a', 'b', ...(chance(0.5) ? ['p2'] : [])]
  const versions = new Map<string, string>()
  if (FROM) w.dirOf = id => versions.get(id) ?? FROM
  const live = (id: string) => w.procs.get(id)?.alive
  const start = async (id: string) => { const p = await w.boot(id, { lid: 'local_' + id }); return p }
  for (const id of ids) { const p = await start(id); if (id[0] !== 'p' || chance(0.4)) void p.say('Do ' + id, chance(0.3) ? 4 : 1e9) }
  const plain = chance(0.4) ? w.plain('z') : undefined
  if (plain) void plain.say('x')
  await w.advance(5000)
  const adds: { to: string; text: string; token: string }[] = []
  const n = 12 + Math.floor(R() * 14)
  const card = (id: string) => (id === 'z' ? 'app:local_z' : id)
  for (let i = 0; i < n; i++) {
    const x = R()
    for (const p of w.procs.values()) if (!p.alive) p.fuse = undefined
    const panel = pick(ids.filter(id => id[0] === 'p'))
    if (!isOld && chance(0.12)) {
      const id = pick(ids)
      versions.set(id, HERE)
      if (live(id)) { tally.updates++; await Promise.race([w.procs.get(id).update(HERE), w.procs.get(id).gone]) }
    }
    if (x < 0.42) {
      if (!live(panel)) continue
      const p = w.procs.get(panel), to = pick([...ids, ...(plain ? ['z'] : [])])
      const isTwin = adds.length > 0 && chance(0.12)
      const twin = isTwin ? pick(adds) : undefined
      const token = twin?.token ?? `#${seed}.${i}#`
      const text = twin?.text ?? `${token} ${pick(flavours)}`
      const target = twin?.to ?? to
      const before = new Set(w.store.keys())
      const size = JSON.stringify([...w.store].filter(([k]) => /^[ad]:/.test(k))).length
      if (chance(0.08)) p.fuse = Math.floor(R() * 12)
      // A panel that closes under your hands never answers.
      let isTyped = true
      await Promise.race([p.type(card(target), text), p.gone]).catch(err => { if (!/no field/.test(String(err))) throw err; isTyped = false })
      if (!isTyped) { p.fuse = undefined; continue }
      if (chance(0.5)) await w.advance(1)
      // Closed before the key press was on the disk: nothing was ever taken.
      const isIn = isOld ? JSON.stringify([...w.store].filter(([k]) => /^d:/.test(k))).length > size : [...w.store.keys()].some(k => k.startsWith('a:') && !before.has(k)) || (FROM !== undefined && JSON.stringify([...w.store].filter(([k]) => /^d:/.test(k))).length > size)
      if (!isIn && !p.alive) { tally.unsaved++; continue }
      if (twin) tally.same++
      adds.push({ to: target, text, token })
    } else if (x < 0.6) await w.advance(pick([0, 1, 60, 450, 1500, 4000, 9000, 25_000]))
    else if (x < 0.68) { const id = pick(ids); if (live(id)) { w.procs.get(id).fuse = Math.floor(R() * 60); tally.crashes++ } }
    else if (x < 0.72) { for (const id of ids) if (live(id)) w.procs.get(id).kill(); tally.crashes++; await w.advance(pick([1000, 60_000])) }
    else if (x < 0.86) { for (const id of ids) if (!live(id)) { const p = await start(id); if (chance(0.5)) void p.say('Go on', chance(0.4) ? 3 : 1e9) } }
    else if (x < 0.89) { const id = pick(ids); if (live(id)) await Promise.race([w.procs.get(id).compact(), w.procs.get(id).gone]) }
    else if (x < 0.92) { const p = w.procs.get(pick(['a', 'b'])); if (p.alive && p.turn) p.ask('Which?') }
    else if (x < 0.95) { const p = w.procs.get(panel), id = pick(['a', 'b']); if (p.alive) await Promise.race([p.has('hold-' + id).then((x: boolean) => x && p.press('hold-' + id)), p.gone]) }
    else if (x < 0.97) w.dropNext = 1 + Math.floor(R() * 3)
    else if (x < 0.985) { w.refuse = true; await w.advance(6000); w.refuse = false }
    else { const p = w.procs.get(pick(['a', 'b'])); if (p.alive && p.turn) { p.turn.isAborted = true; p.turn.stop?.() } }
  }
  // Then everything is opened again, set going and left alone for a while.
  for (const p of w.procs.values()) p.fuse = undefined
  w.dropNext = 0
  for (const id of ids) { versions.set(id, HERE); if (!live(id)) await start(id); else if (FROM) await w.procs.get(id).update(HERE) }
  await w.advance(4000)
  for (const id of ids) w.store.set('p:' + id, { v: { want: 'run', at: w.now }, n: 9999 + (w.store.get('p:' + id)?.n ?? 0) })
  await w.advance(3000)
  // A question gets its answer, which is a message of its own.
  for (const id of ids) { const p = w.procs.get(id); if (p.isAsked && p.turn) { p.turn.isAborted = true; p.turn.stop?.() } }
  await w.advance(1000)
  for (const id of ids) { const p = w.procs.get(id); if (p.alive && !p.turn) void p.say('Carry on', 12) }
  await w.advance(150_000)
  for (const id of ids) { const p = w.procs.get(id); if (p.turn) { await p.tool('Read', { file_path: 'x' }) } }
  await w.advance(120_000)
  // What a reply under way was still holding is settled once that reply ends.
  for (const id of ids) { const p = w.procs.get(id); if (p.alive && p.turn) { p.turn.isAborted = true; p.turn.stop?.() } }
  await w.advance(90_000)
  for (const id of ids) { const p = w.procs.get(id); if (p.alive && !p.turn) void p.say('Carry on', 12) }
  await w.advance(120_000)
  for (const token of new Set(adds.map(a => a.token))) {
    const own = adds.filter(a => a.token === token), { to, text } = own[0]!
    const p = w.procs.get(to)
    const said: string[] = to === 'z' ? p.prompts : p.file.filter((x: any) => x.type !== 'queue-operation').map((x: any) => x.message?.content ?? x.attachment?.prompt ?? '')
    const all = said.join('\n\u0000\n'), got = all.split(token).length - 1, whole = all.split(text.trim()).length - 1
    const left = [...w.store].filter(([k]) => /^[ad]:/.test(k)).flatMap(([, c]) => (Array.isArray(c.v) ? c.v : [c.v])).filter((d: any) => d.text?.includes(token) && !['taken', 'listed', 'done'].includes(d.state))
    tally.added += own.length
    // A card that says a demand is in must be right.
    const claimed = [...w.store].filter(([k, c]) => k.startsWith('a:') && c.v.text.includes(token) && ['taken', 'listed', 'done'].includes(c.v.state)).length
    if (claimed > got) tally.false += claimed - got
    const say = (what: string) => { if (bad.length < 12) bad.push(`seed ${seed}: ${what}, ${own.length} added, ${got} arrived, to ${to}, left ${left.map((d: any) => d.state + (d.isUnsure ? ' unsure' : '')).join() || 'none'}: ${text.slice(0, 40).replace(/\n/g, '⏎')}`) }
    if (got > own.length) { tally.doubled += got - own.length; say('doubled') }
    else if (got < own.length) { const k = Math.min(left.length, own.length - got); tally.shown += k; tally.lost += own.length - got - k; say(k ? 'still shown as not in' : 'lost') }
    if (whole < got) { tally.changed += got - whole; say('changed') }
    if (got === own.length && whole === got) { tally.once += got; tally.unproven += left.length }
  }
  for (const p of w.procs.values()) p.kill()
}
console.log(JSON.stringify(tally))
for (const b of bad) console.log(b)
