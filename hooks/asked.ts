// A question Claude asks you with its own question tool, answered from the panel for as long as it is open.
//
// The app shows its question in the session and the panel shows the same one with its options. Whichever you answer
// first counts. For the first seconds the app waits for the panel by its own rule, and your press goes in there; after
// that your press ends the call itself with the answer, as the app allows a hook on a tool call to do. Only a press or
// words of yours get here: nothing is ever answered by itself, by a timer or for you.
import type { Beat } from './beat'
import { decisionOf, needKey, needOf, replyKey, type Need, type Reply } from './needs'
import { STALE } from './roster'
import { drop, keysIn, put, take } from './store'

export const TOOL = 'AskUserQuestion'
/** Kept apart from the other asks: versions before this one take those down after half a minute. */
const PLACE = 'aq:'
/** How often the store is asked for your press, and how long the app gets to take an answer it was handed. */
const LOOK = 400
const GRACE = 4000

type Decision = Record<string, any>
type Open = { need: Need; isHeld: boolean; hand?: (d: Decision) => void }
const open = new Map<string, Open>()

/** What the session reads as the answer: the same record the app's own dialog leaves. */
export const resultOf = (questions: unknown, d: Decision): Record<string, unknown> =>
  d.behavior === 'allow' ? { result: { questions, answers: d.updatedInput?.answers ?? {} } } : { deny: String(d.message ?? 'The user did not want to answer this question.') }

/**
 * Runs the question and listens for your press beside it. `run` is the app's own way, which may take hours.
 * The time spent in it does not count against the hook.
 */
export async function answerable($: any, e: any, sid: string, run: () => Promise<any>): Promise<any> {
  const use = String(e.tool_use_id)
  const at = await $.clock.now()
  const need: Need = { ...needOf({ tool_name: TOOL, tool_input: { questions: e.questions }, agent_id: e.agentId, agent_type: e.agentId === undefined ? undefined : 'a helper' }, sid, `q~${sid}-${use}`, at), use }
  const me: Open = { need, isHeld: false }
  let isOver = false
  let settle: (r: unknown) => void = () => undefined
  const pressed = new Promise<any>(r => { settle = r })
  const look = async (): Promise<void> => {
    if (isOver) return
    const c = await take($, replyKey(need.id), { isVersioned: true }).catch(() => undefined)
    const got = c?.value as Reply | undefined
    if (got && !got.isTaken && !isOver) {
      const d = decisionOf(need, got, { tool_input: { questions: e.questions } }) as Decision | undefined
      // Marked as taken by whoever is first, so one press is one answer.
      const mine = d && (await put($, replyKey(need.id), { ...got, isTaken: true }, { ifVersion: c.version }).catch(() => undefined))
      if (d && mine && mine.isSet !== false) {
        const end = () => settle(resultOf(e.questions, d))
        if (!me.isHeld || !me.hand) return end()
        me.hand(d)
        // The app may keep the question to itself all the same: then the call ends with your answer here.
        return void $.clock.after(GRACE, () => { if (!isOver) end() })
      }
      if (!d) await drop($, replyKey(need.id)).catch(() => undefined)
    }
    $.clock.after(LOOK, () => void look().catch(() => undefined))
  }
  open.set(use, me)
  const own = run()
  own.catch(() => undefined)
  // The card is a bonus: a busy store must not hold up the question itself.
  void put($, needKey(need.id), need).then(() => (isOver ? drop($, needKey(need.id)) : undefined)).catch(() => undefined)
  $.clock.after(LOOK, () => void look().catch(() => undefined))
  try {
    return await Promise.race([own, pressed])
  } finally {
    isOver = true
    open.delete(use)
    void Promise.all([drop($, needKey(need.id)), drop($, replyKey(need.id))]).catch(() => undefined)
  }
}

/**
 * The app asks whether the question may be shown: your press within `ms` is its answer. Undefined after that, and the
 * app shows its own question. `lull` is a wait that does not count against the hook.
 */
export async function heldFor($: any, use: string | undefined, input: unknown, ms: number, lull: () => Promise<boolean>): Promise<Decision | undefined> {
  const o = use === undefined ? undefined : open.get(use)
  if (!o) return undefined
  let got: Decision | undefined
  const hand = new Promise<void>(r => { o.hand = d => { got = d; r() } })
  o.isHeld = true
  try {
    const until = (await $.clock.now()) + ms
    while (!got && open.get(use!) === o) {
      const from = await $.clock.now()
      if (from > until) break
      await Promise.race([hand, lull()])
      if (!got && (await $.clock.now()) - from < 300) await Promise.race([hand, $.clock.sleep(400)])
    }
  } finally {
    o.isHeld = false
  }
  return got && (got.behavior === 'allow' ? { ...got, updatedInput: { ...(input as object), answers: got.updatedInput.answers } } : got)
}

/** The open questions of every session. One whose session has closed or gone on since is taken down. */
export async function questionsIn($: any, beats: Beat[], now: number): Promise<Need[]> {
  const out: Need[] = []
  for (const k of (await keysIn($)).filter(k => k.startsWith(PLACE))) {
    const n = (await take($, k)) as Need | undefined
    if (!n) continue
    const b = beats.find(b => b.id === n.sid)
    if (now - n.at > 15_000 && (!b || now - b.at > STALE || b.state !== 'ask')) {
      await drop($, k)
      await drop($, replyKey(n.id))
    } else out.push(n)
  }
  return out
}
/** For the tests, as above. */
export const forgetAsked = () => open.clear()
