// Extra demands typed on a card. They wait in the store until the session can take them in
// without losing anything, and each one is handed over once. Plain data and plain functions.

export type Demand = { id: string; text: string; at: number; state: 'waiting' | 'sending' | 'taken' | 'failed'; tries?: number; takenAt?: number; why?: string }

export const newDemand = (text: string, at: number, n: number): Demand => ({ id: at.toString(36) + n.toString(36), text: text.trim().slice(0, 8000), at, state: 'waiting' })

/** Your words come first, as you wrote them. The lines after them only say where the work belongs. */
export const demandText = (list: Demand[]) =>
  `${list.map(d => d.text).join('\n\n')}

(Added from the Lanterns panel, on top of your present work. Keep going with that, add this to your step list as its own concrete steps, and do them where they fit best with related work.)`

/** Kept for a while after it was taken in, so the card can show that it was. */
export const isRecent = (d: Demand, now: number) => (d.state === 'taken' ? now - (d.takenAt ?? d.at) < 180_000 : now - d.at < 7 * 24 * 3_600_000)

/** Asks a session, once, for a list fine enough to follow. About ninety tokens, counted once per session. */
export const FINE_STEPS = `From the Lanterns panel, set by the user: keep your step list fine-grained. Break every demand into small concrete steps, each one action with the check that proves it, and name what it touches. If a list exists, split its coarse steps in place at your next update. Tick a step only once it is done, add steps as you find work, and never merge or drop one.`
