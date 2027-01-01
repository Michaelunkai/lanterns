import { test } from 'bun:test'
import { dump } from './zz-look'
const ALL = [60, 120, 160, 200, 255]
const CASES: [string, any, number[]][] = [
  ['n1', { n: 1 }, ALL], ['n2', { n: 2 }, ALL], ['n5', { n: 5 }, ALL], ['n12', { n: 12 }, ALL], ['n25', { n: 25 }, ALL], ['n60', { n: 60 }, ALL],
  ['o5', { n: 2, steps: 5, open: true }, ALL], ['o40', { n: 5, steps: 40, open: true }, ALL], ['o150', { n: 2, steps: 150, open: true }, ALL],
  ['crew', { n: 3, steps: 5, open: true, crew: true }, ALL], ['crewc', { n: 3, crew: true }, [120, 255]],
  ['menu', { n: 3, menu: 'all-model' }, [60, 160, 255]], ['menub', { n: 2, open: true, steps: 5, menu: 'effort-s0' }, [160]],
  ['ask', { n: 5, perm: true, quest: true }, ALL], ['light', { n: 5, steps: 40, open: true, crew: true, perm: true, quest: true, light: true }, ALL],
]
for (const [tag, k, widths] of CASES) if (!process.env.ONLY || process.env.ONLY.split(',').includes(tag)) test(tag, async () => { await dump(tag, k, widths) }, 180000)
