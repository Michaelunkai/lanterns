// What holds a session up is seen, by the panel's own word and by the count in bench/blocks.ts. Made-up lines only.
import { expect, test } from 'bun:test'
import { heed, heldUp, newHeed } from '../hooks/speed'
import { count, logEvents, merge } from './blocks-read'

test('a sleep inside a loop or on its own line is a wait', () => {
  for (const command of ['for i in 1 2 3; do sleep 30; done', 'make &\nsleep 90\ncat log', 'if true; then sleep 45; fi', 'for i in $(seq 90); do grep -q done log && break; sleep 2; done'])
    expect(heed(newHeed(), 'Bash', { command }, 2)).toContain('only waited')
  expect(heed(newHeed(), 'Bash', { command: 'for f in a b; do cat $f; sleep 1; done' }, 2)).toBeUndefined()
  expect(heed(newHeed(), 'Bash', { command: 'sleep 300' }, 2, 40)).toBeUndefined()
  // A script that is only written to a file does not wait now.
  expect(heed(newHeed(), 'Bash', { command: "cat > t.sh <<'E'\nsleep 900\nE\nbash -n t.sh" }, 2)).toBeUndefined()
  expect(heed(newHeed(), 'Bash', { command: "cat > t.sh <<'E'\necho\nE\nsleep 90" }, 2)).toContain('only waited')
})
test('a command of over a minute is told', () => {
  expect(heed(newHeed(), 'Bash', { command: 'bun test' }, 2, 90_000)).toContain('held this session')
})

const at = (s: number) => new Date(Date.UTC(2027, 0, 1, 0, 0, s)).toISOString()
const use = (s: number, id: string, name: string, input: object, stop?: string) => JSON.stringify({ type: 'assistant', uuid: 'a' + s + id, timestamp: at(s), message: { stop_reason: stop, content: id ? [{ type: 'tool_use', id, name, input }] : [] } })
const res = (s: number, id: string) => JSON.stringify({ type: 'user', uuid: 'r' + id, timestamp: at(s), message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] } })

test('calls sent together are timed once, an open step list is seen, and a copied line counts once', () => {
  const lines = [use(0, 'p', 'mcp__ccd_turn__update_plan', { items: [{ content: 'x', status: 'pending' }] }), res(0, 'p'),
    use(0, 'b', 'Bash', { command: 'sleep 200' }), use(1, 'q', 'Read', {}), res(200, 'b'), res(201, 'q'),
    use(201, '', '', {}, 'end_turn'), JSON.stringify({ type: 'user', uuid: 'u', timestamp: at(501), message: { content: 'go on' } })]
  const rows = merge([...count(lines, 's', 0), ...count(lines, 's2', 0)])
  expect(rows.map(r => [r.kind, r.n, r.min])).toEqual([['reply ended with steps open', 1, 5], ['waited on a sleep or watcher', 1, 3.3]])
})
test('the time hooks took is summed by event and file, without their words', () => {
  const hook = JSON.stringify({ type: 'attachment', uuid: 'h', timestamp: at(0), attachment: { type: 'hook_success', hookEvent: 'PreToolUse', command: 'node x/hooks/guard.mjs', durationMs: 60_000 } })
  const stop = JSON.stringify({ type: 'system', subtype: 'stop_hook_summary', uuid: 's', timestamp: at(1), hookInfos: [{ command: 'node x/hooks/end.mjs', durationMs: 30_000 }] })
  expect(merge(count([hook, stop], 's', 0)).map(r => [r.kind, r.what, r.min])).toEqual([['time in hooks that finished', 'PreToolUse, x/guard.mjs', 1], ['time in hooks that finished', 'Stop, x/end.mjs', 0.5]])
})
test('a permission card and a press nothing answered are read from the app log', () => {
  const id = '00000000-0000-0000-0000-000000000000'
  const ev = logEvents([`2027-01-01 04:00:00 [info] Emitted tool permission request ${id} for Bash in session local_x`,
    `2027-01-01 04:02:00 [info] Received permission response for ${id}: once (tool: Bash)`,
    '2027-01-01 04:03:00 [warn] [LOCAL_SESSION] engine surface: ui_press not handled {"plugin":"lanterns","handle":7,"key":"sweep"}'], 0)
  expect(ev.map(e => [e.kind, e.ms])).toEqual([['permission card', 120_000], ['press nothing answered', 0]])
})
