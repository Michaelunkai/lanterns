// What stopped or slowed the sessions of the last hours: counts, minutes and sessions per kind, from the app's
// logs and the transcripts. Read only. It prints names of tools and hook files and numbers, never any text.
//   bun bench/blocks.ts [out.md] [hours]
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { count, logEvents, merge, table, type Ev } from './blocks-read'

const home = homedir()
const LOGS = join(home, 'AppData/Local/Claude/logs')
const PROJECTS = join(home, '.claude/projects')
const PARTS = 8

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? files(join(dir, d.name)) : d.name.endsWith('.jsonl') ? [join(dir, d.name)] : []))

if (process.argv[2] === '--part') {
  const { since, list } = JSON.parse(readFileSync(0, 'utf8')) as { since: number; list: string[] }
  const out: Ev[] = []
  for (const f of list) {
    const session = f.slice(PROJECTS.length + 1).split(/[\\/]/)[1]!.replace('.jsonl', '')
    out.push(...count(readFileSync(f, 'utf8').split('\n'), session, since))
  }
  process.stdout.write(JSON.stringify(out))
} else {
  const t0 = Date.now(), hours = Number(process.argv[3] ?? 36), since = t0 - hours * 3_600_000
  const list = files(PROJECTS).map(f => ({ f, s: statSync(f) })).filter(x => x.s.mtimeMs >= since).sort((a, b) => b.s.size - a.s.size)
  const parts = Array.from({ length: PARTS }, () => ({ size: 0, list: [] as string[] }))
  for (const x of list) { const p = parts.reduce((a, b) => (b.size < a.size ? b : a)); p.list.push(x.f); p.size += x.s.size }
  const done = await Promise.all(parts.map(async p => {
    const proc = Bun.spawn([process.execPath, import.meta.path, '--part'], { stdin: new TextEncoder().encode(JSON.stringify({ since, list: p.list })), stdout: 'pipe', stderr: 'inherit' })
    const out = await new Response(proc.stdout).text()
    if ((await proc.exited) !== 0) throw new Error('a part failed')
    return JSON.parse(out) as Ev[]
  }))
  const logs = ['main1.log', 'main.log', 'claude.ai-web.log'].flatMap(f => { try { return logEvents(readFileSync(join(LOGS, f), 'utf8').split('\n'), since) } catch { return [] } })
  const rows = merge([...done.flat(), ...logs])
  const text = `# What stopped or slowed sessions, last ${hours} h\n\n${list.length} transcripts (sub-agents included). Minutes are summed over sessions, so they can pass the clock time. Each transcript event is counted once, in one kind; a permission card (from the app log) also lies inside the time of its call. Hooks of one event run side by side, so their summed time is above what was waited. A gap after a reply is counted up to ${30} min. Made by \`bun bench/blocks.ts\`.\n\n${table(rows)}\n`
  if (process.argv[2]) writeFileSync(process.argv[2], text)
  console.log(text, `\n${Math.round((Date.now() - t0) / 1000)} s`)
}
