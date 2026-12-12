import assert from 'node:assert/strict'
import { test } from 'node:test'
import { askBeforeLeaving, wouldLose } from '../src/leaving'

const idle = { running: false, mode: 'conversation' } as const

test('leaving asks only while a recording, its video or a live session would be lost', () => {
  for (const phase of ['starting', 'recording', 'making'] as const) assert.equal(wouldLose(phase, idle), true, phase)
  for (const phase of ['idle', 'done', 'error'] as const) assert.equal(wouldLose(phase, idle), false, phase)
  assert.equal(wouldLose('idle', { running: true, mode: 'live' }), true, 'a live session runs')
  assert.equal(wouldLose('idle', { running: false, mode: 'live' }), false, 'a live session that ended')
  for (const mode of ['conversation', 'chat', 'realtime'] as const) assert.equal(wouldLose('idle', { running: true, mode }), false, mode)
})

test('the page\'s beforeunload is cancelled only while busy, and the guard comes off', () => {
  const page = new EventTarget()
  let busy = false
  const leave = () => { const event = new Event('beforeunload', { cancelable: true }); page.dispatchEvent(event); return !event.defaultPrevented }
  const stop = askBeforeLeaving(() => busy, page)
  assert.equal(leave(), true, 'nothing going on: the page goes without a question')
  busy = true
  assert.equal(leave(), false, 'recording: the app asks')
  stop()
  assert.equal(leave(), true)
})
