// A recording is an output: the moment one starts, the private record in front gives way to the public one, in the
// same change that starts the take (not at the once-a-second look at the outputs). Model calls go to a fixture.
// A browser that can't make the video says so as the recording starts, before any take; a sound whose recorder fails
// (the microphone here) ends the take there and keeps it: the video is made of what came before, and says so.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { freePort, startVite, testTimeout } from './vite.mjs'

const errors = []
let server, browser
try {
  const port = await freePort(); server = await startVite({ port })
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone'] })
  await context.addInitScript(() => { localStorage.setItem('livliv-stage:locale', 'zh-Hans'); localStorage.setItem('livliv-stage:coached', '1') })
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/fixture-ai/chat/completions') return route.fulfill({ json: { choices: [{ message: { content: JSON.stringify({ text: '好的。', emotion: 'neutral', action: 'none', cues: [] }) } }] } })
    if (['127.0.0.1', 'localhost'].includes(url.hostname) || ['data:', 'blob:'].includes(url.protocol)) return route.continue()
    return route.abort()
  })
  const page = await context.newPage(); page.setDefaultTimeout(testTimeout(20000)); page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'networkidle' })
  await page.evaluate(async () => {
    const { store, emptyScene, newCharacter } = await import('/src/scene.ts')
    const { fromPngs } = await import('/src/library.ts'), { saveBrainConfig } = await import('/src/brain.ts')
    const canvas = new OffscreenCanvas(40, 60), draw = canvas.getContext('2d'); draw.fillStyle = '#7bb6e8'; draw.fillRect(0, 0, 40, 60)
    const image = await canvas.convertToBlob({ type: 'image/png' })
    const pick = await fromPngs({ closed: new File([image], 'closed.png'), open: new File([image], 'open.png') }, 'Nana')
    window.__stage.talk.detach(); store.replace(emptyScene())
    const character = newCharacter(store.get(), 'Nana', pick.model, ''); character.muted = true; store.add(character); store.select(null)
    saveBrainConfig({ kind: 'openai', provider: 'custom', base: location.origin + '/fixture-ai', key: 'test-only', model: 'fixture-model' })
  })
  await page.waitForFunction(() => [...window.__stage.actors.values()].length === 1 && [...window.__stage.actors.values()].every((actor) => actor.status === 'ready'))
  await page.evaluate(async () => { await window.__stage.talk.setScope('private') })
  assert.equal(await page.evaluate(() => window.__stage.conversation().scope), 'private')
  // the scope as the take starts: read in the recording's own change, before any timer could run
  const atStart = await page.evaluate(async () => {
    const { onRecording, recording } = await import('/src/recording.ts')
    return new Promise((resolve) => {
      const off = onRecording(() => { if (['starting', 'recording'].includes(recording().phase)) { off(); const c = window.__stage.conversation(); resolve({ phase: recording().phase, scope: c.scope, output: c.output }) } })
      void window.__stage.rec.start({ mic: false, talk: false })
    })
  })
  assert.deepEqual(atStart, { phase: 'starting', scope: 'public', output: true }, 'the session is public as the take starts')
  await page.evaluate(async () => { await window.__stage.rec.stop() })
  // that stop came while the take was still starting: let it record and stop it (too short to keep: idle again)
  await page.waitForFunction(() => window.__stage.recording().phase === 'recording')
  await page.evaluate(async () => { await window.__stage.rec.stop() })
  await page.waitForFunction(() => ['idle', 'done', 'error'].includes(window.__stage.recording().phase), null, { timeout: 60000 })

  // no H.264 here: refused as it starts, in words, nothing taken down (the microphone not even asked for)
  const refused = await page.evaluate(async () => {
    const { recording } = await import('/src/recording.ts'), encoder = window.VideoEncoder, phases = []
    window.__stage.rec.reset(); window.VideoEncoder = undefined
    const asked = navigator.mediaDevices.getUserMedia; let mic = 0
    navigator.mediaDevices.getUserMedia = (...args) => { mic++; return asked.apply(navigator.mediaDevices, args) }
    const off = (await import('/src/recording.ts')).onRecording(() => phases.push(recording().phase))
    try { await window.__stage.rec.start({ mic: true, talk: false }) } finally { off(); window.VideoEncoder = encoder; navigator.mediaDevices.getUserMedia = asked }
    return { phase: recording().phase, error: recording().error, phases, mic }
  })
  assert.deepEqual(refused, { phase: 'error', error: '这台设备做不了 MP4 视频，没法录制。更新浏览器或系统后再试', phases: ['starting', 'error'], mic: 0 })

  // the microphone's recorder fails 1.5 s in: the take ends there and is kept, with the microphone's sound so far
  const early = await page.evaluate(async () => {
    const { recording } = await import('/src/recording.ts')
    window.__stage.rec.reset()
    const Recorder = window.MediaRecorder, made = []
    window.MediaRecorder = class extends Recorder { constructor(...args) { super(...args); made.push(this) } }
    try {
      await window.__stage.rec.start({ mic: true, talk: false })
      if (recording().phase !== 'recording') return { phase: recording().phase, error: recording().error }
      await new Promise((resolve) => setTimeout(resolve, 1500))
      made[0].dispatchEvent(new Event('error'))
      await new Promise((resolve) => { const t = setInterval(() => { if (['done', 'error'].includes(recording().phase)) { clearInterval(t); resolve() } }, 50) })
    } finally { window.MediaRecorder = Recorder }
    const r = recording()
    return { phase: r.phase, error: r.error, seconds: r.made?.seconds, missing: r.made?.missing, size: r.made?.file.size ?? 0 }
  })
  assert.equal(early.phase, 'done', JSON.stringify(early))
  assert.equal(early.error, '录制提前停了：麦克风的声音断了')
  assert.ok(early.seconds >= 1 && early.seconds < 3, `the take up to the failure: ${early.seconds} s`)
  assert.deepEqual(early.missing, { sounds: 0, pictures: 0 }, 'the microphone\'s sound up to the failure is in the video')
  assert.ok(early.size > 1000)
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ ok: true, atStart, refused, early }))
} finally {
  await browser?.close(); server?.kill('SIGTERM')
}
