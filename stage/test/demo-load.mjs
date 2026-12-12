// The demo on a fresh stage while its three load: the start page goes as the stage fills, so a card over the stage
// says how many are drawn, and no 设置模型 shows for a demo that needs no model. A featured character whose download
// breaks off says so (never 请重新从 LivLiv 导出), the card says the demo didn't start, and 重试 starts it.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { freePort, startVite, testTimeout } from './vite.mjs'

const errors = []
let server, browser
try {
  const port = await freePort(); server = await startVite({ port, args: ['--configLoader', 'native'] })
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await context.addInitScript(() => { localStorage.setItem('livliv-stage:locale', 'zh-Hans'); localStorage.setItem('livliv-stage:coached', '1') })
  // Nana's model files (not her picture on the start page): let through, held, or refused as a broken download
  let nana = 'pass'
  const held = []
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) && !['data:', 'blob:'].includes(url.protocol)) return route.abort()
    if (/\/characters\/d03ft\/(model\.json|keyforms\.json|textures\/)/.test(url.pathname)) {
      if (nana === 'hold') { held.push(route); return }
      if (nana === 'fail') return route.fulfill({ status: 404, body: 'not found' })
    }
    return route.continue()
  })
  const page = await context.newPage(); page.setDefaultTimeout(testTimeout(30000)); page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(`http://127.0.0.1:${port}`, { waitUntil: 'networkidle' })
  // a featured character's state on the stage, by its id (the stage's items have their own ids)
  const statusIn = (sample) => { const c = window.__stage.store.get().items.find((i) => i.kind === 'character' && i.model.type === 'url' && i.model.url.includes(`/characters/${sample}/`)); return c && window.__stage.actors.get(c.id)?.status }
  const card = page.locator('.demo-loading'), state = (id) => page.evaluate(`(${statusIn})(${JSON.stringify(id)})`)

  // 1. the start page's demo on an empty stage: the page goes, the card counts, no 设置模型
  nana = 'hold'
  await page.locator('.stage-box .empty .start-page .welcome-demo').click()
  await card.waitFor()
  assert.equal(await page.locator('.start-page').count(), 0, 'the stage is no longer empty: the start page is gone')
  await page.waitForFunction(`['k01', 'v04'].every((id) => (${statusIn})(id) === 'ready')`, null, { timeout: testTimeout(90000) })
  await page.waitForFunction(() => document.querySelector('.demo-loading')?.textContent?.includes('载入角色 2/3'))
  assert.equal(await page.locator('.start-button').count(), 0, 'no 设置模型 while the demo loads')
  assert.equal((await page.evaluate(() => window.__stage.conversation().running)), false)

  // 2. Nana's download breaks off: her canvas says so, the card says the demo didn't start, with 重试
  nana = 'fail'
  for (const route of held.splice(0)) await route.fulfill({ status: 404, body: 'not found' })
  await card.locator('.failed').waitFor()
  assert.match(await card.innerText(), /有角色没能载入，演示没有开始/)
  assert.equal(await state('d03ft'), 'error')
  const badge = (await page.locator('.badge.err').allInnerTexts()).join(' ')
  assert.match(badge, /这个角色没能下载完整，请检查网络后重新加载/)
  assert.doesNotMatch(badge, /导出/, 'a featured character is never to be exported again')
  assert.equal(await page.evaluate(() => window.__stage.conversation().running), false)
  assert.equal((await page.locator('.console .start-button').innerText()).trim(), '重试', 'the start is the demo\'s 重试 once it failed, not 设置模型')

  // 3. 重试: Nana loads again and the demo starts; the card goes
  nana = 'pass'
  await card.getByRole('button', { name: '重试' }).click()
  // (waitForFunction takes the predicate's value as it returns: an async one would be a Promise, done at once)
  await page.waitForFunction(() => window.__stage.conversation().running, null, { timeout: testTimeout(90000) })
  assert.equal(await page.evaluate(async () => (await import('/src/brain.ts')).loadBrainConfig().kind), 'demo')
  assert.equal(await state('d03ft'), 'ready')
  await card.waitFor({ state: 'detached' })

  // 4. failed again, then another template: the card goes with the stage it spoke of (its 重试 would put the trio back)
  nana = 'fail'
  const replace = (template) => page.evaluate(async (template) => {
    const { store } = await import('/src/scene.ts'), { buildTemplate } = await import('/src/templates.ts')
    store.replace(await buildTemplate(template))
  }, template)
  await replace('trio')
  await page.evaluate(async () => { const { beginDemo } = await import('/src/shell/demoStart.ts'); void beginDemo().catch(() => {}) })
  await card.locator('.failed').waitFor()
  await page.evaluate(() => window.__stage.store.select(null))
  assert.equal(await card.locator('.failed').count(), 1, 'the same stage: the card stays')
  await replace('duo')
  await card.waitFor({ state: 'detached' })

  assert.deepEqual(errors, [])
  console.log('demo-load: the card counts, a broken download says so, 重试 starts the demo, another template closes a failed one')
} finally {
  await browser?.close()
  server?.kill()
}
