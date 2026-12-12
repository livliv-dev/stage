import assert from 'node:assert/strict'
import { test } from 'node:test'
import { detectLocale, getLocale, setLocale, setSiteName, tr, LANGUAGES } from '../src/i18n'
import { messages } from '../src/locales/messages'
import { readTuning, defaultTuning } from '../src/tuning'

test('locale detection and live switching keep message placeholders and unknown content', () => {
  assert.equal(detectLocale('zh-CN'), 'zh-Hans'); assert.equal(detectLocale('zh-HK'), 'zh-Hant'); assert.equal(detectLocale('zh-Hant-TW'), 'zh-Hant'); assert.equal(detectLocale('ja-JP'), 'ja'); assert.equal(detectLocale('fr-FR'), 'en')
  const previous = getLocale()
  try {
    setLocale('en'); assert.equal(tr('由 {0} 控制', 'Mika'), 'Controlled by Mika'); assert.equal(tr('用户自定义角色名字'), '用户自定义角色名字')
    setLocale('ja'); assert.equal(tr('由 {0} 控制', 'Mika'), 'Mikaが操作')
    setLocale('zh-Hant'); assert.equal(tr('默认'), '預設'); assert.equal(tr('界面语言'), '介面語言')
  } finally { setLocale(previous) }
})

test('all UI messages cover four locales and preserve placeholder indices', () => {
  const slots = (text: string) => [...text.matchAll(/\{(\d+)\}/g)].map((match) => match[1]).sort()
  for (const [key, message] of Object.entries(messages)) for (const { id } of LANGUAGES) { assert.ok(message[id].length, `${key}: ${id}`); assert.deepEqual(slots(message[id]), slots(message['zh-Hans']), `${key}: ${id}`) }
})

test('imported player settings use public defaults and bounded values', () => {
  assert.deepEqual(readTuning(), defaultTuning())
  assert.deepEqual(readTuning({ volume: 4, faceFollow: -3, idle: false, bounce: true, faceFps: 15 }), { ...defaultTuning(), volume: 1, faceFollow: 0, idle: false, bounce: true, faceFps: 15 })
  assert.deepEqual(readTuning({ volume: NaN, faceFollow: Infinity }), defaultTuning())
})

test('what a voice service says about itself, under its row, is translated', async () => {
  const { SPEECH_PROVIDERS } = await import('../src/speechProviders')
  for (const p of SPEECH_PROVIDERS) if (p.note) assert.ok(messages[p.note], `${p.id}'s note`)
})

test('the site build names the site it is served by where a message says livliv.ai; values pass through', () => {
  const previous = getLocale()
  try {
    setLocale('zh-Hans'); assert.equal(tr('登录 livliv.ai'), '登录 livliv.ai')
    setSiteName('LivLiv Enterprise')
    assert.equal(tr('登录 livliv.ai'), '登录 LivLiv Enterprise')
    setLocale('en'); assert.match(tr('登录 livliv.ai'), /LivLiv Enterprise/); assert.doesNotMatch(tr('登录 livliv.ai'), /livliv\.ai/)
    assert.equal(tr('由 {0} 控制', 'livliv.ai'), 'Controlled by livliv.ai', 'a value is not a message')
  } finally { setSiteName('livliv.ai'); setLocale(previous) }
})
