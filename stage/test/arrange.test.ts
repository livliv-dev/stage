// Where arranged characters stand: one row on a wide stage, rows on a tall one with the back drawn first; a character
// placed over another is crowded.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arrange, crowded } from '../src/arrange'
import type { CharacterItem, Item, Scene } from '../src/scene'

const person = (id: string, x: number): CharacterItem => ({ id, kind: 'character', name: id, x, y: 0, w: 200, h: 300 } as unknown as CharacterItem)
const bubble = (of: string): Item => ({ id: 'b-' + of, kind: 'subtitle', of, style: 'bubble', size: 34, x: 0, y: 0, w: 10, h: 10 } as unknown as Item)
const stage = (width: number, height: number, items: Item[]): Scene => ({ width, height, items } as unknown as Scene)
const cast = (items: Item[]) => items.filter((i): i is CharacterItem => i.kind === 'character')

test('a tall stage: rows of two, as large as fit, the back rows higher and drawn first', () => {
  for (const n of [1, 2, 3, 4, 5, 6, 9]) {
    const people = Array.from({ length: n }, (_, i) => person('c' + i, i * 100)), s = stage(1080, 1920, [...people, ...people.map((c) => bubble(c.id))])
    const placed = cast(arrange(s))
    assert.equal(placed.length, n)
    for (const c of placed) {
      assert.ok(c.x >= 0 && c.x + c.w <= 1080, `${n}: ${c.id} inside the width`)
      assert.ok(c.y >= 1920 * 0.04, `${n}: ${c.id}'s head inside the frame`)
      assert.ok(c.y + c.h <= 1920, `${n}: ${c.id} above the bottom edge`)
    }
    // the cast takes more than the bottom 40 % of the frame
    assert.ok(Math.min(...placed.map((c) => c.y)) < 1920 * 0.5, `${n}: uses the height`)
    // drawn back to front: a character listed later stands no higher than one listed before it
    for (let i = 1; i < placed.length; i++) assert.ok(placed[i].y + placed[i].h >= placed[i - 1].y + placed[i - 1].h, `${n}: back rows drawn first`)
  }
  const three = cast(arrange(stage(1080, 1920, [person('a', 0), person('b', 300), person('c', 600)])))
  assert.equal(new Set(three.map((c) => c.y + c.h)).size, 2, 'three: a row of two behind one')
})

test('a tall stage keeps each character\'s own subtitles right after it in the list; others stay where they were', () => {
  const people = [person('a', 0), person('b', 300), person('c', 600)], top = bubble('all')
  const items = [people[0], bubble('a'), people[1], bubble('b'), people[2], bubble('c'), top]
  const ids = arrange(stage(1080, 1920, items)).map((i) => i.id)
  assert.equal(ids.length, items.length)
  assert.deepEqual(ids.filter((id) => !id.startsWith('b-')), cast(arrange(stage(1080, 1920, items))).map((c) => c.id))
  for (const p of people) assert.equal(ids[ids.indexOf(p.id) + 1], 'b-' + p.id, `${p.id}'s subtitles right after it`)
  assert.equal(ids.at(-1), 'b-all', 'a subtitle of no one character stays on top')
  assert.notDeepEqual(ids.filter((id) => !id.startsWith('b-')), ['a', 'b', 'c'], 'the back row is drawn first (the order changed)')
})

test('a wide stage keeps one row, in the order the characters are drawn', () => {
  const people = [person('b', 600), person('a', 0), person('c', 300)], placed = cast(arrange(stage(1920, 1080, people)))
  assert.deepEqual(placed.map((c) => c.id), ['b', 'a', 'c'], 'drawing order kept')
  assert.ok(placed.every((c) => c.y + c.h === 1080), 'standing on the bottom edge')
  const byX = [...placed].sort((p, q) => p.x - q.x).map((c) => c.id)
  assert.deepEqual(byX, ['a', 'c', 'b'], 'left to right as they were')
})

test('a character placed over another is crowded; one beside it is not', () => {
  const s = stage(1920, 1080, [person('a', 100), person('b', 900)])
  assert.equal(crowded(s, person('new', 1500)), false)
  assert.equal(crowded(s, person('new', 950)), true)
  assert.equal(crowded(s, person('new', 260)), false, 'a fifth of a width overlapping is fine')
})
