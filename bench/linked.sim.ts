// Archiving sessions that are linked to Remote Control, which the app refuses by itself (seen in the real app, 2027-01-01).
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
const start = async () => { const w = new World() as any, panel = await w.boot('panel'); for (const id of ['a', 'b']) { const p = await w.boot(id); void p.say('Do it', 1e9, undefined, true); await w.advance(600) } return { w, panel } }
test('a working, linked session: one press stops it, its link goes, and it is archived', async () => {
  const { w, panel } = await start(); w.linked.add('a'); w.linked.add('b'); await panel.press('arch-a'); await w.advance(4000)
  expect(w.archived).toEqual(['a']); expect(w.unlinked).toEqual(['a']); expect(await panel.text()).toContain('Archived "Session a"')
})
test('one that is not linked keeps everything as it is: no link is touched', async () => { const { w, panel } = await start(); await panel.press('arch-a'); await w.advance(4000); expect(w.archived).toEqual(['a']); expect(w.unlinked).toEqual([]) })
test('Archive idle takes the linked ones that rest, and leaves a linked one that works alone, link and all', async () => {
  const { w, panel } = await start(); await w.procs.get('a').finish('All of it is done.'); await w.advance(3000); w.linked.add('a'); w.linked.add('b')
  void panel.say('Look', 1e9, undefined, true); await w.advance(1000); await panel.click('sweep'); await w.advance(5000)
  expect(w.archived).toEqual(['a']); expect(w.unlinked).toEqual(['a']); expect(w.linked.has('b')).toBe(true)
})
test('where the app refuses for good, the card says so, in its own session too, and nothing claims that it was archived', async () => {
  for (const id of ['a', 'panel']) {
    const { w, panel } = await start(); void panel.say('Look', 1e9, undefined, true); await w.advance(1000); w.linked.add(id); w.noUnlink = true
    await panel.press('arch-' + id); await w.advance(20_000); const t = await panel.text()
    expect(w.archived).toEqual([]); expect(t).toContain('was not archived'); expect(t).not.toContain('Archived "')
    for (let i = 0; i < 12; i++) { await w.advance(4000); expect(await panel.text()).not.toContain('Archived "') }
  }
})
