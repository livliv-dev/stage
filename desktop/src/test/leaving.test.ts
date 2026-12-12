import assert from 'node:assert/strict'
import { test } from 'node:test'
import { leaveText } from '../leaving'

test('the question before leaving mid-recording or live, in the system\'s language', () => {
  assert.equal(leaveText('zh-CN').leave, '离开')
  assert.equal(leaveText('zh-TW').leave, '離開')
  assert.equal(leaveText('zh-Hant-HK').leave, '離開')
  assert.equal(leaveText('ja').leave, '離れる')
  assert.equal(leaveText('en-US').leave, 'Leave')
  assert.equal(leaveText('fr-FR').stay, 'Stay', 'any other language: English')
  for (const locale of ['zh-CN', 'zh-TW', 'ja', 'en']) {
    const t = leaveText(locale)
    assert.ok(t.message && t.detail && t.leave && t.stay && t.leave !== t.stay, locale)
  }
})
