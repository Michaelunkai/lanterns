// Scrolled down, the totals with Pause all and Resume all stand in one line above the prompt; back at the top it is gone.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { World } from './world'
setDefaultTimeout(60_000)
const words = (x: any): string => (typeof x === 'string' ? x : (Array.isArray(x?.children) ? x.children : []).map(words).join(' '))
const find = (x: any, k: string): any => (x?.props?.key === k ? x : (Array.isArray(x?.children) ? x.children : []).map((y: any) => find(y, k)).find(Boolean))
for (const surface of ['desktop', 'terminal'] as const) test(`${surface}: it comes with the scroll, says what the top says, pauses and resumes all, and goes`, async () => {
  const w = new World() as any, panel = await w.boot('panel'); for (const id of ['a', 'b']) { const p = await w.boot(id); void p.say('Do it', 1e9, undefined, true); await w.advance(500) }
  await w.advance(2000); let at = 0; const pane = async () => { await (surface === 'terminal' ? panel.term(150) : panel.tree(70)); if (at) await scroll(at) }
  const strip = async () => { const r = await panel.fire('ui.render', { component: 'AbovePrompt', requestId: 'band', surface, viewport: { columns: 220, rows: 50 }, props: { bodyColumns: 120, maxRows: 8, hasSurvey: false, isCollapsed: false } }, async () => 0); return r || undefined }
  const scroll = (offset: number) => (at = offset, panel.fire('ui.scroll', { component: 'Pane', requestId: 'lanterns', offset, by: offset, bodyRows: 40 }, async () => ({})))
  await pane(); expect(await strip()).toBeUndefined(); await scroll(3); expect(await strip()).toBeUndefined()
  panel.offset = 40; await scroll(40); let t = await strip(); expect(words(t)).toContain('Pause all 2'); expect(words(t)).not.toContain('Resume all')
  find(t, 'top-hold').props.onPress(); await w.advance(4000); await pane(); t = await strip()
  expect(['a', 'b'].map(id => w.val('s:' + id).state)).toEqual(['hold', 'hold']); expect(words(t)).toContain('Resume all 2'); expect(words(t)).toContain('paused')
  find(t, 'top-run').props.onPress(); await w.advance(5000); await pane(); expect(['a', 'b'].map(id => w.val('s:' + id).state)).toEqual(['work', 'work'])
  find(await strip(), 'top-up').props.onPress(); await w.advance(200); expect(w.scrolls.at(-1).in).toBe('lanterns')
  panel.offset = 0; await scroll(0); expect(await strip()).toBeUndefined()
})
