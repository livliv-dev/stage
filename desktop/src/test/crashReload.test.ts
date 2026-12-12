import assert from 'node:assert/strict'
import { test } from 'node:test'
import { crashReload, RELOAD_GAP_MS } from '../crashReload'

test('a crashed editor is reloaded once, never after a normal exit', () => {
  for (const reason of ['crashed', 'oom', 'killed', 'abnormal-exit', 'launch-failed', 'integrity-failure', 'memory-eviction'])
    assert.equal(crashReload()(reason, 1000), true, reason)
  assert.equal(crashReload()('clean-exit', 1000), false)
})

test('no reload loop: not again within a minute, again after it', () => {
  const reload = crashReload()
  assert.equal(reload('crashed', 0), true)
  assert.equal(reload('crashed', 5_000), false, 'it crashed again as it loaded')
  assert.equal(reload('oom', RELOAD_GAP_MS - 1), false)
  assert.equal(reload('crashed', RELOAD_GAP_MS), true, 'a minute after the last reload')
  assert.equal(reload('crashed', RELOAD_GAP_MS + 1), false)
  // a normal exit in between doesn't count as a reload
  const other = crashReload()
  assert.equal(other('clean-exit', 0), false)
  assert.equal(other('crashed', 1), true)
})
