// What stands on the panel is for reading: no tags, ids or codes that only a program needs.

/** A message nobody typed: a notice of the app, of a background job or of another session, by how it begins. */
const NOTICE = /^\s*(?:<(?:task-notification|system-reminder|cross-session-message|local-command-|bash-|side-sessions-event|ci-monitor-event|command-(?!name|message|args))|\[(?:SYSTEM NOTIFICATION|Request interrupted)|Another Claude session sent a message|(?:\[Cross-session )|Caveat: The messages below)/i
export const isNotice = (text: unknown): boolean => NOTICE.test(String(text ?? ''))

const BLOCKS = /<(task-notification|system-reminder|cross-session-message|local-command-\w+|bash-\w+)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi
const TAGS = /<\/?[a-z][\w-]*(?:\s[^<>\n]{0,200})?\/?>/gi
const IDS = /\b(?:toolu|msg|req|sess|session|local|task|agent)_[\w-]{8,}\b|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi
/** A path as people say it: its last part. Web addresses stay. */
const PATHS = /(?<![\w:/])(?:[A-Za-z]:[\\/]|~[\\/]|\/(?:[a-z]\/|home\/|Users\/|tmp\/|var\/|usr\/))[^\s"'`<>|,;()]*[^\s"'`<>|,;().:]/g
const last = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() ?? ''

/** The same words without anything that makes no sense to a reader. Nothing is left where nothing was for a reader. */
export function plain(text: unknown): string {
  return String(text ?? '').replace(BLOCKS, ' ').replace(/\[(?:Image|Pasted text|Attachment)\s*#?\d*[^\]\n]*\]/gi, ' ').replace(TAGS, ' ')
    .replace(PATHS, p => last(p).replace(IDS, '')).replace(IDS, ' ').replace(/[ \t]{2,}/g, ' ').replace(/ +([,.;:!?])/g, '$1').trim()
}
/** What you put into an orange box, without the panel's own frame where it was copied from there. Nothing is left of the box's own line. */
export function typedIn(text: string): string {
  const t = /[\u2500-\u257f]/.test(text) ? text.replace(/[\u2500-\u257f]+/g, ' ').split('\n').map(l => l.replace(/[ \t]{2,}/g, ' ').trim()).filter(Boolean).join('\n') : text
  const own = /\+ (?:Add|Image)/.test(t) ? t.replace(/\+ (?:Add\s*:?|Image)|\|/g, ' ') : t
  // The box says no more than this: anything beyond it is yours.
  return /^\s*(?:Type a demand or step(?: for \S+(?: \S+){0,5})?)?\s*$/.test(own) && (own !== t || t !== text || !/[,.;:!?]/.test(own)) ? '' : t
}
/** What a session wrote, as it wrote it: only what the app put in and the ids are taken out. */
export const spoken = (text: unknown): string => String(text ?? '').replace(BLOCKS, ' ').replace(IDS, ' ').replace(/[ \t]{2,}/g, ' ').trim()
/** For one step: its words, or what can be said of it when it was nothing but codes. */
export const plainStep = (text: string, n: number): string => plain(text) || `Step ${n}`
