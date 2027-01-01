// Scrolled down, nothing above may change its height: the app keeps your place as pixels from the top.
import { expect, setDefaultTimeout, test } from 'bun:test'
import { busy } from './scroll.world'
import { newRooms, spare, tall } from '../hooks/tall'
setDefaultTimeout(120_000)
test('a part keeps its room; scrolled down it is cut instead of growing; at the top it grows, with room in advance', () => {
  const r = newRooms()
  expect(spare(r, 'a', 100, 0, 40)).toEqual({ left: 40 }); expect(spare(r, 'a', 60, 1000, 40)).toEqual({ left: 80 }); expect(spare(r, 'a', 130, 2000, 40)).toEqual({ left: 10 })
  r.isDown = true; expect(spare(r, 'a', 200, 3000, 40)).toEqual({ left: 0, cut: 140 }); r.isDown = false; expect(spare(r, 'a', 200, 4000, 40)).toEqual({ left: 40 })
})
for (const cols of [220, 100]) test(`three minutes of busy sessions, scrolled down, ${cols} columns: the height above stays, and no part comes or goes`, async () => {
  process.env.DOWN = '1'
  const seen: { h: number; keys: string }[] = []
  const keys = (x: any): string[] => (x?.props?.key ? [String(x.props.key)] : []).concat((x?.children ?? []).flatMap?.((y: any) => keys(y)) ?? [])
  await busy(cols, 3, t => seen.push({ h: tall(t), keys: keys(t).filter(k => /^(sec|box|fam)-/.test(k)).join() }))
  delete process.env.DOWN
  const late = seen.slice(3), moved = late.filter((x, i) => i > 0 && Math.abs(x.h - late[i - 1]!.h) > 24).length
  console.log(cols, 'columns:', moved, 'of', late.length, 'drawings changed the height')
  expect(moved).toBeLessThanOrEqual(3); expect(new Set(late.map(x => x.keys)).size).toBe(1)
})
