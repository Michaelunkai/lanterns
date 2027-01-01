// When a piece of background work has ended. The engine tells it in a notice, which may come in the middle of a long
// reply, and a command's output file closes with a line of its own. Either is enough.

/** The ids of the notices in a text that say how their task ended. One without a status is a watch's event. */
export const endedIn = (text: string): string[] =>
  [...text.matchAll(/<task-id>([\w-]+)<\/task-id>(?:(?!<\/task-notification>|<task-id>)[\s\S]){0,800}?<status>/g)].map(m => m[1]!)

/** The last line the engine writes under a command's output. */
export const CLOSED = /(?:^|\n)\[(?:exited with code -?\d+|killed)\]\s*$/

/** Where a call says its output goes. */
export const outputOf = (result: any, text: unknown): string | undefined =>
  result?.backgroundOutputPath ?? /Output is being written to: (.+?\.output)\b/.exec(String(text ?? ''))?.[1]
