import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { freePort, startVite, testTimeout } from './vite.mjs'

const root = fileURLToPath(new URL('..', import.meta.url)), artifacts = await mkdtemp(join(tmpdir(), 'stage-voice-setup-'))
let server, browser
const errors = [], speechCalls = [], waffleCalls = []
try {
  const port = await freePort(); server = await startVite({ port })
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  await context.addInitScript(() => { localStorage.setItem('livliv-stage:locale', 'zh-Hans'); localStorage.setItem('livliv-stage:coached', '1') })
  await context.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.pathname === '/fixture-speech/audio/voices') { await route.fulfill({ json: { voices: ['fixture-voice'] } }); return }
    const noList = /^\/fixture-(404|405|401)\/audio\/voices$/.exec(url.pathname)
    if (noList) { await route.fulfill({ status: Number(noList[1]), json: { error: { message: 'no such route' } } }); return }
    if (url.hostname === 'aniwaffle.com' && route.request().headers().authorization === 'Bearer wrong-key') {
      await route.fulfill({ status: 401, json: { error: { message: 'Invalid API key' } } }); return
    }
    if (url.hostname === 'aniwaffle.com' && url.pathname === '/v1/audio/speech' && route.request().postDataJSON().voice === 'no_such_voice') {
      await route.fulfill({ status: 404, json: { error: { message: 'voice not found' } } }); return
    }
    if (url.hostname === 'aniwaffle.com' && url.pathname === '/v1/voices') {
      await route.fulfill({ json: { voices: [{ id: 'builtin_voice_051', name: 'Maki' }, { id: 'builtin_voice_065', name: 'Yukino' }] } }); return
    }
    if (url.pathname === '/fixture-speech/audio/speech' || (url.hostname === 'aniwaffle.com' && url.pathname === '/v1/audio/speech')) {
      ;(url.hostname === 'aniwaffle.com' ? waffleCalls : speechCalls).push(route.request().postDataJSON())
      const wav = Buffer.alloc(44 + 4800)
      wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16)
      wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(24000, 24); wav.writeUInt32LE(48000, 28)
      wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(4800, 40)
      await route.fulfill({ contentType: 'audio/wav', body: wav }); return
    }
    if (url.pathname.startsWith('/api/')) {
      await route.fulfill({ status: 401, json: { detail: 'Not signed in in this fixture' } }); return
    }
    if (['127.0.0.1', 'localhost'].includes(url.hostname) || ['data:', 'blob:'].includes(url.protocol)) await route.continue()
    else await route.abort()
  })
  const page = await context.newPage()
  page.setDefaultTimeout(testTimeout(15000))
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'networkidle' })
  // a server with no voice list (OpenAI itself answers 404 on /audio/voices) leaves a free field, not an error; a
  // refused key says so
  const lists = await page.evaluate(async (origin) => {
    const { listVoices } = await import('/src/voiceApi.ts')
    const at = (status) => listVoices({ provider: 'custom', base: `${origin}/fixture-${status}`, key: 'k', model: 'tts-1', voice: '', asr: '' })
    return [await at(404), await at(405), await at(401).then(() => 'listed', (error) => error.status)]
  }, `http://127.0.0.1:${port}`)
  assert.deepEqual(lists, [[], [], 401])
  const original = await page.evaluate(async () => {
    const { store } = await import('/src/scene.ts'), { buildTemplate } = await import('/src/templates.ts')
    const { saveSpeech, SPEECH_OFF } = await import('/src/voiceApi.ts')
    const { modelId } = await import('/src/livliv.ts')
    const scene = await buildTemplate('ai'), character = scene.items.find(c => c.kind === 'character')
    character.voice.source = 'livliv'
    saveSpeech(SPEECH_OFF); store.replace(scene); store.select(character.id)
    return { id: character.id, mid: modelId(character), voice: character.voice, speech: JSON.stringify(SPEECH_OFF) }
  })
  assert.equal(original.mid, 'd03ft', 'Exercise the real featured LivLiv character')
  await page.waitForFunction(() => window.__stage.actors.size === 1 && [...window.__stage.actors.values()].every(a => a.status === 'ready'))
  // the voice is set on the character card's 人设和声音 page
  await page.locator('.panel .card-pages').getByRole('tab', { name: '人设和声音', exact: true }).click()
  const api = page.getByRole('button', { name: '自己的服务', exact: true })
  assert.equal(await api.isEnabled(), true, 'An unconfigured voice API must guide setup instead of disabling the entry')
  await api.click()
  const settings = page.locator('.settings'), speech = settings.locator('[data-section="speech"]')
  assert.equal(await settings.locator('.settings-tabs button.on').innerText(), '连接')
  assert.ok(await speech.evaluate((el) => { const r = el.getBoundingClientRect(), c = el.closest('.settings-body').getBoundingClientRect(); return r.top >= c.top - 1 && r.top < c.bottom }), 'Settings opens at 声音与语音识别')
  await speech.getByText('语音模型', { exact: true }).waitFor()
  for (const locale of ['zh-Hans', 'zh-Hant', 'en', 'ja']) {
    await page.evaluate(async locale => (await import('/src/i18n.ts')).setLocale(locale), locale)
    await page.setViewportSize({ width: 390, height: 844 })
    assert.equal(await settings.evaluate(el => el.scrollWidth > el.clientWidth), false)
  }
  await page.evaluate(async () => (await import('/src/i18n.ts')).setLocale('zh-Hans'))
  await page.screenshot({ path: join(artifacts, 'voice-setup-390.png'), fullPage: true })
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.screenshot({ path: join(artifacts, 'voice-setup-1280.png'), fullPage: true })
  await page.keyboard.press('Escape')
  await settings.waitFor({ state: 'detached' })
  assert.deepEqual(await page.evaluate(id => window.__stage.store.get().items.find(c => c.id === id).voice, original.id), original.voice)
  assert.equal(await page.evaluate(() => localStorage.getItem('livliv-stage:speech')), original.speech)
  await api.click()
  await speech.getByRole('button', { name: '其他', exact: true }).click()
  const form = speech.locator('.model-form')
  await form.getByLabel('接口地址', { exact: true }).fill(`http://127.0.0.1:${port}/fixture-speech`)
  await form.locator('input[type=password]').fill('fixture-only')
  await form.getByLabel('语音模型', { exact: true }).fill('fixture-tts')
  await form.getByLabel('默认音色', { exact: true }).fill('fixture-voice')
  await form.getByRole('button', { name: '保存', exact: true }).click()
  await settings.waitFor({ state: 'detached' })
  assert.equal(await page.evaluate(id => window.__stage.store.get().items.find(c => c.id === id).voice.source, original.id), 'api')
  assert.equal(await api.getAttribute('class'), 'on')
  await page.waitForFunction(() => [...window.__stage.actors.values()].every(a => a.status === 'ready'))
  await page.locator('.panel').getByRole('button', { name: '试听', exact: true }).click()
  await page.waitForFunction(() => [...window.__stage.actors.values()].every(a => !a.speaking))
  assert.equal(speechCalls.length, 1)
  assert.equal(speechCalls[0].model, 'fixture-tts')
  assert.equal(speechCalls[0].voice, 'fixture-voice')
  await page.getByRole('button', { name: '系统朗读', exact: true }).click()
  await api.click()
  assert.equal(await page.locator('.settings').count(), 0, 'A configured API switches immediately without reopening setup')
  assert.equal(await api.getAttribute('class'), 'on')
  // Aniwaffle: its voices are listed by name, and the one picked by name is sent by its id
  await page.evaluate(async () => (await import('/src/voiceApi.ts')).saveSpeech({ provider: 'aniwaffle', base: 'https://aniwaffle.com/v1', key: 'fixture-only', model: 'waffle:0.1-preview', voice: '', asr: '' }))
  const voicePick = page.locator('.panel label.field', { has: page.getByText('音色', { exact: true }) }).locator('select')
  await voicePick.locator('option', { hasText: 'Yukino' }).waitFor({ state: 'attached' })
  assert.deepEqual(await voicePick.locator('option').allInnerTexts(), ['默认（Maki）', 'Maki', 'Yukino'])
  await voicePick.selectOption({ label: 'Yukino' })
  await page.waitForFunction(() => [...window.__stage.actors.values()].every(a => a.status === 'ready'))
  await page.locator('.panel').getByRole('button', { name: '试听', exact: true }).click()
  await page.waitForFunction(() => [...window.__stage.actors.values()].every(a => !a.speaking))
  assert.equal(waffleCalls.length, 1)
  assert.equal(waffleCalls[0].model, 'waffle:0.1-preview')
  assert.equal(waffleCalls[0].voice, 'builtin_voice_065')
  // a voice the service doesn't have is said as a voice, not a model
  const missing = await page.evaluate(async () => {
    const { speakApi } = await import('/src/voiceApi.ts')
    try { await speakApi({ provider: 'aniwaffle', base: 'https://aniwaffle.com/v1', key: 'fixture-only', model: 'waffle:0.1-preview', voice: '', asr: '' }, 'hi', 'no_such_voice', 'happy', 1); return 'spoke' } catch (error) { return error.message }
  })
  assert.equal(missing, '没有这个音色或语音模型，换一个试试')
  // a wrong key: the voice list can't be had, and the voice field says why instead of going quiet
  await page.evaluate(async () => (await import('/src/voiceApi.ts')).saveSpeech({ provider: 'aniwaffle', base: 'https://aniwaffle.com/v1', key: 'wrong-key', model: 'waffle:0.1-preview', voice: '', asr: '' }))
  await page.locator('.panel .hint.error', { hasText: '没能载入音色列表：密钥不对' }).waitFor()
  assert.equal(await page.locator('.panel label.field', { has: page.getByText('音色', { exact: true }) }).locator('select').count(), 0, 'no list to pick from')
  assert.deepEqual(errors, [])
  console.log('PASS: LivLiv character -> voice API setup; four locales and mobile; cancel keeps settings; save applies to selected character; preview uses custom API; configured switch stays direct; Aniwaffle voices picked by name; a missing voice and a wrong key said in words')
} finally {
  await browser?.close()
  server?.kill()
}
