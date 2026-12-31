// How far off the minutes are on real work: reads the session files in a folder, oldest first, each one
// timed only from those before it. Prints figures alone, no names and no text. bun bench/real.ts ~/.claude/projects
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { calibration, emptyLearned, record } from '../hooks/estimate'
import { pastReader } from '../hooks/past'

const root = process.argv[2]!
const files = readdirSync(root, { recursive: true }).map(String).filter(f => f.endsWith('.jsonl') && !f.includes('subagents')).map(f => ({ path: `${root}/${f}`, ...(({ mtimeMs, size }) => ({ mtimeMs, size }))(statSync(`${root}/${f}`)) }))
let l = emptyLearned()
for (const f of files.filter(f => f.size < 40_000_000).sort((a, b) => a.mtimeMs - b.mtimeMs)) {
  const r = pastReader(l, f.path)
  for (const x of readFileSync(f.path, 'utf8').split('\n')) r.feed(x)
  l = r.learned()
}
const r = record(l)
console.log(`${files.length} files, ${l.steps.length} steps and ${l.talks?.length ?? 0} replies kept; the latest ${r?.n ?? 0} figures shown were off x${r?.factor.toFixed(2)}, enough in ${Math.round((r?.held ?? 0) * 100)}% of cases;`, calibration(l))
