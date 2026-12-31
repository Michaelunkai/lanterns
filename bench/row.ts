// What the queue's tests share: sessions that work through steps, and a world that counts who is at it.
import type { Line, Place } from '../hooks/line'
import { World } from './world'
const names = (n: number) => Array.from({ length: n }, (_, i) => `Part ${i + 1}`)
const list = (p: any, n: number, done: number) => p.tool('TodoWrite', { todos: names(n).map((content, i) => ({ content, status: i < done ? 'completed' : i === done ? 'in_progress' : 'pending' })) })
/** Works through its steps like a model does, two actions a step, and may end its reply early. */
export function works(p: any, steps: number, perTurn = 1000) {
  let acts = 0, inTurn = 0
  p.done ??= 0
  p.brain = async () => {
    if (!p.isListed) { p.isListed = true; await list(p, steps, p.done) }
    acts++; inTurn++
    if (acts >= 2 && p.done < steps) { acts = 0; p.done++; await list(p, steps, p.done) }
    if (p.done >= steps || inTurn >= perTurn) { inTurn = 0; p.isEnding = true; p.saying = p.done >= steps ? 'All of it is done.' : 'Some parts are done.' }
  }
}
export type Log = { id: string; at: number; n: number }
/** A world that notes at every request how many sessions are in a reply that has reached the model. */
export function watched(most: () => number) {
  const w = new World(), log: Log[] = [], over: Log[] = []
  const boot = w.boot.bind(w)
  const eye = (p: any) => {
    let n = p.requests
    Object.defineProperty(p, 'requests', { get: () => n, set: (v: number) => {
      n = v
      if (p.turn) p.turn.isIn = true
      const at = [...w.procs.values()].filter(q => q.alive && q.turn?.isIn && !q.turn.isAborted && !q.isAsked).length
      log.push({ id: p.id, at: w.now, n: at }); if (at > most()) over.push({ id: p.id, at: w.now, n: at })
    } })
  }
  w.boot = async (id: any, o: any) => {
    const old = w.procs.get(id); const p: any = await boot(id, o); eye(p)
    if (old?.plan) { p.plan = old.plan; p.done = old.done; p.isListed = old.isListed; works(p, p.plan[0], p.plan[1]) }
    return p
  }
  return { w, log, over }
}
export const start = async (w: World, id: string, steps = 4, perTurn = 1000) => { const p = await w.boot(id); p.plan = [steps, perTurn]; works(p, steps, perTurn); void p.say('Do ' + id, 1e9, undefined, true); await w.advance(50); return p }
export const FILE = '/lanterns/queue/queue.json'
export const line = (w: World): Line => { const f = [...w.owns].find(([k]) => k.endsWith(FILE)); try { return f && JSON.parse(f[1].v) } catch { return { isOn: true, most: 1, list: [] } } }
export const states = (w: World) => Object.fromEntries((line(w)?.list ?? []).map((p: Place) => [p.id, p.state]))
export const until = async (w: World, f: () => boolean, ms: number) => { const end = w.now + ms; while (!f() && w.now < end) await w.advance(1000); return f() }
