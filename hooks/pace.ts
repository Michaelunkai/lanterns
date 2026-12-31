// Nothing is skipped and nothing stops by itself: what left a step list without being done, and which
// closing questions only ask leave to go on. Plain data and plain functions.
import type { Demand } from './demand'
import type { Step } from './estimate'

const SMALL = new Set('the and for with that this from into your then than them they are was not all any its can will each one two has have also only when after before'.split(' '))
const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const words = (t: string) => norm(t).split(' ').filter(w => w.length > 2 && !SMALL.has(w))
/** Most of its telling words stand elsewhere: it was said anew or cut finer, not left out. */
const covered = (text: string, bag: Set<string>) => {
  const w = words(text)
  return w.length > 0 && w.filter(x => bag.has(x)).length / w.length >= 0.6
}
const bagOf = (texts: string[]) => new Set(texts.flatMap(words))
const isOpen = (s: Step) => s.status === 'now' || s.status === 'todo'

/** Most of its planned steps stand in the list. The closing check every plan ends with says nothing about which demand. */
const planned = (d: Demand, bag: Set<string>) => {
  const own = (d.steps ?? []).filter(s => !/^(?:check every part of this demand|prove it works) in a real test$/i.test(s.text.trim()))
  return own.length > 0 && own.filter(s => covered(s.text, bag)).length * 2 > own.length
}

/**
 * What is missing from the list `after`: steps that were open in `before` and are neither there, nor marked,
 * nor said anew in new steps, and demands from the panel that reached the session and never got a step.
 */
export function missing(before: Step[], after: Step[], demands: Demand[] = []): string[] {
  // A list nothing of which was ever ticked, replaced by a far longer one, was only a start.
  const isStart = !before.some(s => s.status === 'done') && after.length >= 1.5 * before.length
  const added = bagOf(after.filter(s => !before.some(b => b.id === s.id)).map(s => s.text))
  const stays = (o: Step) => after.findIndex(s => s.id === o.id || norm(s.text) === norm(o.text))
  const lost = isStart ? [] : before.filter(o => isOpen(o) && !o.isGuess && stays(o) < 0 && !covered(o.text, added))
  // Cut finer in other words: at least two new steps stand, for each one gone, between the same neighbours.
  const gone = lost.filter(o => {
    const i = before.indexOf(o)
    const prev = before.slice(0, i).reverse().find(s => stays(s) >= 0)
    const next = before.slice(i + 1).find(s => stays(s) >= 0)
    const from = prev ? stays(prev) + 1 : 0
    const to = next ? stays(next) : after.length
    const fresh = after.slice(from, to).filter(s => !before.some(b => b.id === s.id)).length
    const peers = lost.filter(x => { const j = before.indexOf(x); return (!prev || j > before.indexOf(prev)) && (!next || j < before.indexOf(next)) }).length
    return fresh < 2 * peers
  })
  const all = bagOf(after.map(s => s.text))
  const unlisted = demands.filter(d => d.state === 'taken' && !covered(d.text, all) && !planned(d, all))
  return [...gone.map(s => s.text), ...unlisted.map(wordsOf)]
}
/** A demand as it is named among the missing. */
export const wordsOf = (d: Pick<Demand, 'text'>) => d.text.replace(/\s+/g, ' ').trim().slice(0, 160)

/** After a list changed: all that is missing now, those of earlier changes that did not come back included. */
export function track(dropped: string[] | undefined, before: Step[], after: Step[]): string[] | undefined {
  const there = new Set(after.map(s => norm(s.text)))
  const bag = bagOf(after.map(s => s.text))
  const out = [...new Set([...(dropped ?? []).filter(t => !there.has(norm(t)) && !covered(t, bag)), ...missing(before, after)])]
  return out.length ? out.slice(0, 40) : undefined
}
/** Those the session has not been told about. Each is told once. */
export const untold = (dropped: string[] | undefined, told: string[] | undefined): string[] => (dropped ?? []).filter(t => !told?.includes(t))

export const putBack = (texts: string[]) => `From the Lanterns panel, automatic: these are missing from your step list, and nothing may be skipped:
${texts.slice(0, 12).map(t => '- ' + t).join('\n')}${texts.length > 12 ? `\n- and ${texts.length - 12} more` : ''}
Put each back as a step and do it. One that is already done or truly no longer applies stays in the list, marked done or cancelled, with why in its text. Then carry on.`

/** The card's words for it. */
export const droppedLine = (n: number) => `${n} ${n === 1 ? 'step was' : 'steps were'} dropped from the list: put back`

// ---- a question that only asks leave to go on ----

const GO = '(?:continue|go on|go ahead|proceed|carry on|keep going|keep working|resume|move on)'
const WHAT = '(?:\\s+(?:now|from here|working|(?:with|to|on to)\\s+(?:(?:the\\s+)?(?:next|rest|remaining|remainder|other)\\b[^?]{0,60}|(?:step|part|item|phase)\\s+\\d+[^?]{0,60}|it|this|that|these|them)))?'
const LEAVE = [
  new RegExp(`^(?:(?:shall|should|may|can)\\s+(?:i|we)|(?:do you )?want me to|would you like me to|(?:are you )?(?:ok|okay|happy|ready)(?: for me)? to)\\s+${GO}${WHAT}\\s*\\?$`, 'i'),
  new RegExp(`^${GO}${WHAT}\\s*\\?$`, 'i'),
  new RegExp(`^(?:let me know|tell me)\\s+(?:if|whether|when)\\s+(?:i should|you(?:'d| would)? (?:like|want) me to|you want me to)\\s+${GO}${WHAT}\\s*[.?!]?$`, 'i'),
]
/** Going on would be more than going on: it stays yours. */
const YOURS = /\b(?:delete|remove|erase|wipe|overwrite|drop|force|push|deploy|publish|send|pay|buy|purchase|format|reset|uninstall|reboot|shut ?down|migrate|approval|permission|password|sign[- ]in|log[- ]in)\b/i
/** In the question itself every form of them counts. */
const ASKED = /\b(?:delet|remov|eras|wip|overwrit|drop|forc|push|deploy|publish|releas|send|pay|buy|purchas|format|reset|revert|discard|clear|clean|kill|uninstall|install|reboot|restart|shut|migrat|merg|commit|charg|order|approv|permission|password|sign|log(?:ging)? ?in)\w*/i

/**
 * Whether a reply ends only by asking leave to go on, which is no real question. Narrow on purpose: any other
 * question, anything held for your word, or anything that cannot be undone nearby, and it is left to you.
 */
export function asksLeave(answer: string): boolean {
  const tail = answer.replace(/[*_`#"“”]/g, '').trim().split(/\n\s*\n/).slice(-2).join('\n').slice(-700)
  const sentences = (tail.match(/[^.!?\n]+(?:[.!?]+|$)/gm) ?? []).map(s => s.trim()).filter(Boolean)
  const last = sentences.at(-1)
  if (!last || !LEAVE.some(r => r.test(last)) || YOURS.test(tail) || ASKED.test(last)) return false
  return !sentences.slice(0, -1).some(s => /\?$|\b(?:(?:wait(?:ing)?) (?:for|on) you|need(?:s)? your|please (?:confirm|approve|choose|decide))\b/i.test(s) && !LEAVE.some(r => r.test(s)))
}
