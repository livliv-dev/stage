// How a session's turn can end besides being said: no model set up, a voice that failed, cut off.

/** an AI character's turn came with no model set up: the session stops there and asks for one (needModel) */
export class NeedModel extends Error {}
/** the line was said (shown) but its voice failed: the message it answered was answered */
export class VoiceFailed extends Error {}
/** a turn cut off by you, an output coming on, a game character talking: the session goes on */
export const TURN_INTERRUPTED = new DOMException('The speaker was interrupted', 'AbortError')
/** why a turn failed, as far as trying again goes: 'outage' (no answer, timed out, 429, 5xx: it may answer later),
 *  'refused' (401, 402, 403, 404: the key, the points or the model; trying again changes nothing), else null. A failure
 *  that wraps another (a voice's VoiceFailed, a line's silent voice) is judged by the first one along its causes that says */
export function failureKind(error: unknown): 'outage' | 'refused' | null {
  for (let e = error as { name?: unknown; status?: unknown; refused?: unknown; cause?: unknown } | null | undefined, depth = 0; e && depth < 5; e = e.cause as typeof e, depth++) {
    if (e.refused === true) return 'refused'  // a 429 for money or quota gone (brain.ts failed)
    if (e.name === 'Unreachable' || e.name === 'TimeoutError') return 'outage'
    if (typeof e.status !== 'number') continue
    if (e.status === 429 || e.status >= 500) return 'outage'
    if ([401, 402, 403, 404].includes(e.status)) return 'refused'
  }
  return null
}
