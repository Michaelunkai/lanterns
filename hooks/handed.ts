// What the panel's handoff and handall say beyond your own command. Plain data and plain functions.
import type { Demand } from './demand'

/** The sidebar title as the app gave it. A placeholder is not a name: a saved handoff is found again by it. */
export const realTitle = (t: unknown) => (typeof t === 'string' && t.trim() !== '' && !/^(session|new session|untitled)$/i.test(t.trim()) ? t : undefined)

/** Demands added in the panel that the chat may not hold yet. A handoff written from the chat would miss them. */
export const unsaid = (list: Demand[]) => list.filter(d => d.state === 'waiting' || d.state === 'sending' || d.state === 'sent' || d.state === 'failed').map(d => d.text)

/** Goes beside the command's own text, never into its arguments: those are the focus you give it. */
export function handoffNote(title: string | undefined, waiting: string[]): string {
  const out: string[] = []
  if (title !== undefined) out.push(`This session's title in the app sidebar is the rest of this line, exactly: ${title}\nName the saved handoff with it, so that one already saved under that name is updated.`)
  if (waiting.length > 0) out.push(`I added these demands in the Lanterns panel and they may not be in this conversation yet. List each as a demand of mine in the handoff, once:\n${waiting.map(t => '- ' + t).join('\n')}`)
  return out.join('\n')
}

/** The handoff command's own file, read by hand: how another session follows it on your /alloff. */
export const isHandoffFile = (path: unknown) => typeof path === 'string' && /[\\/]skills[\\/]+handoff[\\/]+SKILL\.md$/i.test(path)

/** How Claude is to take your command from a message. Skills you keep to yourself cannot be loaded by the Skill tool, so their file is read. */
export const follow = (name: string, file: string | undefined) =>
  file
    ? `Read ${file} in full and follow it exactly as if I had typed /${name}. I gave it no arguments, so $ARGUMENTS is empty.`
    : `Load it with the Skill tool (skill "${name}") and follow it in full. It has no arguments.`

/** Sent through the app to a session that cannot hear the button itself. */
/** What a handoff must hold so that any agent, in any new session, goes on exactly here. */
export const WHOLE_HANDOFF = 'The handoff must let any agent in a new session go on exactly where this one stops, with nothing to ask. Put into it: every demand the user gave in this session, word for word and in order, the added ones too, each marked done, under way or open; the whole step list with each step\'s state; what is finished and how it was checked; what is under way and its exact next action; every file, folder, branch, command and decision a newcomer needs; and what must not be done. Leave nothing out to save space.'
export const handoffText = (name: string, file: string | undefined, note: string) =>
  `The person at this computer pressed handoff for this session in the Lanterns panel. Stop the present work and run the /${name} command now. ${follow(name, file)}${note && '\n' + note}\n${WHOLE_HANDOFF}`

/** Put into a reply already under way, as a message you type there would be. */
export const intoReplyText = (name: string, file: string | undefined) =>
  `I pressed ${name} in the Lanterns panel. Stop the present work and run my own /${name} command now. ${follow(name, file)}${name === 'handall' ? ' Every session it starts reads its handoff document, its ledger of my messages and its step list in full before any work.' : ''}`
