// How a session's turn can end besides being said: no model set up, a voice that failed, cut off.

/** an AI character's turn came with no model set up: the session stops there and asks for one (needModel) */
export class NeedModel extends Error {}
/** the line was said (shown) but its voice failed: the message it answered was answered */
export class VoiceFailed extends Error {}
/** a turn cut off by you, an output coming on, a game character talking: the session goes on */
export const TURN_INTERRUPTED = new DOMException('The speaker was interrupted', 'AbortError')
/** why a turn failed, as far as trying again goes: 'outage' (no answer, timed out, 429, 5xx: it may answer later),
 *  'refused' (401, 402, 403, 404: the key, the points or the model; trying again changes nothing), else null */
export function failureKind(error: unknown): 'outage' | 'refused' | null {
  const e = error as { name?: unknown; status?: unknown } | null
  if (e?.name === 'Unreachable' || e?.name === 'TimeoutError') return 'outage'
  if (typeof e?.status !== 'number') return null
  return e.status === 429 || e.status >= 500 ? 'outage' : [401, 402, 403, 404].includes(e.status) ? 'refused' : null
}
