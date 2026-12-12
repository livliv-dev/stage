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

/** a tall stage's arranged cast: inside the width, heads inside the frame, no half-body's bottom edge (a straight
 *  cut) inside the frame, drawn back to front, at most three rows, and each face clear of the rows drawn over it */
const tall = (n: number) => {
  const people = Array.from({ length: n }, (_, i) => person('c' + i, i * 100)), s = stage(1080, 1920, [...people, ...people.map((c) => bubble(c.id))])
  const placed = cast(arrange(s))
  assert.equal(placed.length, n)
  for (const c of placed) {
    assert.ok(c.x >= 0 && c.x + c.w <= 1080, `${n}: ${c.id} inside the width`)
    assert.ok(c.y >= 1920 * 0.04, `${n}: ${c.id}'s head inside the frame`)
    assert.ok(c.y + c.h >= 1920, `${n}: ${c.id}'s bottom edge below the frame (${c.y + c.h})`)
    assert.ok(1920 - c.y >= c.h * 0.4 - 1, `${n}: ${c.id} shows 40 % of itself`)
  }
  // drawn back to front: a character listed later stands no higher than one listed before it
  for (let i = 1; i < placed.length; i++) assert.ok(placed[i].y + placed[i].h >= placed[i - 1].y + placed[i - 1].h, `${n}: back rows drawn first`)
  assert.ok(new Set(placed.map((c) => c.y + c.h)).size <= 3, `${n}: three rows at most`)
  // a face (the top quarter) is not under a character drawn after it that stands over its middle
  placed.forEach((c, i) => placed.slice(i + 1).forEach((o) => {
    if (c.x + c.w / 2 > o.x && c.x + c.w / 2 < o.x + o.w) assert.ok(c.y + c.h / 4 <= o.y, `${n}: ${c.id}'s face clear of ${o.id}`)
  }))
  return placed
}

test('a tall stage: rows of two, as large as fit, the back rows higher and drawn first', () => {
  for (const n of [1, 2, 3, 4, 5, 6, 7, 9, 12]) tall(n)
  const three = cast(arrange(stage(1080, 1920, [person('a', 0), person('b', 300), person('c', 600)])))
  assert.equal(new Set(three.map((c) => c.y + c.h)).size, 2, 'three: a row of two behind one')
})

test('9:16 with three and with fifteen: no half-body ends inside the frame, every face shows', () => {
  const three = tall(3)
  assert.equal(three.filter((c) => c.y + c.h === 1920).length, 2, 'three: the back two stand on the bottom edge')
  assert.ok(three.every((c) => c.h >= 1920 * 0.4), 'three: as large as before (a row of two fills the width)')
  const fifteen = tall(15)
  assert.deepEqual([...new Set(fifteen.map((c) => c.y + c.h))].length, 3, 'fifteen: three rows of five')
  assert.ok(fifteen.every((c) => c.w >= 1080 / 5), 'fifteen: each at least a fifth of the width')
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
