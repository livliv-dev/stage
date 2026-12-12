// No model yet, in English: the start button says "Set up a model" and opens the model card for this start, with the
// demo as a way out, OpenAI picked for the language and nothing called unsaved; a model saved there goes on with the
// start. 录制 with the characters talking asks for the model before it records, and no card opens over a recording
// that is going on. Model calls go to a fixture.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { freePort, startVite, testTimeout } from './vite.mjs'

const artifacts = await mkdtemp(join(tmpdir(), 'stage-no-model-'))
const errors = [], calls = [], report = { artifacts }
let server, browser, page
try {
  const port = await freePort(); server = await startVite({ port, args: ['--configLoader', 'native'] })
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await context.addInitScript(() => { localStorage.setItem('livliv-stage:locale', 'en'); localStorage.setItem('livliv-stage:coached', '1') })
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/fixture-ai/chat/completions') {
      calls.push(route.request().postDataJSON())
      await route.fulfill({ json: { choices: [{ message: { content: JSON.stringify({ text: 'Let us begin.', emotion: 'happy', action: 'nod', cues: [] }) } }] } }).catch(() => {})
      return
    }
    if (['127.0.0.1', 'localhost'].includes(url.hostname) || ['data:', 'blob:'].includes(url.protocol)) await route.continue()
    else await route.abort()
  })
  page = await context.newPage(); page.setDefaultTimeout(testTimeout(20000)); page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'networkidle' })
  const state = () => page.evaluate(() => ({ running: window.__stage.conversation().running, mode: window.__stage.conversation().mode, recording: window.__stage.recording().phase }))

  // one AI character, a chat you type in, and no model (a new profile thinks with the demo, which has no lines for her)
  await page.evaluate(async () => {
    const { store, emptyScene, newCharacter } = await import('/src/scene.ts'), { fromPngs } = await import('/src/library.ts')
    const canvas = new OffscreenCanvas(40, 60), draw = canvas.getContext('2d'); draw.fillStyle = '#ea92b6'; draw.fillRect(0, 0, 40, 60)
    const image = await canvas.convertToBlob({ type: 'image/png' })
    const pick = await fromPngs({ closed: new File([image], 'closed.png'), open: new File([image], 'open.png') }, 'Nana')
    window.__stage.talk.detach(); store.replace(emptyScene())
    const character = newCharacter(store.get(), 'Nana', pick.model, 'Likes concrete talk.'); character.muted = true; store.add(character); store.select(null)
    store.setTalk({ goal: 'chat', audience: 'me', you: 'type' })
  })
  await page.waitForFunction(() => [...window.__stage.actors.values()].length === 1 && [...window.__stage.actors.values()].every((actor) => actor.status === 'ready'))
  const main = page.locator('.console .start-button'), settings = page.locator('.popover.settings'), recordCard = page.locator('.popover.record')
  assert.equal((await main.innerText()).trim(), 'Set up a model', 'with no model the start button sets one up')

  // 录制 with the characters talking: the model first, and the recording hasn't begun
  await page.locator('.topbar').getByRole('button', { name: 'Record', exact: true }).click()
  await recordCard.waitFor()
  const recordButton = recordCard.locator('.row.end button.primary')
  assert.equal((await recordButton.innerText()).trim(), 'Set up a model')
  await recordButton.click(); await settings.waitFor()
  assert.equal((await state()).recording, 'idle', 'nothing is recorded before the model is asked for')
  await settings.locator('button[data-close]').click(); await settings.waitFor({ state: 'detached' }); await recordCard.waitFor()
  // the characters not talking: it records at once
  await recordCard.getByText('Start chat with recording').click()
  assert.notEqual((await recordButton.innerText()).trim(), 'Set up a model', 'a silent take needs no model')
  await recordCard.locator('button[data-close]').click(); await recordCard.waitFor({ state: 'detached' })
  report.record = 'with the characters talking 录制 asks for the model first; without, it records'

  // a recording that starts them talking anyway (not from the card): the model is asked for after it, in a note
  await page.evaluate(() => window.__stage.rec.start({ mic: false, talk: true }))
  await page.waitForFunction(() => window.__stage.recording().phase === 'recording', null, { timeout: testTimeout(30000) })
  await page.getByText('Recording. Set up a text model once you stop.').waitFor()
  assert.equal(await settings.count(), 0, 'no card opens over a recording that is going on')
  await page.evaluate(async () => { window.__stage.talk.stop(); await window.__stage.rec.stop() })
  await page.waitForFunction(() => !['starting', 'recording', 'making'].includes(window.__stage.recording().phase), null, { timeout: testTimeout(60000) })
  await page.evaluate(() => window.__stage.rec.reset())
  // a recording without talk: Set up a model waits until it stops (its card would cover the stop button)
  await page.evaluate(() => window.__stage.rec.start({ mic: false, talk: false }))
  await page.waitForFunction(() => window.__stage.recording().phase === 'recording', null, { timeout: testTimeout(30000) })
  assert.equal(await main.isDisabled(), true, 'Set up a model is off while recording')
  await page.evaluate(async () => { await window.__stage.rec.stop() })
  await page.waitForFunction(() => !['starting', 'recording', 'making'].includes(window.__stage.recording().phase), null, { timeout: testTimeout(60000) })
  await page.evaluate(() => window.__stage.rec.reset())
  assert.equal(await main.isDisabled(), false, 'and back once it stops')
  report.overRecording = 'a note, no card; the button waits'

  // the start: the model card for this start, the demo as a way out, OpenAI for English, nothing unsaved
  await main.click(); await settings.waitFor()
  const before = await state(); assert.equal(before.running, false, 'nothing has started'); assert.equal(before.recording, 'idle')
  const form = settings.locator('.model-form').first()
  await form.locator('.demo-launch').waitFor()
  assert.equal((await form.locator('.providers button.on').innerText()).trim(), 'OpenAI', 'the provider for English')
  assert.equal(await settings.locator('.unsaved-hint').count(), 0, 'nothing changed is not unsaved')
  await page.screenshot({ path: join(artifacts, 'model-card.png') })
  // a model of one's own (any OpenAI-compatible endpoint), and 开始 goes on with the chat
  await form.locator('.providers').getByRole('button', { name: 'Other', exact: true }).click()
  await form.getByLabel('API endpoint').fill(`http://127.0.0.1:${port}/fixture-ai`)
  await form.getByLabel('Model', { exact: true }).fill('fixture-model')
  assert.equal(await settings.locator('.unsaved-hint').count(), 0, 'a start shows no unsaved note')
  await form.locator('.row.end button.primary').click()
  await settings.waitFor({ state: 'detached' })
  await page.waitForFunction(() => window.__stage.conversation().running && window.__stage.conversation().mode === 'chat')
  await page.evaluate(() => window.__stage.talk.stop()); await page.waitForFunction(() => !window.__stage.conversation().running)
  assert.equal((await main.innerText()).trim(), 'Start chat', 'with a model the button is the start again')
  report.start = 'Set up a model → the card → Start: the chat runs'

  await page.screenshot({ path: join(artifacts, 'after.png') })
  assert.deepEqual(errors, [])
  report.modelCalls = calls.length
  await writeFile(join(artifacts, 'report.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
} finally {
  await browser?.close()
  server?.kill()
}
