import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultUpdates, LATEST_RELEASE, readRelease, readUpdates, updateCheck, type UpdateSettings } from '../updates'

const PAGE = 'https://github.com/livliv-dev/vtuber-stage/releases/tag/v1.0.1'
/** the same release page once the repository is renamed to livliv-dev/stage (GitHub's answer names the new one) */
const RENAMED = 'https://github.com/livliv-dev/stage/releases/tag/v1.0.2'
const release = (tag: string, extra: Record<string, unknown> = {}) => ({ tag_name: tag, html_url: `https://github.com/livliv-dev/vtuber-stage/releases/tag/${tag}`, draft: false, prerelease: false, ...extra })

/** the checker with GitHub answering `answer` (a body, an HTTP status, or no answer at all) on a clock set to `day` */
function checker(o: { version?: string; answer: () => unknown; day?: string; saved?: Partial<UpdateSettings> }) {
  let saved: UpdateSettings = { ...defaultUpdates(), ...o.saved }
  const asked: string[] = [], logs: unknown[][] = []
  let day = o.day ?? '2026-12-12'
  const check = updateCheck({
    version: o.version ?? '1.0.0',
    now: () => new Date(`${day}T12:00:00`),
    settings: () => saved,
    update: (change) => { saved = structuredClone(saved); change(saved) },
    log: (...args) => { logs.push(args) },
    fetch: async (url) => {
      asked.push(url)
      const a = o.answer()
      if (a instanceof Error) throw a
      if (typeof a === 'number') return { ok: false, status: a, json: async () => ({ message: 'Not Found' }) }
      return { ok: true, status: 200, json: async () => a }
    },
  })
  return { check, asked, logs, saved: () => saved, setDay: (d: string) => { day = d } }
}

test('a newer release: the note links to its page; asked once a day, not at every start', async () => {
  const c = checker({ answer: () => release('v1.0.1') })
  assert.deepEqual(await c.check.get(), { check: true, newer: { version: '1.0.1', url: PAGE } })
  assert.deepEqual(c.asked, [LATEST_RELEASE])
  assert.equal(c.saved().checked, '2026-12-12')
  // the same day, also after a restart (a new checker over the saved settings)
  await c.check.get()
  const restarted = checker({ answer: () => assert.fail('asked twice in a day'), saved: c.saved() })
  assert.deepEqual((await restarted.check.get()).newer?.version, '1.0.1', 'the answer kept from this morning')
  assert.equal(c.asked.length, 1)
  c.setDay('2026-12-13')
  await c.check.get()
  assert.equal(c.asked.length, 2, 'the next day it asks again')
})

test('the same release or an older one: no note', async () => {
  for (const tag of ['v1.0.0', 'v0.5.0', 'v1.0.0-preview.2'])
    assert.deepEqual(await checker({ answer: () => release(tag) }).check.get(), { check: true, newer: null }, tag)
})

test('after the repository is renamed: the same address is asked, and the note links to the page under the new name', async () => {
  const c = checker({ version: '1.0.1', answer: () => release('v1.0.2', { html_url: RENAMED }) })
  assert.deepEqual(await c.check.get(), { check: true, newer: { version: '1.0.2', url: RENAMED } })
  assert.deepEqual(c.asked, [LATEST_RELEASE])
  const restarted = checker({ version: '1.0.1', answer: () => assert.fail('asked twice in a day'), saved: c.saved() })
  assert.deepEqual((await restarted.check.get()).newer, { version: '1.0.2', url: RENAMED }, 'kept in settings.json and read back')
})

test('two asks at once make one request', async () => {
  const c = checker({ answer: () => release('v1.0.1') })
  const [a, b] = await Promise.all([c.check.get(), c.check.get()])
  assert.deepEqual(a, b)
  assert.equal(c.asked.length, 1)
})

test('closed: no note for that version, a newer one shows again', async () => {
  let tag = 'v1.0.1'
  const c = checker({ answer: () => release(tag) })
  await c.check.get()
  assert.deepEqual(c.check.dismiss('1.0.1'), { check: true, newer: null })
  assert.equal((await c.check.get()).newer, null)
  tag = 'v1.0.2'; c.setDay('2026-12-13')
  assert.equal((await c.check.get()).newer?.version, '1.0.2')
})

test('switched off: no request and no note; switched on again, it asks', async () => {
  const c = checker({ answer: () => release('v1.0.1'), saved: { check: false } })
  assert.deepEqual(await c.check.get(), { check: false, newer: null })
  assert.equal(c.asked.length, 0)
  assert.deepEqual(await c.check.set(true), { check: true, newer: { version: '1.0.1', url: PAGE } })
  assert.equal(c.asked.length, 1)
  assert.deepEqual(await c.check.set(false), { check: false, newer: null }, 'off hides a note already found')
})

test('GitHub without a release, refusing, or out of reach: no note; only no answer at all is asked again the same day', async () => {
  const missing = checker({ answer: () => 404 })
  assert.deepEqual(await missing.check.get(), { check: true, newer: null })
  await missing.check.get()
  assert.equal(missing.asked.length, 1, 'an answer, even a 404, is the day\'s check')
  assert.match(String(missing.logs[0]), /404/)
  const offline = checker({ answer: () => new Error('getaddrinfo ENOTFOUND api.github.com') })
  assert.deepEqual(await offline.check.get(), { check: true, newer: null })
  assert.equal(offline.saved().checked, '')
  await offline.check.get()
  assert.equal(offline.asked.length, 2, 'no answer: tried again')
})

test('a release is read only from what GitHub gives for this repository', () => {
  assert.deepEqual(readRelease(release('v1.0.1')), { version: '1.0.1', url: PAGE })
  assert.deepEqual(readRelease(release('v1.0.2', { html_url: RENAMED })), { version: '1.0.2', url: RENAMED }, 'its page after the rename')
  for (const bad of [null, 'v1.0.1', {}, release('latest'), release('v1.0.1', { draft: true }), release('v1.0.1', { prerelease: true }),
    release('v1.0.1', { html_url: 'https://evil.example/releases/tag/v1.0.1' }), release('v1.0.1', { html_url: 'https://github.com/someone/else/releases/tag/v1.0.1' }),
    release('v1.0.1', { html_url: 'https://github.com/livliv-dev/stage-x/releases/tag/v1.0.1' }), release('v1.0.1', { html_url: 'https://github.com/livliv-dev/stage' }),
    release('v1.0.1', { html_url: 'javascript:alert(1)' }), release('v1.0.1', { html_url: 42 })])
    assert.equal(readRelease(bad), null, JSON.stringify(bad))
})

test('settings.json: what was kept, only in the right shape', () => {
  assert.deepEqual(readUpdates(undefined), defaultUpdates())
  assert.deepEqual(readUpdates({ check: false, checked: '2026-12-12', latest: { version: '1.0.1', url: PAGE }, dismissed: '1.0.1' }),
    { check: false, checked: '2026-12-12', latest: { version: '1.0.1', url: PAGE }, dismissed: '1.0.1' })
  assert.deepEqual(readUpdates({ check: 'no', checked: 'yesterday', latest: { version: '1.0.1', url: 'https://evil.example/' }, dismissed: 7 }), defaultUpdates())
})
