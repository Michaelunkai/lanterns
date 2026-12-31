// Five made-up sessions, for `/lanterns demo` and for the tests.
import type { Beat } from './beat'
import { nextList, startReply } from './due'
import type { Need } from './needs'
import { emptyLearned, estimate, estimateTurn, learnSteps, type Learned, type Step } from './estimate'
const MIN = 60_000

function steps(list: [string, number][], done: number, spent: number): { steps: Step[]; ms: number } {
  let t = 0
  const out = list.map(([text, m], i): Step => {
    const a = t
    if (i < done) t += m * MIN
    return i < done ? { id: i + 1, text, status: 'done', a, b: t } : i === done ? { id: i + 1, text, status: 'now', a } : { id: i + 1, text, status: 'todo' }
  })
  return { steps: out, ms: t + (done < list.length ? spent * MIN : 0) }
}

export function demoBeats(now: number, start: number, held: Set<string>): Beat[] {
  const live = now - start
  const make = (i: number, title: string, folder: string, model: string, state: Beat['state'], s: { steps: Step[]; ms: number }, more: Partial<Beat> = {}): Beat => ({
    v: 1, ver: 3, app: '0.6.0@0', id: `demo-${i}`, lid: `local_demo${i}`, title, folder, model, state, at: now, moved: now - 3000, startedAt: start - (60 - i) * MIN, ms: s.ms + (state === 'work' ? live : 0), turn: 0,
    steps: s.steps, first: s.steps.length, helpers: 0, ctx: 20 + i * 11, ...more,
  })
  const all = [
    make(1, 'Recipe site: faster search', 'recipe-site', 'claude-opus-5-6', 'work', steps([['Read how the search works', 3], ['Find what makes it slow', 7], ['Keep recent results ready', 14], ['Run the search tests', 6], ['Build and check the new version', 9]], 3, 2.4), { says: [{ at: start - 210000, text: 'I found the slow part: every search reads all recipes again.' }, { at: start - 140000, text: 'Recent results are now kept ready, so a repeated search answers at once.' }, { at: start - 70000, text: 'Now I am running the search tests.' }], effort: 'high', doing: { what: 'Running npm test', since: start - 40_000 }, helpers: 2 }),
    make(2, 'Weather app: installer and updates', 'weather-app', 'claude-sonnet-5-6', 'ask', steps([['Read the current installer script', 4], ['Write the update check', 12], ['Sign the installer', 5], ['Test an update from the old version', 8]], 2, 1.2), { says: [{ at: start - 140000, text: 'The update check is written.' }, { at: start - 70000, text: 'Which certificate should sign the installer?' }], effort: 'medium', ask: 'Asks: which certificate should sign the installer?' }),
    make(3, 'Photo album: smart covers', 'photo-album', 'claude-opus-5-6', 'work', steps([['Investigate albums with no cover', 5], ['Implement the cover picker', 16], ['Fix wrong picks for old photos', 11], ['Add a cache for covers', 8], ['Test with 200 albums', 7], ['Update the docs', 3], ['Commit and push', 1]], 1, 9), { says: [{ at: start - 140000, text: '23 albums have no cover, and all of them hold only videos.' }, { at: start - 70000, text: 'I am writing the picker so that it takes a still from the first video.' }], effort: 'medium', doing: { what: 'Editing cover-picker.ts', since: start - 12_000 }, acts: { step: 2, n: 23, list: [{ what: 'Reading album.ts', ms: 400 }, { what: 'Searching for coverFor', ms: 900 }, { what: 'Running npm test covers', ms: 41_000, isNo: true }, { what: 'Editing cover-picker.ts' }] } }),
    make(4, 'Backup script: restore test', 'backup', 'claude-sonnet-5-6', 'work', steps([['Read the backup manifest format', 2], ['Implement the restore order', 9], ['Test restore in a virtual machine', 12]], 2, 6.5), { says: [{ at: start - 140000, text: 'Files now come back in the right order.' }, { at: start - 70000, text: 'The virtual machine is starting; the restore test comes next.' }], effort: 'xhigh', doing: { what: 'Reading manifest.json', since: start - 5_000 } }),
    // One that runs without the panel in it: known from the app alone.
    make(5, 'Blog: dark theme', 'blog', 'claude-haiku-5-5', 'work', { steps: [], ms: 2.5 * MIN }, { says: [{ at: start - 70000, text: 'I am going through the colors of the blog and giving each a dark match.' }], effort: 'low', id: 'app:local_demo5', ver: undefined, isMid: true }),
  ].map((b): Beat => {
    // Timed once, when the sample starts, so its minutes count down as real ones do.
    const t = b.ms - (b.state === 'work' ? live : 0)
    const due = b.steps.length ? nextList(undefined, [], b.steps, estimate(b.steps, t, past()), t) : startReply(estimateTurn(t, past()), t)
    return { ...b, due: b.id === 'demo-4' ? { ...due, plus: { ms: 4 * MIN, n: 1, at: t, why: 'steps' } } : due }
  })
  return all.map(b => (held.has(b.id) ? { ...b, state: 'hold' as const, ms: b.ms - (b.state === 'work' ? live : 0), doing: undefined, hold: { at: start, isStopped: true, isMidway: true, jobs: b.id === 'demo-3' ? [{ kind: 'command' as const, what: 'npm run dev' }] : [], held: 0 } } : b))
}
let known: Learned | undefined
const past = () => (known ??= demoLearned())
export function demoLearned(): Learned {
  let l = emptyLearned()
  const past: [string, number][] = [['Read the queue code', 3], ['Implement the queue retry', 13], ['Test the queue', 8], ['Fix the menu icon', 9], ['Commit and push', 1.2], ['Investigate the slow start', 6], ['Update the docs', 3.5], ['Add a cache for pictures', 10], ['Build the installer', 7], ['Test the installer', 9]]
  for (let g = 0; g < 3; g++) {
    let t = 0
    l = learnSteps(l, past.map(([text, m], i): Step => { const a = t; t += m * MIN * (0.8 + 0.2 * g); return { id: i, text, status: 'done', a, b: t } }), g)
  }
  return l
}
/** What the sample session that waits needs. */
export const demoNeeds = new Map<string, Need[]>([['demo-2', [{ v: 1, id: 'demo-need', sid: 'demo-2', kind: 'question', tool: 'AskUserQuestion', head: 'Asks you', body: 'Which certificate should sign the installer?', at: 0, questions: [{ q: 'Which certificate should sign the installer?', head: 'Signing', isMany: false, options: [{ label: 'The new company one', note: 'Valid until 2029, trusted by Windows at once' }, { label: 'The old one', note: 'Runs out in March' }] }] }]]])
