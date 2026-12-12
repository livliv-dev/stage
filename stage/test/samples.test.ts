// The featured characters in the interface's language: their words in English and Japanese (Chinese as they are), their
// tags so a search finds them, and nothing written for the maintainers among them.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setLocale } from '../src/i18n'
import { cardOf, SAMPLES, tagsOf, wordsOf } from '../src/samples'

const CJK = /[㐀-鿿]/
test('every featured character has its words in English and Japanese, line for line', () => {
  for (const s of SAMPLES) for (const l of ['en', 'ja'] as const) {
    const w = s[l]
    assert.ok(w && w.tagline && w.persona && w.style, `${s.id} ${l}`)
    assert.equal(w.lines.length, s.lines.length, `${s.id} ${l}: as many lines`)
    if (l === 'en') assert.doesNotMatch(`${w.tagline} ${w.persona} ${w.style} ${w.lines.join(' ')}`, CJK, `${s.id}: no Chinese in English`)
    assert.ok(w.persona.includes(s.name), `${s.id} ${l}: called by its name`)
  }
})

test('the interface\'s language picks the words and the tags; the voice keeps reading the Chinese tags', () => {
  const mira = SAMPLES.find((s) => s.id === 'v03')!
  setLocale('en'); assert.equal(wordsOf(mira).tagline, 'VTuber · Idol'); assert.deepEqual(tagsOf(mira), ['VTuber', 'girl'])
  assert.equal(cardOf(mira).gender, 'f'); assert.equal(cardOf(mira).persona, mira.en!.persona)
  setLocale('ja'); assert.equal(cardOf(mira).tagline, mira.ja!.tagline)
  setLocale('zh-Hant'); assert.equal(wordsOf(mira).persona, mira.persona, 'Chinese as written'); assert.deepEqual(tagsOf(mira), mira.tags)
  setLocale('zh-Hans')
})

test('no tooltip is a note to the maintainers', () => {
  for (const s of SAMPLES) for (const t of [s.tagline, s.en?.tagline, s.ja?.tagline]) assert.doesNotMatch(t ?? '', /重画|侧身|redraw|TODO/i, s.id)
})
