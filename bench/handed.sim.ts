// The panel's handoff says what your own /handoff needs: the real title, and demands not yet in the chat.
// Every name and demand here is made up, and the saved handoffs are a map in memory: no task app is touched.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
import { handoffNote, realTitle, unsaid } from '../hooks/handed'
setDefaultTimeout(60_000)
const skill = ['/c/skills/handoff/SKILL.md']
const plan = (p: any) => p.tool('TodoWrite', { todos: [{ content: 'Read it', status: 'completed' }, { content: 'Build it', status: 'in_progress' }] })
const busy = async (w: World, id: string) => { const p = await w.boot(id); void p.say('Do ' + id); await w.advance(2000); await plan(p); return p }
/** Saving as the command saves: under the title it was told, and one already there is updated. */
const save = (store: Map<string, string>, text: string) => {
  const title = /exactly: (.*)$/m.exec(text)?.[1]
  expect(title).toBeDefined()
  store.set(title!, text)
}

test('the handoff button gives the command the sidebar title, so the same saved handoff is updated', async () => {
  const w = new World(); w.files = skill; const panel = await w.boot('panel'); const a = await busy(w, 'a')
  const title = '/demo "quoted" title that runs on well past sixty characters to stay whole'
  a.set = { title }; const store = new Map([[title, 'earlier']]); await w.advance(6000)
  for (let i = 0; i < 2; i++) {
    await panel.press('hand-a'); await w.advance(60_000)
    save(store, a.loaded.at(-1))
    void a.say('carry on'); await w.advance(3000); await plan(a); await w.advance(6000)
  }
  expect(a.ranCommands).toEqual(['handoff', 'handoff'])
  expect([...store.keys()]).toEqual([title]); expect(store.get(title)).toStartWith('body of handoff')
})
test('a typed /handoff is told the same as the button', async () => {
  const w = new World(); w.files = skill; const a = await busy(w, 'a'); a.set = { title: 'Demo work' }
  await a.load('handoff'); expect(a.loaded.at(-1)).toContain('exactly: Demo work')
  await a.load('alloff'); expect(a.loaded.at(-1)).toBe('body of alloff')
})
test('a demand still waiting in the panel goes into the handoff', async () => {
  const w = new World(); w.files = skill; const panel = await w.boot('panel'); const a = await busy(w, 'a'); await w.advance(6000)
  w.dropNext = 1000; await panel.type('a', 'also paint the made-up fence'); await w.advance(3000)
  await panel.press('hand-a'); await w.advance(60_000)
  expect(a.loaded.at(-1)).toContain('- also paint the made-up fence')
})
test('a session without this mod is told the file to follow and its title', async () => {
  const w = new World(); w.files = skill; const panel = await w.boot('panel'); const p = w.plain('p'); void p.say('x'); await w.advance(9000)
  await panel.press('hand-app:local_p'); await w.advance(3000)
  const said = p.prompts.at(-1)
  expect(said).toContain('Read /c/skills/handoff/SKILL.md in full'); expect(said).toContain('/handoff'); expect(said).toContain('exactly: ')
  expect(said.startsWith('/')).toBe(false)
})
test('placeholders are no title, and only unheard demands are listed', () => {
  expect([realTitle('Session'), realTitle(''), realTitle(undefined), realTitle('Demo')]).toEqual([undefined, undefined, undefined, 'Demo'])
  const d = (state: string) => ({ state, text: state }) as any
  expect(unsaid(['waiting', 'sending', 'sent', 'taken', 'listed', 'done', 'failed'].map(d))).toEqual(['waiting', 'sending', 'sent', 'failed'])
  expect(handoffNote(undefined, [])).toBe('')
})
test('a session ordered by /alloff reads the command file and is told its title and waiting demands', async () => {
  const w = new World(); w.files = [...skill, '/c/skills/alloff/SKILL.md']; const panel = await busy(w, 'panel'); const a = await busy(w, 'a'); a.set = { title: 'Demo ordered work' }; await w.advance(6000)
  w.dropNext = 1000; await panel.type('a', 'also sweep the made-up yard'); await w.advance(3000)
  await panel.press('all-alloff'); await w.advance(900); await panel.press('all-alloff'); await w.advance(60_000)
  const told = a.notes.join('\n')
  expect(told).toContain('exactly: Demo ordered work'); expect(told).toContain('- also sweep the made-up yard')
})
