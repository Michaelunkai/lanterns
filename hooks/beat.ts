import type { Step } from './estimate'
import type { Hold } from './pause'

/** What each session writes about itself to the mod's own store on this computer. */
export type Beat = {
  v: 1
  /** 2: this session obeys Pause and Resume. */
  ver?: number
  id: string
  /** The desktop app's id for the session, once known. */
  lid?: string
  title: string
  folder: string
  model?: string
  state: 'work' | 'ask' | 'rest' | 'done' | 'hold'
  hold?: Hold
  /** Your own /handoff command, run in this session from the panel. */
  handoff?: { at: number; state: 'waiting' | 'running' | 'done' | 'missing' | 'failed' }
  /** A turn was open when this was written. */
  isMid?: boolean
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
  helpers: number
  ctx?: number
  limits?: { kind: string; pct: number }[]
}
