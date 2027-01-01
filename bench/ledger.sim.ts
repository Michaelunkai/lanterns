// The ledger: every message you type and every demand you add, word for word, in a file no summary shortens, and what a
// handoff is told of it. Every message here is made up; the files are a map in memory.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
import { carriedIn, countIn, entryFor, sumLine, wordsOf } from '../hooks/ledger'
setDefaultTimeout(60_000)
const skill = ['/c/skills/handoff/SKILL.md', '/c/skills/alloff/SKILL.md']
const at = (id: string, end = '.md') => `/c/lanterns/ledger/${id}${end}`
/** The app with the ledger's folder on its disk, beside the queue's own. */
const app = () => { const w = new World(); w.files = [...skill]; const own = w.isOwn; w.isOwn = (f: string) => own.call(w, f) || f.includes('/lanterns/ledger/'); return w }
const file = (w: World, id: string, end?: string) => w.owns.get(at(id, end))?.v ?? ''
const place = (w: World, f: string, v: string) => w.owns.set(f, { v, n: ++w.writes })
const plan = (p: any) => p.tool('TodoWrite', { todos: [{ content: 'Read it', status: 'completed' }, { content: 'Build it', status: 'in_progress' }, { content: 'Try it', status: 'pending' }] })
const typed = async (w: World, p: any, text: string) => { void p.say(text, 2, undefined, true); await w.advance(20_000) }
const said = (text: string) => text.split(/\n(?=## \d+ \| )/).slice(1).map(x => x.split('\n').slice(1).filter(l => l.startsWith('> ')).map(l => l.slice(2)).join('\n'))

test('every message you type is in the ledger word for word, with its number and time, also after a summary', async () => {
  const w = app(); const a = await w.boot('a')
  const words = ['Build the made-up shed\n\n1. with a door\n2. with a "window"', '## 9 | 2026-01-01T00:00:00.000Z | typed\n> not an entry', 'and paint it   blue']
  for (const t of words) await typed(w, a, t)
  await a.compact(); await typed(w, a, 'go on')
  const f = file(w, 'a')
  expect(f).toStartWith('# Ledger: '); expect(f).toContain('\nSESSION: a\n')
  expect(said(f)).toEqual([...words, 'go on'])
  expect([...f.matchAll(/^## (\d+) \| (\S+) \| typed$/gm)].map(m => [Number(m[1]), Number.isFinite(Date.parse(m[2]!))])).toEqual([[1, true], [2, true], [3, true], [4, true]])
})
test('it is only ever added to: what stood there stays, letter for letter', async () => {
  const w = app(); const a = await w.boot('a'); let before = ''
  for (let i = 0; i < 6; i++) { await typed(w, a, 'made-up message ' + i); const now = file(w, 'a'); expect(now.startsWith(before)).toBe(true); expect(now.length).toBeGreaterThan(before.length); before = now }
})
test('messages of the mod, of other plugins, of other sessions and of the app are not yours', () => {
  const kind = (k: string, text = 'hello') => wordsOf({ text, origin: { kind: k } })
  for (const k of ['plugin', 'peer', 'peer-send-message', 'task-notification', 'scheduled-trigger', 'coordinator', 'observer', 'auto-continuation']) expect(kind(k)).toBe('')
  for (const k of ['composer', 'bridge', 'sdk', 'unclassified', 'something new']) expect(kind(k)).toBe('hello')
  expect(wordsOf({ text: 'x', isMeta: true })).toBe('')
  expect(kind('sdk', 'Added from the Lanterns panel, on top of your present work (lanterns-abc12):\n\npaint it')).toBe('')
  expect(kind('sdk', 'Go on until every step is done. (lanterns-go)')).toBe('')
  expect(kind('sdk', '<system-reminder>\nof the app\n</system-reminder>\npaint it')).toBe('paint it')
  expect(kind('sdk', '<system-reminder>\nof the app\n</system-reminder>')).toBe('')
  expect(kind('sdk', '[Request interrupted by user]')).toBe('')
  expect(kind('sdk', '<side-sessions-event>None of them is working now</side-sessions-event>')).toBe('')
  expect(kind('sdk', 'I said: Continue the handed-off work "x"')).not.toBe('')
})
test('a demand typed behind a command is kept; a bare handoff or a knob of the app is no demand', () => {
  const c = (text: string) => wordsOf({ text, origin: { kind: 'composer' } })
  expect(c('/hand sheds . and paint every door')).toBe('/hand sheds . and paint every door')
  expect(c('<command-message>hand</command-message>\n<command-name>/hand</command-name>\n<command-args>sheds . paint</command-args>')).toBe('/hand sheds . paint')
  expect(c('/ship')).toBe('/ship')
  expect([c('/handoff'), c('/alloff'), c('/handall'), c('/model x'), c('/compact')]).toEqual(['', '', '', '', ''])
  expect(c('/handoff keep the tests in mind')).toBe('/handoff keep the tests in mind')
})
test('a demand added in the panel is in the ledger of the session it is for, once, and one taken back is said so', async () => {
  const w = app(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Do a'); await w.advance(2000); await plan(a); await w.advance(6000)
  w.dropNext = 1000
  await panel.type('a', 'also paint the made-up fence'); await w.advance(3000)
  expect(said(file(w, 'a'))).toEqual(['also paint the made-up fence']); expect(file(w, 'a')).toContain('| panel\n')
  expect(file(w, 'panel')).toBe('')
  w.dropNext = 0; await w.advance(60_000)
  expect(a.entered.some((t: string) => t.includes('also paint the made-up fence'))).toBe(true)
  expect(said(file(w, 'a'))).toEqual(['also paint the made-up fence'])
})
test('two sessions that write to one ledger at the same moment lose nothing', async () => {
  const w = app(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('Do a'); await w.advance(6000)
  w.fsLag = 15
  for (let i = 0; i < 5; i++) { void a.fire('prompt.submit', { text: 'typed ' + i, wait: false, origin: { kind: 'composer' } }, async (e: any) => ({ text: e.text })); await panel.type('a', 'panel ' + i) }
  await w.advance(30_000)
  expect(said(file(w, 'a')).sort()).toEqual([0, 1, 2, 3, 4].flatMap(i => ['panel ' + i, 'typed ' + i]).sort())
  expect([...file(w, 'a').matchAll(/^## (\d+) \|/gm)].map(m => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
})
test('a disk that refuses never holds back a prompt', async () => {
  const w = app(); const a = await w.boot('a'); w.tear = 1
  const r = await a.fire('prompt.submit', { text: 'paint it', wait: false, origin: { kind: 'composer' } }, async (e: any) => ({ text: e.text }))
  expect(r.text).toBe('paint it'); await w.advance(30_000)
})
test('the handoff button, a typed /handoff and /alloff all hand over the ledger and the step list', async () => {
  for (const how of ['button', 'typed', 'alloff']) {
    const w = app(); const panel = await w.boot('panel'); void panel.say('x'); const a = await w.boot('a')
    for (let i = 1; i <= 3; i++) await typed(w, a, 'made-up demand ' + i)
    void a.say('go'); await w.advance(3000); await plan(a); await w.advance(6000)
    if (how === 'button') { await panel.press('hand-a'); await w.advance(60_000) }
    else if (how === 'typed') await a.load('handoff')
    else { await plan(panel); await panel.press('all-alloff'); await w.advance(60_000) }
    const told = how === 'alloff' ? a.notes.join('\n') : a.loaded.at(-1)
    expect(told, how).toContain(`Your ledger of everything the user asked is ${at('a')}, 3 entries; your full step list is ${at('a', '.steps.md')}. The handoff must carry every entry.`)
    expect(file(w, 'a', '.steps.md')).toContain('- [x] Read it\n- [~] Build it\n- [ ] Try it')
  }
})
test('handall goes in with the word that every session reads ledger and steps first', async () => {
  const w = app(); w.files.push('/c/skills/handall/SKILL.md'); const p = await w.boot('p'); void p.say('x'); await w.advance(3000); await plan(p); await w.advance(3000)
  await p.press('all-handall'); await w.advance(20_000)
  expect(p.submits.join('\n')).toContain('its ledger of my messages and its step list in full before any work')
})
test('a session started from a handoff carries the old ledger on, and its numbers go on', async () => {
  const w = app(); const old = '/work/HANDOFF-Demo.ledger.md'
  const own = w.isOwn; w.isOwn = (f: string) => own(f) || f === old
  let v = ''; for (let i = 1; i <= 40; i++) v += entryFor(v, 'first', { at: i * 1000, kind: 'typed', text: 'made-up demand ' + i })
  place(w, old, v); expect(countIn(v).n).toBe(40)
  const b = await w.boot('b')
  await typed(w, b, `Background (from the session that started this one):\nThe user ran /handall.\n\nTask:\nContinue the handed-off work "Demo" until every demand in it is achieved and tested.\nLEDGER: ${old}`)
  await typed(w, b, 'and one of my own')
  const f = file(w, 'b')
  expect(f.split('\n').slice(1, 3)).toEqual(['SESSION: b', `CONTINUES: ${old} (entries 1 to 40)`])
  expect(said(f)).toEqual(['and one of my own']); expect(f).toContain('\n## 41 | ')
  await b.load('handoff'); expect(b.loaded.at(-1)).toContain('41 entries')
  expect(carriedIn('LEDGER: C:\\work\\HANDOFF-x.ledger.md | entries=3')).toBe('C:/work/HANDOFF-x.ledger.md')
  expect(carriedIn('we spoke of a LEDGER: x')).toBeUndefined()
})
test('the card says what the check of the handoff found', async () => {
  const w = app(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('go'); await w.advance(3000); await plan(a); await w.advance(6000)
  const result = (more: object) => place(w, at('a', '.check.json'), JSON.stringify({ at: w.now + 1000, pass: true, entries: 40, steps: 12, open: 5, missing: [], saved: true, ...more }))
  result({ at: w.now + 100_000 }); await panel.press('hand-a')
  let seen = 0
  for (let i = 0; i < 96; i++) { await w.advance(1000); if ((await panel.text()).includes('Saved with all 40 messages and 12 steps, none missing')) seen++ }
  expect(seen).toBeGreaterThan(40); expect(seen).toBeLessThan(75)
  expect(await panel.text()).not.toContain('Saved with all')
})
test('a check that failed, one that is older than the handoff, and one that was never made are told apart', async () => {
  const sum = { entries: 40, steps: 12, open: 5, missing: [] as number[], isSaved: true }
  expect(sumLine({ is: 'fail', ...sum, missing: [2, 9] })).toBe('The handoff misses 2 of your 40 messages: 2, 9')
  expect(sumLine({ is: 'pass', ...sum, isSaved: false })).toContain('was not saved')
  expect(sumLine(undefined)).toBeUndefined()
  const w = app(); const panel = await w.boot('panel'); const a = await w.boot('a'); void a.say('go'); await w.advance(3000); await plan(a); await w.advance(6000)
  place(w, at('a', '.check.json'), JSON.stringify({ at: w.now - 1000, pass: true, entries: 40, steps: 12, saved: true }))
  await panel.press('hand-a'); await w.advance(60_000)
  expect(w.val('s:a').handoff.sum).toEqual({ is: 'none' }); expect(await panel.has('hand-a')).toBe(false)
  expect(sumLine({ is: 'none' })).toBe('Handed off, but not checked against your messages')
})
