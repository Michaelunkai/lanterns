// A hand-off loses nothing: 40 demands typed and added, a step file of 800 lines, a summary of the conversation in the
// middle, and every route to a hand-off. Every demand and name here is made up; the files are a map in memory.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
import { countIn, entryFor, sumLine } from '../hooks/ledger'
setDefaultTimeout(90_000)
const skill = ['/c/skills/handoff/SKILL.md', '/c/skills/alloff/SKILL.md']
const LEDGER = '/c/lanterns/ledger/a.md', STEPS = '/c/lanterns/steps/a.md', TITLE = 'Made-up shed'
const app = () => {
  const w = new World(); w.files = [...skill]
  const own = w.isOwn
  w.isOwn = (f: string) => own.call(w, f) || f.includes('/lanterns/ledger/') || f.includes('/lanterns/steps/') || f.startsWith('/work/')
  return w
}
const file = (w: World, f: string) => w.owns.get(f)?.v ?? ''
const place = (w: World, f: string, v: string) => w.owns.set(f, { v, n: ++w.writes })
const demands = Array.from({ length: 40 }, (_, i) => `made-up demand number ${i + 1}: keep the "shed" dry`)
const eight = Array.from({ length: 800 }, (_, i) => `- [${i < 100 ? 'x' : ' '}] made-up step ${i + 1} (~2 min)`).join('\n') + '\n'
/** Session `a`, at work, with 20 demands typed (a summary between them) and 20 added in the panel. */
async function busy() {
  const w = app(); const panel = await w.boot('panel'); void panel.say('x'); const a = await w.boot('a'); a.set = { title: TITLE }
  place(w, STEPS, eight)
  for (let i = 0; i < 20; i++) {
    if (i === 10) await a.compact()
    await a.fire('prompt.submit', { text: demands[i], wait: false, origin: { kind: 'composer' } }, async (e: any) => ({ text: e.text }))
    await w.advance(100)
  }
  void a.say('go'); await w.advance(9000)
  w.dropNext = 1000
  for (let i = 20; i < 40; i++) { await panel.type('a', demands[i]!); await w.advance(200) }
  await w.advance(3000)
  return { w, panel, a }
}
/** What the skill's own check leaves for the panel, made of the ledger as it stands now. */
const check = (w: World, more: object = {}) => place(w, '/c/lanterns/ledger/a.check.json', JSON.stringify({ at: w.now, pass: true, entries: countIn(file(w, LEDGER)).n, steps: 800, missing: [], stateless: [], lost: 0, saved: true, ...more }))

for (const route of ['the handoff button', 'a typed /handoff', 'the alloff button', 'a typed /alloff']) {
  test(`${route}: ledger, step file, title, what was added meanwhile, and the card`, async () => {
    const { w, panel, a } = await busy()
    let told: () => string
    if (route === 'the handoff button') { await panel.press('hand-a'); told = () => a.loaded.join('\n') }
    else if (route === 'the alloff button') { await panel.press('all-alloff'); told = () => a.notes.join('\n') }
    else {
      const cmd = route === 'a typed /handoff' ? 'handoff' : 'alloff'
      a.turn.isAborted = true; a.turn.stop?.(); await w.advance(2000)
      void a.say('/' + cmd, 4, undefined, true); await w.advance(1000); await a.load(cmd)
      if (cmd === 'alloff') await a.tool('Read', { file_path: skill[0] })
      told = () => [...a.loaded, ...a.notes].join('\n')
    }
    for (let i = 0; i < 60 && w.val('s:a').handoff?.state !== 'running'; i++) await w.advance(1000)
    expect(w.val('s:a').handoff?.state).toBe('running')
    check(w)
    await w.advance(100)
    await a.fire('prompt.submit', { text: 'and a gutter, typed meanwhile', turnId: a.turn?.id, wait: false, origin: { kind: 'composer' } }, async (e: any) => ({ text: e.text }))
    await panel.type('a', 'and a lamp, added meanwhile')
    expect(w.val('s:a').handoff?.state, 'the turn that hands off is still under way').toBe('running')
    await w.advance(45_000)

    expect(told()).toContain(`${LEDGER}, 40 entries; your full step list is ${STEPS}. The handoff must carry every entry.`)
    expect(told()).toContain(`exactly: ${TITLE}\n`)
    expect(file(w, STEPS)).toBe(eight)
    const ledger = file(w, LEDGER)
    for (const t of [...demands, 'and a gutter, typed meanwhile', 'and a lamp, added meanwhile']) expect(ledger).toContain('\n> ' + t + '\n')
    const sum = w.val('s:a').handoff?.sum
    expect(sum).toMatchObject({ is: 'pass', entries: 40, steps: 800 })
    expect(sumLine(sum)).toBe('Saved with all 40 messages and 800 steps. Added after the check, not in it: “and a gutter, typed meanwhile”, “and a lamp, added meanwhile”')
    expect(await panel.text()).toContain('Added after the check, not in it')
  })
}

test('a list kept in a tool is written down whole, and a second hand-off does not swap it for its own three items', async () => {
  const w = app(); const a = await w.boot('a'); void a.say('go'); await w.advance(3000)
  await a.tool('TodoWrite', { todos: Array.from({ length: 800 }, (_, i) => ({ content: `made-up step ${i + 1}`, status: i ? 'pending' : 'in_progress' })) })
  await a.load('handoff')
  const own = '/c/lanterns/ledger/a.steps.md'
  expect(file(w, own).match(/^- \[/gm)?.length).toBe(800)
  await a.tool('TodoWrite', { todos: ['Gather + write the handoff prompt (GATE 1)', 'Save to Daymark (GATE 2)', 'FINAL GATE (GATE 3)'].map(content => ({ content, status: 'pending' })) })
  await a.load('handoff')
  expect(file(w, own).match(/^- \[/gm)?.length).toBe(800)
  expect(a.loaded.at(-1)).toContain(`our full step list is ${own}`)
})
test('a step file with numbered boxes is the step list too', async () => {
  const w = app(); const a = await w.boot('a'); place(w, STEPS, '1. [ ] made-up step\n'); await a.load('handoff')
  expect(a.loaded.at(-1)).toContain(STEPS)
})
test('the card says exactly what is missing', () => {
  const s = { is: 'fail' as const, entries: 40, steps: 800, open: 700, isSaved: false }
  expect(sumLine({ ...s, missing: [], lost: 3 })).toBe('The handoff misses 3 open steps')
  expect(sumLine({ ...s, missing: [4], lost: 1 })).toBe('The handoff misses 1 of your 40 messages: 4 and 1 open step')
  expect(sumLine({ ...s, missing: [], stateless: [5, 6] })).toBe('The handoff gives no state for your messages 5, 6')
})
test('a session started by handall carries the old ledger on, though its prompt only names the brief', async () => {
  const w = app(); const b = await w.boot('b')
  let old = ''; for (let i = 0; i < 40; i++) old += entryFor(old, 'a', { at: i * 1000, kind: 'typed', text: demands[i]! })
  place(w, '/work/HANDOFF-shed.ledger.md', old)
  place(w, '/work/task-1.brief.md', '# Brief: continue the handed-off work "shed"\n1. Read it.\nLEDGER: /work/HANDOFF-shed.ledger.md\n')
  const prompt = 'Continue the handed-off work "shed" until every demand in it is achieved and tested. Start now, ask nothing.\nYour complete brief is the file `/work/task-1.brief.md` (Daymark task `task-1`, hand-off document `/work/HANDOFF-shed.md`): Read it in full before anything else and follow it exactly, step by step, to its end.'
  await b.fire('prompt.submit', { text: `Background (from the session that started this one):\nThe user ran /handall.\n\nTask:\n${prompt}`, wait: false, origin: { kind: 'composer' } }, async (e: any) => ({ text: e.text }))
  await w.advance(5000)
  expect(file(w, '/c/lanterns/ledger/b.md')).toContain('CONTINUES: /work/HANDOFF-shed.ledger.md (entries 1 to 40)')
  await b.load('handoff'); expect(b.loaded.at(-1)).toContain('40 entries')
})
