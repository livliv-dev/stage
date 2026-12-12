// A model service's failure in words people can act on. AIRI's requests fail as `Remote sent <status> response: <body>`
// (its streaming adapter); that is never shown as it is. The service refusing a tool call's arguments as not JSON ends
// the turn with a line saying so: the next one starts afresh, so saying it again works. Any other refusal (a model that
// can't call tools, say) shows the service's own message. A call that failed with a status (brain.ts failed) is said by
// statusError, a speech call's in its own words: a voice where a text call has a model. Pure: test/modelErrors.test.ts.
import { tr } from '../i18n'

/** status and the service's own message, from `Remote sent 400 response: {"error":{"message":"…"}}` */
export function remoteFailure(error: unknown): { status: number; message: string } | null {
  const text = error instanceof Error ? error.message : String(error)
  const match = /Remote sent (\d{3}) response:?\s*([\s\S]*)$/.exec(text)
  if (!match) return null
  let message = match[2].trim()
  try {
    const body = JSON.parse(message)
    message = String(body?.error?.message ?? body?.message ?? body?.detail ?? message)
  } catch { /* not JSON: as sent */ }
  return { status: +match[1], message: message.replace(/\s+/g, ' ').slice(0, 300) }
}

/** a tool call's arguments, as services name them: `function.arguments`, tool input, tool or function call arguments */
const ARGUMENTS = /function\.arguments|tool[ _]?input|(?:tool|function)[ _]?(?:call[ _]?)?arguments/i
/** refused as not JSON (or not readable) */
const NOT_JSON = /JSON|pars(?:e|ing)|deserializ/i

/** a 429 that is no rate limit: the account's money or quota is gone (OpenAI's insufficient_quota, in the body it
 *  sent). Trying again changes nothing until it is topped up, as a 402 (sessions/errors.ts failureKind) */
export function quotaGone(status: number, body: unknown): boolean {
  const error = (body as { error?: { code?: unknown; type?: unknown } } | null)?.error
  return status === 429 && (error?.code === 'insufficient_quota' || error?.type === 'insufficient_quota')
}

/** what a failed call's reply says (brain.ts failed): the service's own message, cut to 300 characters for the console
 *  and the screen, and whether it is quota gone. The whole reply is parsed: OpenAI's quota one, indented, runs past 300 */
export function serviceReply(status: number, text: string): { message: unknown; gone: boolean } {
  let message: unknown = text, gone = false
  try {
    const body = JSON.parse(text)
    message = body?.error?.message ?? body?.message ?? body?.detail ?? text
    gone = quotaGone(status, body)
  } catch { /* not JSON: as sent */ }
  return { message: typeof message === 'string' ? message.slice(0, 300) : message, gone }
}

/** a model or speech service's refusal by its status, in words people can act on (kind voice: a speech call) */
export function statusError(status: number, kind: 'model' | 'voice' = 'model'): Error {
  const voice = kind === 'voice'
  return new Error(
    status === 401 ? tr("密钥不对")
    : status === 402 ? tr("这家服务的余额不足，充值后再试")
    : status === 403 ? (voice ? tr("这个密钥用不了这个语音模型") : tr("这个密钥用不了这个模型"))
    : status === 404 ? (voice ? tr("没有这个音色或语音模型，换一个试试") : tr("没有这个模型，换一个试试"))
    : status === 429 ? tr("额度用完了，或者请求太快")
    : status >= 500 ? tr("这家服务暂时出问题了，稍后再试")
    : voice ? tr("语音服务不接受这次请求，检查音色和语音模型") : tr("这个模型不接受这次请求，换一个试试"))
}

/** the error to show: a readable one for a model service's failure, any other as it was */
export function readableModelError(error: unknown): unknown {
  const failure = remoteFailure(error)
  if (!failure) return error
  const { status, message } = failure
  // the status stays with it (sessions/errors.ts failureKind)
  const fail = (text: string) => Object.assign(new Error(text), { status })
  if ((status === 400 || status === 422) && ARGUMENTS.test(message) && NOT_JSON.test(message)) return fail(tr('工具调用出错（{0}），请再说一次', status))
  if (status === 401 || status === 403) return fail(tr('密钥无效（{0}）', status))
  if (status === 402) return fail(tr('这家服务的余额不足，充值后再试'))
  if (status === 404) return fail(tr('找不到这个模型（404）'))
  if (status === 429) return fail(tr('模型服务太忙或额度用完了（429），稍后再试'))
  if (status >= 500) return fail(tr('模型服务暂时出错（{0}），稍后再试', status))
  return fail(tr('模型服务拒绝了这次请求（{0}）：{1}', status, message.slice(0, 120)))
}
