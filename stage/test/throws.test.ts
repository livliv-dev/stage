import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aim, AFTER, COMMANDS, flightAt, flightsAt, hitExpression, isCommand, propsFor, readThrows, THROWS, ThrowQueue, VOLLEY } from '../src/throwPlan'

test('settings: what a stage saved is read back; what cannot be read takes its default, so the stage still opens', () => {
  assert.deepEqual(readThrows(undefined), THROWS)
  assert.deepEqual(readThrows('nonsense'), THROWS)
  const s = readThrows({ on: true, character: 'c1', props: ['heart', 'brick', 'ball'], cheer: { on: false, bits: 500, count: 3 }, command: { on: true, word: '  !bonk   now ', count: 99 }, action: 'hop', expression: null, most: 0, perViewer: 5 })
  assert.equal(s.on, true); assert.equal(s.character, 'c1')
  assert.deepEqual(s.props, ['ball', 'heart'], 'unknown props dropped, in the panel\'s order')
  assert.deepEqual(s.cheer, { on: false, bits: 500, count: 3 })
  assert.deepEqual(s.command, { on: true, word: '!bonk now', count: THROWS.command.count })
  assert.equal(s.action, 'hop'); assert.equal(s.expression, null, 'null: the face stays as it is')
  assert.equal(THROWS.action, 'flinch')
  assert.equal(readThrows({ action: 'tilt' }).action, 'tilt', 'saved tilt stays valid')
  assert.equal(readThrows({ action: 'flinch' }).action, 'flinch')
  assert.equal(s.most, THROWS.most); assert.equal(s.perViewer, 5)
  assert.deepEqual(readThrows({ props: [] }).props, THROWS.props, 'never nothing to throw')
  assert.equal(readThrows({ command: { word: '   ' } }).command.word, THROWS.command.word)
})

test('what an event throws: Bits per step, subs, gifts per sub; never more than a volley; nothing when its row is off', () => {
  const s = readThrows({ on: true, cheer: { on: true, bits: 100, count: 2 }, gift: { on: true, count: 3 } })
  assert.equal(propsFor({ kind: 'cheer', bits: 99 }, s), 0)
  assert.equal(propsFor({ kind: 'cheer', bits: 250 }, s), 4)
  assert.equal(propsFor({ kind: 'cheer', bits: 100_000 }, s), VOLLEY)
  assert.equal(propsFor({ kind: 'sub' }, s), 1)
  assert.equal(propsFor({ kind: 'gift', count: 2 }, s), 6)
  assert.equal(propsFor({ kind: 'gift', count: 50 }, s), VOLLEY, 'a bundle of 50 is one volley of 10')
  assert.equal(propsFor({ kind: 'command' }, s), 0, 'commands start off')
  assert.equal(propsFor({ kind: 'sub' }, readThrows({ sub: { on: false } })), 0)
  assert.equal(propsFor({ kind: 'manual' }, s), 1)
})

test('the hit\'s expression: the one chosen, else the nearest the character has, else none; none chosen stays none', () => {
  assert.equal(hitExpression('surprised', ['smile', 'surprised', 'shy']), 'surprised')
  assert.equal(hitExpression('surprised', ['smile', 'shy', 'angry', 'sad']), 'shy', 'Nana has no surprised')
  assert.equal(hitExpression('wink', ['smile']), null)
  assert.equal(hitExpression(null, ['surprised']), null)
})

test('a command is the word alone or first, in any case', () => {
  for (const text of ['!throw', ' !THROW ', '!throw at her']) assert.ok(isCommand(text, '!throw'), text)
  for (const text of ['!throwing', 'please !throw', '']) assert.ok(!isCommand(text, '!throw'), text)
})

test('the queue: paid props always wait their turn, a flood is merged, not dropped; one prop leaves every gap, the air has room', () => {
  const s = readThrows({ on: true }), q = new ThrowQueue()
  for (let i = 0; i < 40; i++) assert.equal(q.offer(10, 'v' + i, 'paid', s, 0, 99), 'queued', 'paid: queued even with the air full')
  assert.ok(q.volleys.length <= 30)
  assert.ok(q.waiting >= 30 * 1 && q.waiting <= 400)
  assert.equal(q.next(1000, s.most, s.most), null, 'the air is full')
  assert.deepEqual(q.next(1000, 0, s.most), { user: q.volleys[0].user, character: null })
  assert.equal(q.next(1000 + ThrowQueue.GAP - 1, 0, s.most), null, 'too soon after the last')
  assert.ok(q.next(1000 + ThrowQueue.GAP, 0, s.most))
  q.clear(); assert.equal(q.waiting, 0)
})

test('commands: dropped (not queued) while props wait or the air is full; COMMANDS per window in all, one per viewer per perViewer s', () => {
  const s = readThrows({ on: true, command: { on: true }, perViewer: 30 })
  let q = new ThrowQueue()
  q.offer(1, 'payer', 'paid', s, 0, 0)
  assert.equal(q.offer(1, 'a', 'command', s, 0, 0), 'busy', 'a paid volley waits')
  assert.equal(new ThrowQueue().offer(1, 'a', 'command', s, 0, s.most), 'busy', 'the air is full')
  q = new ThrowQueue()
  assert.equal(q.offer(1, 'Ana', 'command', s, 0, 0), 'queued')
  q.clear()
  assert.equal(q.offer(1, 'ana', 'command', s, 29_999, 0), 'limit', 'the same viewer, any case, within 30 s')
  assert.equal(q.offer(1, 'ana', 'command', s, 30_000, 0), 'queued')
  q = new ThrowQueue()
  for (let i = 0; i < COMMANDS; i++) { assert.equal(q.offer(1, 'u' + i, 'command', s, i, 0), 'queued'); q.clear() }
  assert.equal(q.offer(1, 'late', 'command', s, 9_000, 0), 'busy', `at most ${COMMANDS} in 10 s`)
  assert.equal(q.offer(1, 'late', 'command', s, 10_001, 0), 'queued')
  assert.equal(new ThrowQueue().offer(1, 'x', 'free', s, 0, s.most), 'queued', 'a test or the button is queued like a paid one')
})

test('a flight: in from the far side, hits the head at `fly`, bounces off with a burst of stars, gone after AFTER ms', () => {
  let n = 0
  const rnd = () => [0.9, 0.5, 0.5, 0.25][n++ % 4]
  const f = aim(rnd, 'f1', 'pillow', [300, 200], 100, 1920, 1080)
  assert.equal(f.from[0], 1920 + 100, 'a target on the left: in from the right')
  assert.equal(aim(rnd, 'f2', 'ball', [1700, 200], 100, 1920, 1080).from[0], -100)
  assert.ok(f.fly >= 500 && f.fly <= 1100)
  assert.equal(flightAt(f, -1), null)
  const start = flightAt(f, 0)!.prop!, mid = flightAt(f, f.fly / 2)!.prop!, hit = flightAt(f, f.fly)!
  assert.deepEqual([Math.round(start.x), Math.round(start.y)], f.from)
  assert.ok(mid.y < Math.min(f.from[1], f.to[1]), 'an arc, above both ends')
  assert.deepEqual([Math.round(hit.prop!.x), Math.round(hit.prop!.y)], f.to)
  const after = flightAt(f, f.fly + 200)!
  assert.equal(after.stars.length, 5)
  assert.equal(Math.sign(after.prop!.x - f.to[0]), f.away, 'bounces back the way it came')
  assert.equal(flightAt(f, f.fly + AFTER), null)
  assert.deepEqual(flightAt(f, 321), flightAt({ ...f }, 321), 'the same flight is drawn the same anywhere')
})

test('a recording\'s throws at a time of the video: those in the air, none thrown before the last clear', () => {
  const f = aim(() => 0.5, 'a', 'star', [960, 300], 100, 1920, 1080), g = { ...f, id: 'b' }
  const log = [{ t: 1, f }, { t: 2, f: null }, { t: 2.5, f: g }]
  assert.deepEqual(flightsAt(log, 0.5), [])
  assert.deepEqual(flightsAt(log, 1.2).map((e) => [e.f.id, Math.round(e.ms)]), [['a', 200]])
  assert.deepEqual(flightsAt(log, 2.1), [], 'cleared at 2 s')
  assert.deepEqual(flightsAt(log, 2.6).map((e) => e.f.id), ['b'])
  assert.deepEqual(flightsAt(log, 2.5 + (g.fly + AFTER) / 1000), [], 'over')
})
