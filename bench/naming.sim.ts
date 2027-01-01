// A session you did not name gets a name of one or two words by itself. One you named keeps yours, whatever happens.
import { beforeEach, expect, test } from 'bun:test'
import { askFor, handedName, heardRequest, isFromHere, isSameName, isShort, nameIn, nameKey, nameWith, newNaming, owedName, plainName, tickName, yours, type NameSeat, type Whose } from '../hooks/naming'

const AGAIN = 30 * 60_000
test('a name is one or two words, and anything else is none', () => {
  for (const [a, b] of [['Split Pane', 'Split Pane'], ['"lanterns".', 'Lanterns'], ['Name: PC Backup', 'PC Backup'], ['**astro bot**\n\nbecause', 'Astro bot']] as const) expect(nameIn(a)).toBe(b)
  for (const a of ['', 'I cannot name this session', 'Session', 'New session', 'Task', '42', 'Internationalisationsframework Nummer']) expect(nameIn(a)).toBeUndefined()
})
test('without a model its own words do', () => {
  expect(plainName('Permanently fix the backup restore so it never fails')).toBe('Backup restore')
  expect(plainName('/media download astro bot')).toBe('Media')
  expect(plainName('Side panel running sub-agents')).toBe('Side panel')
  expect(plainName('fix it')).toBeUndefined()
  for (const t of ['Make sure every session shows its name', 'F:\\x\\y.ts broke <b>parser</b> tests']) { const n = plainName(t); expect(n === undefined || isShort(n)).toBe(true) }
})
test('what you ask of it is heard, and what the mod or a setting says is not', () => {
  const n = newNaming()
  for (const t of ['/model opus', '<command-name>/rename</command-name><command-args>x</command-args>', 'From the Lanterns panel: go on', '<task-notification>x', '/clear']) heardRequest(n, t)
  expect(n.heard).toBe(0)
  for (const t of ['first', '/media get astro bot', 'three', 'four', 'five']) heardRequest(n, t)
  expect(n.said).toEqual(['first', 'three', 'four', 'five'])
  const q = askFor({ said: n.said, title: 'T</title>x', steps: ['a'], others: ['Lanterns'] })
  for (const w of ['<request>first</request>', 'Lanterns', '<steps>a</steps>', '<title>T /title x</title>']) expect(q).toContain(w)
})

let now = 0, store: Map<string, any>, answer: () => string, asked: string[], is: Whose | undefined, given: string[], refuse: string | undefined
beforeEach(() => { now = 1_800_000_000_000; store = new Map(); asked = []; given = []; answer = () => 'Split Pane'; is = { by: 'auto', title: 'Open new sessions in a split pane' }; refuse = undefined })
const $ = {
  clock: { now: async () => now, sleep: async () => {} }, env: { get: async () => 'C:\\Users\\x' }, session: { surfaces: async () => ['terminal'] },
  fs: { exists: async () => true }, process: { run: async (c: string[]) => { asked.push(c[2]!); return { exitCode: 0, stdout: answer() } } },
  store: { get: async (k: string, o: any) => (o?.isVersioned ? { value: store.get(k.replace(/^.*?(?=nm:)/, '')), version: 1 } : store.get(k.replace(/^.*?(?=nm:)/, ''))), set: async (k: string, v: any) => { store.set(k.replace(/^.*?(?=nm:)/, ''), v); return { isSet: true } }, delete: async () => ({}), keys: async () => [] },
}
const seat = (n = newNaming()): NameSeat => ({ n, id: () => 'a', whose: async () => is, steps: () => [], others: () => ['Lanterns'], say: () => {}, give: async name => { if (refuse) return refuse; given.push(name); is = { by: 'you', title: name }; return undefined } })
/** Ticks every three seconds for so long. */
const pass = async (s: NameSeat, ms: number) => { for (let t = 0; t < ms; t += 3000) { await tickName($, s); now += 3000 } }

test('a new one is named once, and the name stays', async () => {
  const s = seat(); await pass(s, 9000); heardRequest(s.n, 'Open all new sessions in a split pane'); await pass(s, 60_000)
  expect(given).toEqual(['Split Pane']); expect(asked.length).toBe(1)
})
test('nothing was asked of it yet: no name', async () => { is = { by: 'none', title: '' }; const s = seat(); await pass(s, 60_000); expect(asked).toEqual([]) })
test('one you named is never touched, also when you name it while the model is asked, and after a reload', async () => {
  is = { by: 'you', title: 'my very own long name here' }; const s = seat(); heardRequest(s.n, 'Do this'); await pass(s, 60_000); expect(asked).toEqual([]); expect(given).toEqual([])
  store.clear(); is = { by: 'auto', title: 'Something rather long here' }; answer = () => { is = { by: 'you', title: 'mine' }; return 'Split Pane' }
  const t = seat(); heardRequest(t.n, 'Do this'); await pass(t, 60_000); expect(given).toEqual([]); expect(store.get(nameKey('a'))).toEqual({ isYours: true })
  const u = seat(); heardRequest(u.n, 'More'); await pass(u, 3 * AGAIN); expect(asked.length).toBe(1)
})
test('renamed by you after it got a name, in the terminal or on the panel: yours stays', async () => {
  const s = seat(); heardRequest(s.n, 'Do this'); await pass(s, 6000); expect(given.length).toBe(1)
  is = { by: 'you', title: 'backup' }; heardRequest(s.n, 'Now something else'); await pass(s, 2 * AGAIN); expect(given.length).toBe(1)
  store.clear(); const t = seat(); is = { by: 'auto', title: 'Something rather long here' }; await yours($, undefined, 'a'); heardRequest(t.n, 'x y z'); await pass(t, AGAIN); expect(given.length).toBe(1)
})
test('a reload keeps the name, and so does work that turns to something else: a name that changes is no name to find it by', async () => {
  const s = seat(); heardRequest(s.n, 'Do this'); await pass(s, 6000)
  const t = seat(); await pass(t, 60_000); expect(asked.length).toBe(1)
  answer = () => 'PC Backup'; heardRequest(t.n, 'Now make a backup of the PC'); await pass(t, 3 * AGAIN); expect(asked.length).toBe(1); expect(given).toEqual(['Split Pane'])
})
test('the small model answers with the name of another running session: never taken', async () => {
  answer = () => 'Format'; const s = { ...seat(), others: () => ['format', 'Cli'], before: () => ['format'] }; heardRequest(s.n, 'Make the format tool faster'); await pass(s, 120_000)
  expect(asked.length).toBe(3); expect(given.length).toBe(1); expect(given.some(x => isSameName(x, 'format'))).toBe(false)
  // Only words that somebody has: with a number.
  store.clear(); given = []; is = { by: 'auto', title: 'The format thing that is too slow' }; const t = { ...seat(), others: () => ['Format thing', 'Format'], before: () => ['Format thing'] }; heardRequest(t.n, 'x y z'); await pass(t, 120_000); expect(given).toEqual(['Format thing 2'])
})
test('as on 2027-01-01: "Lanterns" was renamed to "Format" beside a session "format": the later one takes its old name back by itself, the other keeps its own', async () => {
  store.set(nameKey('a'), { set: 'Format', at: now - 1000, was: ['Lanterns'] }); is = { by: 'you', title: 'Format-lovely-engelbart' }
  const s = { ...seat(), others: () => ['format'], before: () => ['format'], isLater: () => true, give: async (x: string) => void given.push(x) as undefined }
  await pass(s, 9000); expect(given).toEqual(['Lanterns']); expect(asked).toEqual([]); expect(store.get(nameKey('a'))).toMatchObject({ set: 'Lanterns', was: ['Format'] })
  // Claude Code gets it with the next message, though its own name still has the two words behind it.
  expect(await owedName($, s)).toBe('Lanterns'); is = { by: 'you', title: 'Format-lovely-engelbart' }; await pass(s, 60_000); expect(store.get(nameKey('a')).isYours).toBeUndefined(); expect(given).toEqual(['Lanterns'])
  // The one that was there first does nothing.
  store.clear(); given = []; store.set(nameKey('a'), { set: 'Format', at: now - 1000, was: ['Old'] }); is = { by: 'you', title: 'Format' }; const e = { ...seat(), others: () => ['Format-lovely-engelbart'], before: () => [] }; await pass(e, 60_000); expect(given).toEqual([])
})
test('a session that goes on with a hand-off has its name, and no model is asked', async () => {
  const brief = 'Continue the handed-off work "lanterns" until every demand in it is achieved and tested. Start now, ask nothing.'; expect(handedName(brief)).toBe('Lanterns'); expect(handedName('please continue the handed-off work')).toBeUndefined()
  is = { by: 'none', title: '' }; const s = { ...seat(), others: () => ['Cli'] }; heardRequest(s.n, brief); await pass(s, 30_000); expect(given).toEqual(['Lanterns']); expect(asked).toEqual([])
})
test('names a person takes for one', () => {
  for (const [a, b] of [['Format', 'format'], ['Format-lovely-engelbart', 'format'], ['PC Backup', 'pc-backup']] as const) expect(isSameName(a, b)).toBe(true)
  expect(isSameName('Format', 'Daymark Format')).toBe(false); expect(isFromHere({ set: 'Lanterns', was: ['Format'] }, 'Format-lovely-engelbart')).toBe(true); expect(isFromHere({ set: 'Lanterns', isYours: true }, 'Lanterns')).toBe(false)
})
test('no answer three times: its own words. A refusal is tried again later', async () => {
  answer = () => 'I am sorry, I cannot do that'; const s = seat(); heardRequest(s.n, 'Do this'); await pass(s, 120_000); expect(asked.length).toBe(3); expect(given).toEqual(['Split pane'])
  store.clear(); given = []; is = { by: 'auto', title: 'Something rather long here' }; answer = () => 'Split Pane'; refuse = 'no'
  const t = seat(); heardRequest(t.n, 'Do this'); await pass(t, 30_000); expect(given).toEqual([]); refuse = undefined; await pass(t, 90_000); expect(given).toEqual(['Split Pane'])
})
test('in a terminal the name goes in with your message; one you typed meanwhile wins', async () => {
  const later = (n = newNaming()): NameSeat => ({ ...seat(n), isLater: () => true, give: async name => void given.push(name) as undefined })
  const quick = { ...$, clock: { ...$.clock, sleep: () => new Promise<void>(r => setTimeout(r, 200)) } }
  is = { by: 'none', title: '' }; const s = later()
  expect(await nameWith(quick, s, 'Open all new sessions in a split pane')).toBe('Split Pane')
  heardRequest(s.n, 'Open all new sessions in a split pane'); expect(s.n.heard).toBe(1)
  is = { by: 'you', title: 'Split Pane' }; expect(await nameWith(quick, s, 'And then more')).toBeUndefined(); expect(asked.length).toBe(1)
  // Too slow: it goes in with the next message.
  store.clear(); is = { by: 'none', title: '' }; const t = later(), slow = { ...quick, process: { run: () => new Promise(r => setTimeout(() => r({ exitCode: 0, stdout: 'PC Backup' }), 400)) } }
  expect(await nameWith(slow, t, 'Back it up')).toBeUndefined(); await new Promise(r => setTimeout(r, 350)); expect(await nameWith(slow, t, 'Go on')).toBe('PC Backup')
  // Typed between the two: yours.
  store.clear(); is = { by: 'auto', title: 'Something rather long here' }; const u = later(); heardRequest(u.n, 'Do this'); await tickName(quick, u); is = { by: 'you', title: 'mine' }
  expect(await owedName(quick, u)).toBeUndefined(); expect(store.get(nameKey('a'))).toEqual({ isYours: true })
  expect(await nameWith(quick, later(), '/rename other')).toBeUndefined()
})
test('a short title is good as it is, and a session of the tests keeps the name it is found by', async () => {
  for (const title of ['Lanterns', 'Lanterns test: a long one here']) { is = { by: 'auto', title }; const s = seat(); heardRequest(s.n, 'Do this'); await pass(s, 60_000) }
  expect(asked).toEqual([])
})
