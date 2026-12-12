// The output window (src/link.ts openOutput) opens with noopener: the browser gives it a renderer process of its own,
// so its characters' WebGL contexts don't count against the editor's (Chromium keeps 16 live per renderer process,
// the desktop app 32; with an opener both windows shared one budget). Measured on Chromium and Electron 45: with an
// opener 20 + 20 contexts lost the editor's oldest 8, with noopener none and two processes. noopener also means the
// window can't be found again by its name, so one asked for and not yet connected isn't asked for twice.
import assert from 'node:assert/strict'
import { test } from 'node:test'

const opened: string[][] = []
// Node's BroadcastChannel would keep the test running: unref'd, as a page's goes with the page
const Native = BroadcastChannel
class Channel extends Native { constructor(name: string) { super(name); (this as unknown as { unref(): void }).unref() } }
Object.assign(globalThis, {
  BroadcastChannel: Channel,
  location: { search: '', pathname: '/' },
  screen: { availWidth: 1920, availHeight: 1080 },
  window: { devicePixelRatio: 1, open: (...args: string[]) => { opened.push(args); return null } },
})
const { closeOutput, openOutput, outputOpen } = await import('../src/link')
const output = new Channel('livliv-stage')
/** a message from the output window, once the editor's side has it (a channel of the test's own, held open until it
 *  hears it, hears it the same moment) */
const say = (m: object) => new Promise<void>((resolve) => { const ear = new Native('livliv-stage'); ear.onmessage = () => { ear.close(); setTimeout(resolve) }; output.postMessage(m) })

test('the output window opens with noopener, at the scene\'s size, transparent when asked', () => {
  openOutput(1280, 720, true)
  assert.equal(opened.length, 1)
  const [url, name, features] = opened[0]
  assert.equal(url, '/?output=1&clear=1')
  assert.equal(name, 'livliv-stage-output')
  assert.deepEqual(features.split(','), ['width=1280', 'height=720', 'noopener'])
})

test('asked again before it connects: not a second window; once connected and closed, a new one', async () => {
  openOutput(1280, 720, false)
  assert.equal(opened.length, 1, 'still waiting for the first one')
  await say({ t: 'hello' })
  assert.equal(outputOpen(), true)
  closeOutput()
  assert.equal(outputOpen(), false)
  openOutput(1280, 720, false)
  assert.equal(opened.length, 2)
  // the new one says goodbye before it ever said hello (closed at once): asking again opens one
  await say({ t: 'bye' })
  openOutput(1280, 720, false)
  assert.equal(opened.length, 3)
})

test('a new output window tells one that went quiet (covered and slowed down) to go, so there are never two', async () => {
  closeOutput()
  const heard: string[] = [], ear = new Channel('livliv-stage')
  await new Promise((resolve) => setTimeout(resolve, 20))
  ear.onmessage = (e: MessageEvent) => heard.push(e.data.t)
  const before = opened.length
  openOutput(1280, 720, false)
  await new Promise((resolve) => setTimeout(resolve, 20))
  ear.close()
  assert.deepEqual([heard, opened.length - before], [['close'], 1])
  closeOutput()
})
