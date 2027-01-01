// What a pause remembers, and what a resume says. Plain data and plain functions.
import type { Beat } from './beat'

/** What the person last asked of one session, in the store so a restart cannot lose it. */
export type Order = { /** `stop`: end the present reply, and nothing else. */ want: 'pause' | 'run' | 'stop'; at: number; /** A run order one side has taken on: nobody else acts on it. */ isTaken?: boolean }

export type Job = { kind: 'command' | 'watch' | 'helper' | 'workflow'; what: string; /** What it is for, in the session's own words. */ name?: string; /** When it began, and how long it is taken to last. */ at?: number; ms?: number; /** Where a command's output goes: its last line says that it ended. */ file?: string }
export type Hold = {
  at: number
  /** Held by the line at the top, not by you: it goes on by itself at its turn. */
  by?: 'line'
  /** Everything has really stopped. Until then the panel says "Pausing". */
  isStopped: boolean
  /** Automatic messages set aside while paused. */
  aside?: number
  /** Jobs that had ended by themselves when the pause came to them. */
  over?: Job[]
  /** What has not stopped yet, after several tries. */
  stuck?: string
  /** It was in the middle of something, so a resume has to set it going again. */
  isMidway: boolean
  jobs: Job[]
  asked?: string
  /** Turns that tried to start while paused: a message, a schedule, a finished job. */
  held: number
}

const cut = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1) + '…' : t)

/** One of your own slash commands, asked of one session. */
export type Ask = { cmd: string; at: number; isTaken?: boolean; /** The reply that carries it out has begun: from then on it is never begun again. */ isBegun?: boolean }
const bare = (name: string) => name.trim().replace(/^\//, '').toLowerCase()
/** The command as this session lists it: your own first, then one of that name that a plugin brings. */
export const findCommand = (list: { name: string }[], name: string) =>
  (list.find(c => c.name === name) ?? list.find(c => bare(c.name) === bare(name)) ?? list.find(c => bare(c.name).endsWith(':' + bare(name))))?.name.trim().replace(/^\//, '')
/** Whether a skill or command name is this one, with or without a plugin's name in front. */
export const isNamed = (said: unknown, name: string) => typeof said === 'string' && (bare(said) === bare(name) || bare(said).split(':').pop() === bare(name).split(':').pop())
/** Nothing was under way and nothing arrived: lifting the pause is all there is to do. */
export const needsWord = (b: Beat) => !(b.handoff?.state === 'done' && !b.hold) && (b.isCut === true || (!b.hold && b.isMid === true) || (b.hold !== undefined && (b.hold.by === 'line' || b.hold.isMidway || b.hold.held > 0 || b.hold.jobs.length > 0)))

export function resumeText(b: Beat, wasClosed: boolean): string {
  const h = b.hold
  const now = b.steps.find(s => s.status === 'now')
  const live = b.steps.filter(s => s.status !== 'skip')
  const out = h?.by === 'line'
    ? [`${h.isMidway ? 'Carry on exactly where you left off. ' : ''}It is this session's turn now in the queue I set in the Lanterns panel; it had to wait until here${wasClosed ? ', and Claude was closed in between' : ''}.`]
    : [`Carry on exactly where you left off. I pressed Resume in the Lanterns panel after ${h ? 'a pause' : 'this session was cut off'}${wasClosed ? ', and Claude was closed in between' : ''}.`]
  if (now) out.push(`You were on step ${live.indexOf(now) + 1} of ${live.length}: ${cut(now.text, 120)}. Check what that step already changed before you repeat anything.`)
  if (h?.jobs.length) out.push(`The pause ended these. Check their state and start again only what is still needed:\n${h.jobs.slice(0, 8).map(j => `- ${j.kind}: ${cut(j.what, 400)}`).join('\n')}`)
  else if (wasClosed) out.push('Anything that ran in the background then has ended.')
  if (h?.over?.length) out.push(`These had already finished; do not run them again, read their result:\n${h.over.slice(0, 8).map(j => `- ${j.kind}: ${cut(j.what, 400)}`).join('\n')}`)
  if (h?.aside) out.push(`${h.aside} automatic ${h.aside === 1 ? 'message' : 'messages'} (wake-up or job notice) came during the ${h.by === 'line' ? 'wait' : 'pause'} and ${h.aside === 1 ? 'was' : 'were'} set aside: look yourself for what finished.`)
  if (h?.asked) out.push(`You were waiting for my answer: ${cut(h.asked, 140)} Ask me again if you still need it.`)
  if (h?.held) out.push(`Messages that arrived during the ${h.by === 'line' ? 'wait' : 'pause'} are above, still unanswered.${h.by === 'line' ? ' Answer them now.' : ''}`)
  return out.join('\n')
}

/** A task that cannot be stopped because it is already over counts as stopped. */
export const isOver = (reason: string) => /not (found|running)|no (such |running )?task|already|completed|finished|does(n't| not) exist/i.test(reason)
