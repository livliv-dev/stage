// Audience throws (throws.ts), as a streamer meets them: turned on from the 直播间 card, tried with 试一下, fed by
// Twitch's own lines (a pretend chat server sends them as dev.twitch.tv/docs/chat/irc shows), drawn in the output
// window too, stopped and resumed, thrown from the control API, and in a video. Nana is the character hit.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { freePort, startVite, testTimeout } from './vite.mjs'

const artifacts = await mkdtemp(join(tmpdir(), 'stage-throws-'))
let server, browser, page, output
const report = { artifacts }, errors = [], sent = []
let twitch = null
const ROOM = 'room-id=1001'
try {
  const port = await freePort(); server = await startVite({ port })
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }); context.setDefaultTimeout(testTimeout(30000))
  await context.addInitScript(() => { localStorage.setItem('livliv-stage:coached', '1'); if (!localStorage.getItem('livliv-stage:locale')) localStorage.setItem('livliv-stage:locale', 'zh-Hans') })
  await context.route('**/*', (route) => ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) || /^(blob|data):/.test(route.request().url()) ? route.continue() : route.abort())
  await context.routeWebSocket(/irc-ws\.chat\.twitch\.tv/, (ws) => {
    twitch = ws
    ws.onMessage((m) => { sent.push(String(m)); const join = /^JOIN #(\S+)/.exec(String(m)); if (join) ws.send(`:justinfan1!justinfan1@justinfan1.tmi.twitch.tv JOIN #${join[1]}`) })
  })
  page = await context.newPage(); page.setDefaultTimeout(testTimeout(20000)); page.on('pageerror', (e) => errors.push(e.message))
  const origin = 'http://127.0.0.1:' + port
  await page.goto(origin, { waitUntil: 'networkidle' })
  await page.evaluate(async () => {
    const { store, emptyScene, newCharacter, localModels } = await import('/src/scene.ts'), { keep } = await import('/src/vault.ts')
    const c = new OffscreenCanvas(60, 120), g = c.getContext('2d'); g.fillStyle = '#3388ee'; g.fillRect(0, 0, 60, 120)
    const png = await c.convertToBlob(), files = new Map([['closed.png', png], ['open.png', png]])
    localModels.set('pixel', files); await keep({ key: 'pixel', name: 'Pixel', format: 'png', at: Date.now() }, files)
    const scene = { ...emptyScene(), width: 960, height: 540, background: '#ffffff', name: 'Throws' }
    const nana = { ...newCharacter(scene, 'Nana', { type: 'url', url: '/characters/d03/' }), id: 'nana', driver: 'auto', lines: 'none', shadow: false, x: 80, y: 30, w: 320, h: 480 }
    const pixel = { ...newCharacter(scene, 'Pixel', { type: 'files', key: 'pixel', format: 'png' }), id: 'pixel', driver: 'auto', lines: 'none', shadow: false, x: 640, y: 150, w: 160, h: 320 }
    store.replace({ ...scene, items: [nana, pixel] }); store.select(null)
  })
  await page.waitForFunction(() => window.__stage.actors.size === 2 && [...window.__stage.actors.values()].every((a) => a.status === 'ready'), null, { timeout: testTimeout(60000) })
  await page.evaluate(() => {
    window.__stage.actors.get('pixel').player.pause()
    const a = window.__stage.actors.get('nana'), act = a.player.act.bind(a.player); window.moves = []
    a.player.act = (id, strength) => { window.moves.push([id, strength]); return act(id, strength) }
  })
  const throws = (target = page) => target.evaluate(async () => (await import('/src/throws.ts')).inAir().map((e) => ({ id: e.f.id, to: e.f.to, prop: e.f.prop })))
  /** every flight seen in the air over `ms` */
  const seen = (ms) => page.evaluate(async (ms) => {
    const { inAir } = await import('/src/throws.ts'), ids = new Set(), end = performance.now() + ms
    while (performance.now() < end) { for (const e of inAir()) ids.add(e.f.id); await new Promise((r) => setTimeout(r, 30)) }
    return ids.size
  }, ms)
  const clearAir = () => page.waitForFunction(async () => (await import('/src/throws.ts')).inAir().length === 0, null, { timeout: testTimeout(10000) })

  // the 直播间 card, as a streamer opens it (test/audience.mjs)
  await page.locator('.solo-checks').click()
  await page.locator('.popover.checklist .check', { hasText: '直播间弹幕' }).getByRole('button', { name: '去设置', exact: true }).click()
  await page.locator('.live-settings .audience-panel').waitFor()
  const panel = page.locator('.audience-throws')
  await panel.locator('> summary').click()
  await page.getByLabel('启用观众投喂', { exact: true }).locator('..').click()
  const obsHint = panel.locator('p', { hasText: 'OBS 里还看不到：输出窗口没开' })
  await panel.getByText('先连接 Twitch：连上以后才收得到 Cheer 和订阅', { exact: true }).waitFor(); await obsHint.waitFor()
  report.panel = 'turned on from the 直播间 card; says Twitch and the output window are still to do'

  // 试一下 on the Cheer row: a prop at Nana's head; she flinches, shows shy (she has no surprised) and goes back to the
  // expression the streamer had set
  await page.evaluate(() => window.__stage.actors.get('nana').setExpression('smile'))
  const row = (name) => panel.locator('.audience-rule', { hasText: name })
  await row('Cheer（Bits）').getByRole('button', { name: '试一下', exact: true }).click()
  await panel.getByText('模拟 100 Bits Cheer：已投喂 1 个', { exact: true }).waitFor()
  const [first] = await throws(); assert.ok(first, 'a prop in the air')
  assert.ok(first.to[0] > 80 + 320 * .35 && first.to[0] < 80 + 320 * .65 && first.to[1] > 30 + 480 * .08 && first.to[1] < 30 + 480 * .2, `aimed at the top of Nana's head: ${first.to}`)
  await page.waitForFunction(() => window.__stage.actors.get('nana').expression === 'shy')
  assert.deepEqual(await page.evaluate(() => window.moves.at(-1)?.[0]), 'flinch')
  await page.waitForFunction(() => window.__stage.actors.get('nana').expression === 'smile', null, { timeout: testTimeout(5000) })
  report.hit = { to: first.to, expression: 'shy, then smile again', move: 'flinch' }
  await clearAir()

  // Twitch: a cheer of 300 Bits throws 3; a bundle of 5 gifted subs, which Twitch follows with 5 single gifts, throws 5;
  // a cheer in another channel of a Shared Chat session throws none
  await page.getByLabel('Twitch 频道名', { exact: true }).fill('ronni')
  await page.getByRole('button', { name: '连接', exact: true }).click()
  await page.waitForFunction(async () => (await import('/src/danmaku.ts')).chatState().status === 'on')
  assert.ok(sent.includes('CAP REQ :twitch.tv/tags twitch.tv/commands'), 'subscriptions need twitch.tv/commands')
  await panel.getByText('先连接 Twitch：连上以后才收得到 Cheer 和订阅', { exact: true }).waitFor({ state: 'detached' })
  const counted = seen(4000)
  twitch.send(`@badge-info=;bits=300;display-name=Ronni;id=c-1;${ROOM};user-id=2 :ronni!ronni@ronni.tmi.twitch.tv PRIVMSG #ronni :Cheer300 bonk`)
  twitch.send(`@bits=500;display-name=Other;id=c-2;${ROOM};source-room-id=9009;user-id=3 :other!other@other.tmi.twitch.tv PRIVMSG #ronni :Cheer500`)
  twitch.send(`@display-name=Gifter;id=g-1;login=gifter;msg-id=submysterygift;msg-param-mass-gift-count=5;msg-param-community-gift-id=42;${ROOM} :tmi.twitch.tv USERNOTICE #ronni`)
  for (let i = 1; i <= 5; i++) twitch.send(`@display-name=Gifter;id=g-1-${i};login=gifter;msg-id=subgift;msg-param-community-gift-id=42;msg-param-recipient-display-name=R${i};${ROOM} :tmi.twitch.tv USERNOTICE #ronni`)
  assert.equal(await counted, 8)
  report.twitch = '300 Bits → 3, a bundle of 5 → 5 once, a Shared Chat cheer → 0'
  await clearAir()

  // the command: off until turned on; then one per viewer per 30 s
  const chat = (user, id, text) => twitch.send(`@display-name=${user};id=${id};${ROOM} :${user.toLowerCase()}!x@x.tmi.twitch.tv PRIVMSG #ronni :${text}`)
  chat('Ana', 'm-1', '!feed'); assert.equal(await seen(800), 0, 'commands start off')
  await page.getByLabel('弹幕口令', { exact: true }).locator('..').click()
  const commands = seen(2500)
  chat('Ana', 'm-2', '!feed'); chat('Ana', 'm-3', '!feed'); chat('Bob', 'm-4', '!FEED now')
  assert.equal(await commands, 2, 'Ana once, Bob once')
  report.commands = 'off at first; then one per viewer per 30 s'
  await clearAir()

  // the output window draws the same flight
  output = await context.newPage(); output.on('pageerror', (e) => errors.push(e.message)); await output.goto(origin + '/?output=1')
  await output.waitForFunction(() => window.__stage.actors.size === 2 && [...window.__stage.actors.values()].every((a) => a.status === 'ready'), null, { timeout: testTimeout(60000) })
  await obsHint.waitFor({ state: 'detached' }); await panel.getByText('输出窗口已打开', { exact: true }).waitFor()
  await panel.getByRole('button', { name: '投喂一个', exact: true }).click()
  const [mine] = await throws()
  await output.waitForFunction(async (id) => (await import('/src/throws.ts')).inAir().some((e) => e.f.id === id), mine.id)
  assert.deepEqual((await throws(output)).find((e) => e.id === mine.id), mine)
  report.output = 'the output window draws the editor\'s flight, the same prop at the same point'

  // stop: the air and the queue cleared in both windows, paused until 继续; the control API says so
  const command = (cmd) => page.evaluate(async (cmd) => (await import('/src/desktop.ts')).command(cmd), cmd)
  assert.deepEqual(await command({ do: 'throw' }), { ok: true })
  await page.evaluate(async () => (await import('/src/throws.ts')).tryThrow({ kind: 'cheer', bits: 1000 }))
  await panel.getByRole('button', { name: '停下', exact: true }).click()
  assert.deepEqual(await throws(), [])
  await output.waitForFunction(async () => (await import('/src/throws.ts')).inAir().length === 0)
  await panel.locator('> summary .chip', { hasText: '已暂停' }).waitFor()
  assert.ok(await panel.getByRole('button', { name: '投喂一个', exact: true }).isDisabled())
  assert.equal(await seen(600), 0, 'nothing queued comes out')
  assert.deepEqual(await command({ do: 'throw' }), { ok: false, status: 409, error: 'Audience throws are paused' })
  await panel.getByRole('button', { name: '继续', exact: true }).click()
  assert.deepEqual(await command({ do: 'throw', character: 'pixel' }), { ok: true, character: 'pixel' })
  const [atPixel] = await throws(); assert.ok(atPixel.to[0] > 640 && atPixel.to[0] < 800, 'the PNG character is hit too')
  assert.deepEqual(await command({ do: 'throw', character: 'nobody' }), { ok: false, status: 404, error: 'Avatar not found' })
  assert.deepEqual(await command({ do: 'throw-stop' }), { ok: true })
  assert.deepEqual(await throws(), [])
  await panel.getByRole('button', { name: '继续', exact: true }).click()
  report.stop = 'clears both windows and pauses until 继续; throw / throw-stop from the control API'

  // frames while the air is full (8 at once): SwiftShader on CI, the GPU on a desktop
  report.fps = await page.evaluate(async () => {
    const { tryThrow, inAir } = await import('/src/throws.ts')
    for (let i = 0; i < 4; i++) tryThrow({ kind: 'cheer', bits: 1000 })
    await new Promise((r) => setTimeout(r, 1200))
    let frames = 0, most = 0; const t0 = performance.now()
    await new Promise((done) => { const step = () => { frames++; most = Math.max(most, inAir().length); if (performance.now() - t0 < 2000) requestAnimationFrame(step); else done() }; requestAnimationFrame(step) })
    return { fps: Math.round(frames / ((performance.now() - t0) / 1000)), inAir: most }
  })
  assert.ok(report.fps.inAir >= 6, `the air filled up: ${report.fps.inAir}`)
  await page.screenshot({ path: join(artifacts, 'editor.png') })
  await output.screenshot({ path: join(artifacts, 'output.png') })
  await page.evaluate(async () => (await import('/src/throws.ts')).stopThrows())
  await page.getByRole('button', { name: '继续', exact: true }).click()

  // a recording takes the flights down, and its video draws them: a star in the air, gone after a stop
  report.recorded = await page.evaluate(async () => {
    const { record } = await import('/src/tape.ts'), { tryThrow } = await import('/src/throws.ts')
    const r = await record(false)
    tryThrow({ kind: 'manual' }); await new Promise((done) => setTimeout(done, 300))
    const take = await r.stop()
    return take.throws.map((e) => e.f ? 'flight' : 'clear')
  })
  assert.deepEqual(report.recorded, ['flight'])
  report.video = await page.evaluate(async () => {
    const { renderTake } = await import('/src/render.ts'), { emptyScene } = await import('/src/scene.ts'), { aim } = await import('/src/throwPlan.ts')
    // a caption in the corner, as a stage has something on it: on the Linux runner's software canvas a frame of
    // nothing but the background color reached the encoder as one of the five before it (CI 12-14, all 30 frames
    // read back: from the stop on, 0.433–0.567 s over and over), a Chromium edge no stage meets and Macs never show
    const scene = { ...emptyScene(), width: 320, height: 180, background: '#ffffff', items: [{ id: 'caption', kind: 'text', text: 'Throws', size: 20, color: '#1f2a44', bg: 'transparent', x: 8, y: 140, w: 120, h: 32 }] }
    const f = aim(() => .5, 'v', 'star', [160, 60], 48, 320, 180)
    const take = { t0: 0, cuts: [], seconds: 1, tracks: new Map(), scenes: [{ t: 0, scene }], convs: [{ t: 0, lines: [], speaking: null }], clips: [], throws: [{ t: .1, f }, { t: .6, f: null }], mic: null, remote: [] }
    const made = await renderTake(take, 'throws', () => {}, new AbortController().signal), { everyFrame } = await import('/test/media.ts')
    const out = document.createElement('canvas'); out.width = 320; out.height = 180; const g = out.getContext('2d', { willReadFrequently: true })
    // each frame's yellow pixels, the frames read front to back as a player shows them
    const frames = []
    for await (const { t, canvas } of everyFrame(made.file)) {
      g.clearRect(0, 0, 320, 180); g.drawImage(canvas, 0, 0); const p = g.getImageData(0, 0, 320, 180).data; let n = 0
      for (let i = 0; i < p.length; i += 4) if (p[i] > 200 && p[i + 1] > 160 && p[i + 2] < 120) n++
      frames.push([+t.toFixed(3), n])
    }
    const most = (from, to) => Math.max(0, ...frames.filter(([t]) => t >= from - 1e-3 && t < to - 1e-3).map(([, n]) => n))
    return { frames: frames.length, before: most(0, .1), flying: most(.1, .6), cleared: most(.6, 2), yellow: frames, video: [...new Uint8Array(await made.file.arrayBuffer())] }
  })
  await writeFile(join(artifacts, 'throws.mp4'), new Uint8Array(report.video.video)); delete report.video.video
  assert.equal(report.video.frames, 30, 'a frame for each thirtieth of the second')
  assert.equal(report.video.before, 0); assert.ok(report.video.flying > 150, `a star in the video: ${report.video.flying}`); assert.equal(report.video.cleared, 0, `no star after the stop: ${JSON.stringify(report.video.yellow)}`)
  delete report.video.yellow
  assert.deepEqual(errors, []); report.errors = errors; await writeFile(join(artifacts, 'results.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2))
} catch (error) { await page?.screenshot({ path: join(artifacts, 'failure.png') }).catch(() => {}); await writeFile(join(artifacts, 'failure.json'), JSON.stringify({ ...report, errors, error: error.stack }, null, 2)); console.error(error); console.error('artifacts', artifacts); process.exitCode = 1 }
finally { await browser?.close(); server?.kill('SIGTERM') }
