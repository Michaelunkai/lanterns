// A permission question: the app shows its own at once, the card only offers a second place to answer.
import { expect, spyOn, test } from 'bun:test'
import { World } from './world'

test('the note in the session does not say the question is held back', async () => {
  process.env.LOUD = '1'
  const said: string[] = []
  const spy = spyOn(console, 'log').mockImplementation((...a: unknown[]) => void said.push(a.join(' ')))
  try {
    const w = new World(); const a = await w.boot('a'); void a.say('Do it'); await w.advance(2000)
    void a.asks('Bash', { command: 'ls' }); await w.advance(2000)
    a.inApp('allow'); await w.advance(2000)
    const note = said.filter(s => s.includes('card in the panel'))
    expect(note.length).toBe(1)
    expect(note[0]).not.toContain('appears here')
    expect(a.decided.map((d: any) => d.by)).toEqual(['app'])
  } finally {
    spy.mockRestore(); delete process.env.LOUD
  }
}, 60_000)
