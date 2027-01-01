import { test } from 'bun:test'
import { dump } from './zz-look'
const ALL = [60, 120, 160, 220, 255]
const CASES: [string, any, number[]][] = [
  ['n1', { n: 1 }, ALL], ['n2', { n: 2 }, [120, 220]], ['n5', { n: 5 }, ALL], ['n11', { n: 11 }, [120, 255]], ['n25', { n: 25 }, ALL], ['n60', { n: 60 }, [60, 160, 255]],
  ['o5', { n: 2, steps: 5, open: true }, [60, 160, 255]], ['o40', { n: 5, steps: 40, open: true }, ALL], ['o150', { n: 2, steps: 150, open: true }, [120, 220]],
  ['crew', { n: 3, steps: 5, open: true, crew: true }, ALL], ['crewc', { n: 3, crew: true }, [120, 255]],
  ['ask', { n: 5, perm: true, quest: true }, ALL], ['light', { n: 5, steps: 40, open: true, crew: true, perm: true, quest: true, light: true }, [60, 160, 255]],
]
for (const [tag, k, widths] of CASES) if (!process.env.ONLY || process.env.ONLY.split(',').includes(tag)) test(tag, async () => { await dump(tag, k, widths) }, 180000)
