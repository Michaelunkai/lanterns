import type { Step } from './estimate'
import type { Asked } from './talks'
import type { Due } from './due'
import type { Want } from './models'
import type { Hold } from './pause'
import type { Going, Next } from './going'
import type { Spent } from './spent'
import type { Trail } from './trail'
import type { Kid } from './kids'
import type { Sum } from './ledger'

/** What each session writes about itself to the mod's own store on this computer. */
export type Beat = {
  v: 1
  /** 2: this session obeys Pause and Resume. 3: it takes its added demands itself, each by its own record. */
  ver?: number
  /** The version that wrote this and when it loaded, as in 0.6.0@1767190000000. */
  app?: string
  id: string
  /** The desktop app's id for the session, once known. */
  lid?: string
  /** It runs in a terminal: the app does not know it. */
  term?: boolean
  /** Pinned from the panel, and off the panel until your next message there: for terminal sessions alone. */
  pin?: boolean
  away?: number
  /** Brought back by Undo: its card stands for a while though nothing runs in it. */
  back?: number
  /** How many steps its list tool last held, and how many its own file: the longer one is its list. */
  toolN?: number
  fileN?: number
  /** The session whose command or helper started this run. While that one lives, this is part of it and has no card. */
  under?: string
  title: string
  folder: string
  /** The whole folder path, to find the session in the app's list before its id there is known. */
  cwd?: string
  /** What its last request to the model really ran on. */
  model?: string
  /** The effort in force. Unset where the model has none or it is not known. */
  effort?: string
  want?: Want
  state: 'work' | 'ask' | 'rest' | 'done' | 'hold'
  hold?: Hold
  /** Your own /handoff command, run in this session from the panel. */
  handoff?: { at: number; state: 'waiting' | 'running' | 'done' | 'missing' | 'failed'; /** What its save's check found. */ sum?: Sum }
  /** Just opened, with nothing asked of it yet: it has a card all the same. */
  isNew?: boolean
  /** A turn was open when this was written. */
  isMid?: boolean
  /** How it goes on by itself until its steps are done. */
  go?: Going
  /** It goes on by itself then, and what it waits for. */
  next?: Next
  /** Closed or crashed in the middle of its work. */
  isCut?: boolean
  /** What it waits for, in a few plain words. */
  ask?: string
  /** Wall time of the last sign of life, and of the last tool or reply. */
  at: number
  moved: number
  startedAt: number
  /** Working clock: ms so far, plus the time since `since` while it runs. */
  ms: number
  since?: number
  /** Working clock when the present turn began. */
  turn: number
  steps: Step[]
  /** How many steps the list had at first. */
  first: number
  doing?: { what: string; since: number }
  /** When the step under way was last named as standing still. */
  nudgedAt?: number
  helpers: number
  /** The id Claude Code has for it now: another one than its own after a /resume. */
  sid?: string
  /** It wrote no record here: it is known from Claude Code's own list of open sessions. */
  isListed?: boolean
  /** What it started and what became of it: sub-agents and background jobs. They stand under it on the panel. */
  kids?: Kid[]
  /** The app's id of the session that started this one. */
  parent?: string
  /** Wake-ups it has set for itself that are still to come. */
  wakes?: number
  /** What the present reply is about, for its length: words as numbers, never as text. */
  asked?: Asked
  /** Runs without this mod, and its steps come from its own file. */
  isRead?: boolean
  /** Commands and watches still running in the background, in a few words each. */
  jobs?: string[]
  /** The countdown: made once, moved only by new facts or added work. */
  due?: Due
  /** The time left as it stands on the card, which walks towards `due`. */
  shown?: { total: number; t: number; adds: string; why: string; target: number; k: number }
  /** For a session without this mod: its countdown runs on the wall clock, less the time it stood still. */
  stood?: { ms: number; at?: number }
  /** What it did in the present step, newest last, and how many such actions there were. */
  /** Time spent waiting on its own calls: nothing else moved meanwhile. */
  waited?: number
  acts?: { step: number; n: number; list: Act[] }
  /** It has been asked for a finely cut step list, on this reading of the clock. */
  told?: number
  /** The step it was last asked to cut finer because it ran long. */
  nudged?: number
  /** All steps it was ever asked that for. */
  nudges?: number[]
  /** Open steps that left the list undone and have not come back, and those it has been told about. */
  dropped?: string[]
  droppedTold?: string[]
  /** It has been told where to keep its list when it has no task-list tool. */
  toldFile?: number
  /** Its list comes from that file: the file's time of change when it was last read. */
  filed?: number
  /** Its colour and figure, chosen once by the session itself: every panel shows it in this one, whoever else comes or goes. */
  hue?: number
  /** What it last waited for, and when that should be over: kept while it runs, also while the session works on. */
  until?: { at: number; ids: string[] }
  /** The next steps it adds are old ones cut finer, not new work. */
  isCutting?: boolean
  /** The last messages it wrote in its own chat, oldest first. */
  says?: { at: number; text: string; isLive?: boolean }[]
  ctx?: number
  limits?: { kind: string; pct: number }[]
  /** When its record was last written, where the panel has put a newer time in `at`. */
  heard?: number
  /** Tokens and cost so far. */
  spent?: Spent
  /** Files written, last commands and background jobs, kept short. */
  trail?: Trail
  /** It takes a number of sub-agents: the number it has heard, and the last Stop it has carried out. */
  agents?: { n?: number; stopped?: number }
}

export type Act = { what: string; ms?: number; isNo?: boolean }
/** The session's working clock. */
export const working = (b: Beat, now: number) => b.ms + (b.since === undefined ? 0 : Math.max(0, now - b.since))
/** The clock its countdown is read from. It stands still while the session waits for you or is paused. */
export const reading = (b: Beat, now: number) => (b.stood ? (b.stood.at ?? now) - b.stood.ms : b.due?.kind === 'jobs' ? now : working(b, now))
