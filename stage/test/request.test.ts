// A model, speech or livliv.ai call that runs past its 45 s (brain.ts aiFetch) fails in words naming the service
// (src/request.ts timedOut), never as the browser's "signal timed out"; one called off stays as it was.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getLocale, setLocale } from '../src/i18n'
import { TimedOut, timedOut } from '../src/request'

test('the 45 s running out is said in words, still named as a timeout', async () => {
  const signal = AbortSignal.timeout(1)
  // AbortSignal.timeout's timer doesn't hold the process open (Node unrefs it): one that does waits with it
  const held = setTimeout(() => {}, 5000)
  await new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }))
  clearTimeout(held)
  const error = timedOut(signal.reason, 'api.deepseek.com') as Error
  assert.ok(error instanceof TimedOut)
  assert.equal(error.name, 'TimeoutError')
  assert.equal(error.message, 'api.deepseek.com 太久没有回应，请稍后再试')
  assert.equal(error.cause, signal.reason)
  assert.equal(timedOut(error, 'other.host'), error, 'once is enough')
})

test('in every language, never the raw "signal timed out"', () => {
  const before = getLocale()
  try {
    for (const locale of ['zh-Hans', 'zh-Hant', 'en', 'ja'] as const) {
      setLocale(locale)
      const message = (timedOut(new DOMException('signal timed out', 'TimeoutError'), 'livliv.ai') as Error).message
      assert.ok(message.includes('livliv.ai'), `${locale}: ${message}`)
      assert.doesNotMatch(message, /signal timed out|\{0\}/, locale)
    }
    setLocale('en')
    assert.equal((timedOut(new DOMException('signal timed out', 'TimeoutError'), 'livliv.ai') as Error).message, 'livliv.ai took too long to answer. Try again later')
  } finally { setLocale(before) }
})

test('a call stopped on purpose stays as it was', () => {
  const stop = new AbortController(); stop.abort()
  assert.equal(timedOut(stop.signal.reason, 'api.deepseek.com'), stop.signal.reason)
  const own = new Error('session changed')
  assert.equal(timedOut(own, 'api.deepseek.com'), own)
})
