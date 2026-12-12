// A model service's failure in readable words (src/brains/modelErrors.ts): never the raw `Remote sent … response`.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { quotaGone, readableModelError, remoteFailure, serviceReply, statusError } from '../src/brains/modelErrors'
import { failureKind } from '../src/sessions/errors'

const remote = (status: number, body: unknown) => new Error(`Remote sent ${status} response: ${typeof body === 'string' ? body : JSON.stringify(body)}`)
const shown = (error: unknown) => (readableModelError(error) as Error).message

test('the service\'s status and its own message are read from the raw failure', () => {
  assert.deepEqual(remoteFailure(remote(400, { error: { message: 'bad thing', type: 'invalid_request_error' } })), { status: 400, message: 'bad thing' })
  assert.deepEqual(remoteFailure(remote(502, 'Bad Gateway')), { status: 502, message: 'Bad Gateway' })
  assert.equal(remoteFailure(new Error('network down')), null)
})

test('a refused tool call ends the turn with a line saying so, never the raw 400', () => {
  const bailian = remote(400, { error: { message: '<400> InternalError.Algo.InvalidParameter: The "function.arguments" parameter of the code model must be in JSON format.', type: 'invalid_request_error', code: 'invalid_parameter_error' } })
  const text = shown(bailian)
  assert.match(text, /工具调用出错/)
  assert.doesNotMatch(text, /Remote sent|function\.arguments|\{/)
})

test('only a call\'s arguments refused as not JSON says to say it again; other tool refusals show the service\'s message', () => {
  assert.match(shown(remote(400, { error: { message: 'Failed to parse tool call arguments as JSON' } })), /工具调用出错/)
  assert.match(shown(remote(400, { error: { message: 'Invalid tool input: could not parse' } })), /工具调用出错/)
  const noTools = shown(remote(400, { error: { message: 'deepseek-reasoner does not support Function Calling' } }))
  assert.doesNotMatch(noTools, /工具调用出错|再说一次/)
  assert.match(noTools, /拒绝了这次请求（400）：deepseek-reasoner does not support Function Calling/)
  assert.match(shown(remote(400, { error: { message: "Invalid parameter: messages with role 'tool' must be a response to a preceding message with 'tool_calls'" } })), /拒绝了这次请求（400）：Invalid parameter/)
  assert.match(shown(remote(401, { error: { message: 'Incorrect API key provided for tool_call' } })), /密钥/, 'a key refused is about the key')
})

test('keys, models, limits and outages each say what to do; anything else stays as it was', () => {
  assert.match(shown(remote(401, { error: { message: 'Invalid API-key' } })), /密钥/)
  assert.match(shown(remote(404, { error: { message: 'model not found' } })), /找不到这个模型（404）/)
  assert.match(shown(remote(429, { error: { message: 'Throttling' } })), /稍后再试/)
  assert.match(shown(remote(503, 'Service Unavailable')), /暂时出错（503）/)
  assert.match(shown(remote(400, { error: { message: 'Range of max_tokens should be [1, 8192]' } })), /拒绝了这次请求（400）：Range of max_tokens/)
  const other = new Error('Stage session changed')
  assert.equal(readableModelError(other), other)
})

test('out of credit at the provider (402) says so, on AIRI\'s path and a call of Stage\'s own', () => {
  assert.equal(shown(remote(402, { error: { message: 'Insufficient Balance' } })), '这家服务的余额不足，充值后再试')
  assert.equal(statusError(402).message, '这家服务的余额不足，充值后再试')
  assert.equal(statusError(402, 'voice').message, '这家服务的余额不足，充值后再试')
})

test('a speech call is said in a voice\'s words, never a model\'s', () => {
  assert.equal(statusError(404).message, '没有这个模型，换一个试试')
  assert.equal(statusError(404, 'voice').message, '没有这个音色或语音模型，换一个试试')
  assert.equal(statusError(403, 'voice').message, '这个密钥用不了这个语音模型')
  assert.equal(statusError(400, 'voice').message, '语音服务不接受这次请求，检查音色和语音模型')
  assert.equal(statusError(422, 'voice').message, '语音服务不接受这次请求，检查音色和语音模型')
  for (const status of [400, 403, 404, 422]) assert.notEqual(statusError(status, 'voice').message, statusError(status).message, `${status}`)
  // the same for both: the key, too many calls, the service down
  for (const status of [401, 429, 500, 503]) assert.equal(statusError(status, 'voice').message, statusError(status).message, `${status}`)
  assert.equal(statusError(401).message, '密钥不对')
  assert.equal(statusError(429).message, '额度用完了，或者请求太快')
  assert.equal(statusError(502).message, '这家服务暂时出问题了，稍后再试')
  assert.equal(statusError(400).message, '这个模型不接受这次请求，换一个试试')
})

test('a 429 for quota gone (OpenAI insufficient_quota) is no rate limit: refused, as a 402; a rate limit stays an outage', () => {
  const quota = { error: { message: 'You exceeded your current quota', type: 'insufficient_quota', code: 'insufficient_quota' } }
  const limit = { error: { message: 'Rate limit reached for requests', type: 'requests', code: 'rate_limit_exceeded' } }
  assert.deepEqual([quotaGone(429, quota), quotaGone(429, limit), quotaGone(429, null), quotaGone(402, quota)], [true, false, false, false])
  // as brain.ts failed marks them
  assert.equal(failureKind(Object.assign(statusError(402), { status: 429, refused: true })), 'refused')
  assert.equal(failureKind(Object.assign(statusError(429), { status: 429 })), 'outage')
})

test('OpenAI\'s quota reply as it is sent (indented, past 300 characters) is read whole (brain.ts failed): quota gone', () => {
  const body = JSON.stringify({ error: {
    message: 'You exceeded your current quota, please check your plan and billing details. For more information on this error, read the docs: https://platform.openai.com/docs/guides/error-codes/api-errors.',
    type: 'insufficient_quota', param: null, code: 'insufficient_quota' }, status: 429 }, null, 2) + '\n'
  assert.ok(body.length > 300, `${body.length} characters`)
  const quota = serviceReply(429, body)
  assert.equal(quota.gone, true)
  assert.match(String(quota.message), /^You exceeded your current quota/)
  // a rate limit's reply, as long, is no quota gone; a long reply that isn't JSON is cut for the screen
  assert.equal(serviceReply(429, body.replaceAll('insufficient_quota', 'rate_limit_exceeded')).gone, false)
  assert.deepEqual(serviceReply(502, 'x'.repeat(400)), { message: 'x'.repeat(300), gone: false })
})
