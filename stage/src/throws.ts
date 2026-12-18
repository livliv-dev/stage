// Audience throws: a viewer's cheer, subscription, gift or chat command (danmaku.ts) throws a small prop at a
// character, who reacts when hit: a move, an expression for a moment, a burst of stars. The editor decides every
// flight (throwPlan.ts aim: from where, at which point of the head, how long) and tells the output window
// (link.ts) and a recording (tape.ts), which draw the same flight; the hit's move and expression reach them in the
// character's pose, as every move does. Stop clears the air and the queue and pauses until resumed.
import { useSyncExternalStore } from 'react'
import { actors, faceOf } from './actors'
import { onAudienceEvent, onAudienceMessage, type AudienceEvent } from './danmaku'
import { tr } from './i18n'
import { isOutput, onMsg, outputOpen, post } from './link'
import { participants, store, type CharacterItem } from './scene'
import { WEIGHT } from './throwProps'
import { aim, flightAt, hitExpression, isCommand, lasts, paid, propsFor, readThrows, ThrowQueue, type Ask, type Flight } from './throwPlan'

/** the feature's name, everywhere it is shown: renaming it is this one line (and its translations) */
export const throwsName = () => tr('观众投喂')

type Live = { f: Flight; at: number }
const air = new Map<string, Live>()
const queue = new ThrowQueue()
let paused = false
let pump = 0
const anticipationTimers = new Set<number>()

function clearThrowTimers() {
  for (const t of anticipationTimers) clearTimeout(t)
  anticipationTimers.clear()
}

export type Note = { at: number; ok: boolean; text: string }
let note: Note | null = null
let view: { paused: boolean; waiting: number; note: Note | null } = { paused, waiting: 0, note }
const listeners = new Set<() => void>()
const flightListeners = new Set<() => void>()
const changed = () => { view = { paused, waiting: queue.waiting, note }; listeners.forEach((f) => f()) }
export const useThrows = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f) } }, () => view)
/** the props in the air changed (ThrowLayer.tsx draws them) */
export const onFlights = (f: () => void) => { flightListeners.add(f); return () => { flightListeners.delete(f) } }
const flew = () => flightListeners.forEach((f) => f())

/** the props in the air now, and how long since each was thrown */
export function inAir(now = performance.now()) {
  const list: { f: Flight; ms: number }[] = []
  for (const [id, l] of air) { const ms = now - l.at; if (ms >= lasts(l.f)) air.delete(id); else list.push({ f: l.f, ms }) }
  return list
}

// a recording takes down each flight and each clear (null) as it happens (tape.ts)
const recorders = new Set<(f: Flight | null, ago: number) => void>()
export function onThrown(f: (flight: Flight | null, ago: number) => void) {
  const now = performance.now()
  for (const l of air.values()) f(l.f, now - l.at)
  recorders.add(f)
  return () => { recorders.delete(f) }
}

export const throwSettings = () => readThrows(store.get().talk.throws)
/** the character a throw hits: `id` (the control API's), else the one chosen in the panel, else the first on the
 *  stage; null when it isn't there, visible, yours and loaded */
export function throwTarget(id?: string | null) {
  const cast = participants(store.get()).filter((c) => !c.remote && !c.hidden)
  const c = id ? cast.find((c) => c.id === id) : cast.find((c) => c.id === throwSettings().character) ?? cast[0]
  const actor = c && actors.get(c.id)
  return c && actor?.status === 'ready' ? { c, actor } : null
}

/** where on the stage a throw at `c` lands: the top of its head as last drawn (its centre is at the eyes; a prop
 *  there would cover the face), a little to either side; else about a quarter down its box */
function headOf(c: CharacterItem): [number, number] {
  const player = actors.get(c.id)?.player, head = player?.getAnchor('head'), crown = player?.getAnchor('crown') ?? head
  if (!head || !crown) { const face = faceOf(c); return [face.x, face.y] }
  const x = head.x + (crown.x - head.x) * 0.55 + (Math.random() - 0.5) * 0.3 * head.scale, y = head.y + (crown.y - head.y) * 0.55
  return [c.x + (c.mirror ? 1 - x : x) * c.w, c.y + y * c.h]
}

function say(ok: boolean, text: string) { note = { at: Date.now(), ok, text }; changed() }

export type Result = { ok: true; count: number } | { ok: false; why: 'off' | 'paused' | 'no-character' | 'none' | 'busy' | 'limit' }
/** an event, a command, a test or the button: how many it throws, and if the limits let them through, queued */
export function ask(a: Ask, user: string, opts: { test?: boolean; character?: string } = {}): Result {
  if (isOutput) return { ok: false, why: 'off' }
  const s = throwSettings()
  if (!s.on) return { ok: false, why: 'off' }
  if (paused) return { ok: false, why: 'paused' }
  if (!throwTarget(opts.character)) return { ok: false, why: 'no-character' }
  const count = propsFor(a, s)
  if (!count) return { ok: false, why: 'none' }
  const kind = paid(a) ? 'paid' : a.kind === 'command' && !opts.test ? 'command' : 'free'
  const offer = queue.offer(count, user, kind, s, performance.now(), inAir().length, opts.character ?? null)
  if (offer !== 'queued') return { ok: false, why: offer }
  if (!pump) pump = window.setInterval(tick, 40)
  tick()
  changed()
  return { ok: true, count }
}
function tick() {
  const s = throwSettings()
  if (paused || !s.on) { queue.clear(); stopPump(); changed(); return }
  const next = queue.next(performance.now(), inAir().length, s.most)
  if (next) { launch(s.props, next.character); changed() }
  if (!queue.waiting) stopPump()
}
function stopPump() { clearInterval(pump); pump = 0 }

function launch(props: Flight['prop'][], id: string | null) {
  const target = throwTarget(id)
  if (!target) return
  const { c } = target, scene = store.get()
  const prop = props[Math.floor(Math.random() * props.length)]
  const size = Math.round(Math.min(220, Math.max(40, c.h * 0.12)))
  const f = aim(Math.random, Math.random().toString(36).slice(2, 10), prop, headOf(c), size, scene.width, scene.height)
  air.set(f.id, { f, at: performance.now() })
  if (outputOpen()) post({ t: 'throw', flight: f, ago: 0 })
  recorders.forEach((r) => r(f, 0))
  flew()
  // Brief anticipation glance toward the incoming prop ~250 ms before impact (only for autonomous/mic characters), the
  // eyes back where they were 650 ms after it lands
  const glanceAt = Math.max(0, f.fly - 250)
  const glanceTimer = window.setTimeout(() => {
    anticipationTimers.delete(glanceTimer)
    if (!air.has(f.id)) return
    const actor = actors.get(c.id)
    if (!actor || actor.status !== 'ready' || actor.speaking) return
    if (actor.item.driver !== 'auto' && actor.item.driver !== 'mic') return
    const pos = flightAt(f, glanceAt)?.prop
    if (pos) actor.glance({ x: pos.x, y: pos.y }, (f.fly - glanceAt + 650) / 1000)
  }, glanceAt)
  anticipationTimers.add(glanceTimer)
  const hitTimer = window.setTimeout(() => { anticipationTimers.delete(hitTimer); hit(f, c.id) }, f.fly)
  anticipationTimers.add(hitTimer)
}

function hit(f: Flight, id: string) {
  if (!air.has(f.id)) return  // stopped in the air
  const actor = actors.get(id), s = throwSettings()
  if (!actor || actor.status !== 'ready') return
  if (s.action !== 'none') actor.act(s.action, WEIGHT[f.prop])
  const expression = actor.format !== 'png' && hitExpression(s.expression, actor.player.expressions.map((e) => e.id))
  if (expression) actor.flashExpression(expression, 1.5)
}

/** Stop: the air and the queue cleared, nothing thrown until resume() */
export function stopThrows() {
  paused = true
  queue.clear(); stopPump(); clearThrowTimers()
  clearAir()
  if (outputOpen()) post({ t: 'throws-clear' })
  recorders.forEach((r) => r(null, 0))
  say(true, tr('已暂停'))
}
export function resumeThrows() { paused = false; note = null; changed() }
export const throwsPaused = () => paused

function clearAir() { air.clear(); flew() }

/** the output window: what the editor threw (`ago` ms before it was sent) */
export function addFlight(f: Flight, ago: number) { air.set(f.id, { f, at: performance.now() - ago }); flew() }
export { clearAir as clearFlights }

const SAY: Record<Exclude<Result, { ok: true }>['why'], () => string> = {
  off: () => tr('{0}没有开', throwsName()),
  paused: () => tr('已暂停'),
  'no-character': () => tr('先添加角色'),
  none: () => tr('这一项没有开'),
  busy: () => tr('太多了，这条口令没有投喂'),
  limit: () => tr('这位观众还在冷却'),
}
/** the panel's 试一下 and 投喂一个, and the control API's throw: tried as a real one, its result shown */
export function tryThrow(a: Ask, character?: string, said = (count: number) => tr('已投喂 {0} 个', count)) {
  const r = ask(a, tr('测试观众'), { test: true, character })
  say(r.ok, r.ok ? said(r.count) : SAY[r.why]())
  return r
}

/** the editor: viewers' events and commands throw */
export function connectThrows() {
  if (isOutput) return () => {}
  const offEvent = onAudienceEvent((e: AudienceEvent) => {
    const a: Ask = e.kind === 'cheer' ? { kind: 'cheer', bits: e.bits } : e.kind === 'gift' ? { kind: 'gift', count: e.count } : { kind: 'sub' }
    if (e.from === 'test') tryThrow(a); else ask(a, e.user)
  })
  const offChat = onAudienceMessage((m) => {
    const s = throwSettings()
    if (s.on && s.command.on && isCommand(m.text, s.command.word)) { if (m.from === 'test') tryThrow({ kind: 'command' }); else ask({ kind: 'command' }, m.user) }
  })
  return () => { offEvent(); offChat(); queue.clear(); stopPump(); clearThrowTimers(); clearAir() }
}

if (isOutput) onMsg((m) => {
  if (m.t === 'throw') addFlight(m.flight as Flight, m.ago)
  else if (m.t === 'throws-clear') clearAir()
})
