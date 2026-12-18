// Audience throws (throws.ts), the parts with no page in them: the settings a stage keeps (talk.throws), how many
// props a cheer, subscription, gift or chat command is worth, the limits that keep a stream from being buried, and a
// prop's path through the air. The editor, the output window and the video all draw a prop from flightAt and
// paintFlights, so it lands in the same place in all three.

export const PROP_IDS = ['pillow', 'paper', 'ball', 'star', 'heart'] as const
export type PropId = (typeof PROP_IDS)[number]
export const HIT_ACTIONS = ['flinch', 'tilt', 'shake', 'hop', 'nod', 'none'] as const
export type HitAction = (typeof HIT_ACTIONS)[number]

export type ThrowSettings = {
  on: boolean
  /** who is hit: a character's id; none, or one no longer on the stage: the first one there */
  character: string | null
  props: PropId[]
  /** every `bits` Bits cheered throws `count` */
  cheer: { on: boolean; bits: number; count: number }
  /** a subscription, new or renewed */
  sub: { on: boolean; count: number }
  /** per subscription given (a bundle of 5: 5 × count, at most 10) */
  gift: { on: boolean; count: number }
  /** a chat line that is just `word` (any case) */
  command: { on: boolean; word: string; count: number }
  action: HitAction
  /** shown for a moment when hit; null: the face stays as it is */
  expression: string | null
  /** props in the air at once */
  most: number
  /** seconds before one viewer's command throws again */
  perViewer: number
}

export const THROWS: ThrowSettings = {
  on: false, character: null, props: ['pillow', 'paper', 'star'],
  cheer: { on: true, bits: 100, count: 1 }, sub: { on: true, count: 1 }, gift: { on: true, count: 1 },
  command: { on: false, word: '!feed', count: 1 },
  action: 'flinch', expression: 'surprised', most: 8, perViewer: 30,
}
/** what one event throws at most; more is merged into fewer, never dropped */
export const VOLLEY = 10
/** chat commands in all: this many in COMMAND_WINDOW ms */
export const COMMANDS = 6
export const COMMAND_WINDOW = 10_000

const whole = (v: unknown, lo: number, hi: number, fallback: number) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : fallback
const flag = (v: unknown, fallback: boolean) => typeof v === 'boolean' ? v : fallback
const rec = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}

/** talk.throws as saved, or from a later version: what can't be read takes its default, so a stage always opens */
export function readThrows(value: unknown): ThrowSettings {
  const v = rec(value), d = THROWS
  const cheer = rec(v.cheer), sub = rec(v.sub), gift = rec(v.gift), command = rec(v.command)
  const props = Array.isArray(v.props) ? PROP_IDS.filter((id) => (v.props as unknown[]).includes(id)) : d.props
  const word = typeof command.word === 'string' ? command.word.trim().replace(/\s+/g, ' ').slice(0, 40) : ''
  const id = (x: unknown) => typeof x === 'string' && x.length > 0 && x.length <= 160 ? x : null
  return {
    on: flag(v.on, d.on), character: id(v.character), props: props.length ? props : d.props,
    cheer: { on: flag(cheer.on, d.cheer.on), bits: whole(cheer.bits, 1, 100_000, d.cheer.bits), count: whole(cheer.count, 1, VOLLEY, d.cheer.count) },
    sub: { on: flag(sub.on, d.sub.on), count: whole(sub.count, 1, VOLLEY, d.sub.count) },
    gift: { on: flag(gift.on, d.gift.on), count: whole(gift.count, 1, VOLLEY, d.gift.count) },
    command: { on: flag(command.on, d.command.on), word: word || d.command.word, count: whole(command.count, 1, VOLLEY, d.command.count) },
    action: HIT_ACTIONS.find((a) => a === v.action) ?? d.action,
    expression: v.expression === null ? null : id(v.expression) ?? d.expression,
    most: whole(v.most, 1, 20, d.most), perViewer: whole(v.perViewer, 0, 600, d.perViewer),
  }
}

/** the expression a hit shows on a character with these: the one chosen, or if it has none of that name, the
 *  nearest a hit would show; null: none (the face stays as it is) */
export function hitExpression(choice: string | null, ids: readonly string[]) {
  if (choice === null) return null
  return [choice, 'surprised', 'shy', 'angry', 'sad'].find((id) => ids.includes(id)) ?? null
}

export type Ask = { kind: 'cheer'; bits: number } | { kind: 'sub' } | { kind: 'gift'; count: number } | { kind: 'command' } | { kind: 'manual' }
export const paid = (a: Ask) => a.kind === 'cheer' || a.kind === 'sub' || a.kind === 'gift'

/** how many props an event throws: 0 when its kind is off, or a cheer under the Bits it takes */
export function propsFor(a: Ask, s: ThrowSettings) {
  if (a.kind === 'cheer') return s.cheer.on ? Math.min(VOLLEY, Math.floor(a.bits / s.cheer.bits) * s.cheer.count) : 0
  if (a.kind === 'sub') return s.sub.on ? s.sub.count : 0
  if (a.kind === 'gift') return s.gift.on ? Math.min(VOLLEY, a.count * s.gift.count) : 0
  if (a.kind === 'command') return s.command.on ? s.command.count : 0
  return 1
}

/** is this chat line the command: the word alone, or first, in any case */
export const isCommand = (text: string, word: string) => {
  const t = text.trim().toLowerCase(), w = word.toLowerCase()
  return t === w || t.startsWith(w + ' ')
}

export type Offer = 'queued' | 'busy' | 'limit'
/** The props waiting to be thrown. Paid ones always wait their turn (past 30 waiting, the oldest two become one
 *  volley of at most 10, so a flood is late, not lost); a command is let through only when nothing waits, the air has
 *  room, COMMANDS in COMMAND_WINDOW in all and one per viewer per perViewer s. One prop leaves every GAP ms */
export class ThrowQueue {
  static readonly GAP = 120
  volleys: { left: number; user: string; character: string | null }[] = []
  private commands: number[] = []
  private viewers = new Map<string, number>()
  private last = -Infinity

  offer(count: number, user: string, kind: 'paid' | 'command' | 'free', s: ThrowSettings, now: number, inAir: number, character: string | null = null): Offer {
    if (kind === 'command') {
      if (this.volleys.length || inAir >= s.most) return 'busy'
      this.commands = this.commands.filter((t) => now - t < COMMAND_WINDOW)
      const key = user.toLowerCase(), seen = this.viewers.get(key)
      if (seen !== undefined && now - seen < s.perViewer * 1000) return 'limit'
      if (this.commands.length >= COMMANDS) return 'busy'
      this.commands.push(now); this.viewers.set(key, now)
      for (const [k, t] of this.viewers) if (now - t >= 600_000) this.viewers.delete(k)
    }
    this.volleys.push({ left: Math.min(VOLLEY, count), user, character })
    while (this.volleys.length > 30) {
      const [a, b] = this.volleys
      this.volleys.splice(0, 2, { ...a, left: Math.min(VOLLEY, a.left + b.left) })
    }
    return 'queued'
  }
  /** one prop to throw now (who threw it, at whom), if one waits and the air has room */
  next(now: number, inAir: number, most: number) {
    const v = this.volleys[0]
    if (!v || inAir >= most || now - this.last < ThrowQueue.GAP) return null
    this.last = now
    if (--v.left <= 0) this.volleys.shift()
    return { user: v.user, character: v.character }
  }
  get waiting() { return this.volleys.reduce((n, v) => n + v.left, 0) }
  clear() { this.volleys = [] }
}

export type Flight = {
  id: string; prop: PropId
  /** stage pixels: where it comes in, where it hits */
  from: [number, number]; to: [number, number]
  /** ms in the air before the hit */
  fly: number
  /** its width and height on the stage */
  size: number
  /** turns in the air; the sign is the way it spins */
  spin: number
  /** the way it bounces off: -1 left, 1 right */
  away: -1 | 1
  /** where the first star of the burst goes (radians) */
  burst: number
}
/** ms from the hit until the prop and its stars are gone */
export const AFTER = 900
export const lasts = (f: Flight) => f.fly + AFTER

/** a flight at `to` (stage pixels) on a W×H stage: in from the side further from it, at a height drawn from `rnd` */
export function aim(rnd: () => number, id: string, prop: PropId, to: [number, number], size: number, W: number, H: number): Flight {
  const side: -1 | 1 = to[0] < W * 0.3 ? 1 : to[0] > W * 0.7 ? -1 : rnd() < 0.5 ? -1 : 1
  const from: [number, number] = [side < 0 ? -size : W + size, Math.round(H * (0.45 + 0.4 * rnd()))]
  const distance = Math.hypot(to[0] - from[0], to[1] - from[1])
  return { id, prop, from, to, size, fly: Math.round(Math.min(1100, Math.max(500, 380 + distance * 0.45))),
    spin: (0.6 + rnd() * 0.9) * (side < 0 ? 1 : -1), away: side, burst: rnd() * Math.PI * 2 }
}

export type Drawn = { x: number; y: number; rotation: number; alpha: number }
export type Star = Drawn & { r: number }
/** a flight `ms` after it was thrown: the prop (null once it has faded), the stars of the hit; null before or after */
export function flightAt(f: Flight, ms: number): { prop: Drawn | null; stars: Star[] } | null {
  if (ms < 0 || ms >= lasts(f)) return null
  const [x0, y0] = f.from, [x1, y1] = f.to
  if (ms <= f.fly) {
    const u = ms / f.fly, arc = Math.max(80, Math.hypot(x1 - x0, y1 - y0) * 0.35)
    return { prop: { x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u - arc * 4 * u * (1 - u), rotation: f.spin * Math.PI * 2 * u, alpha: 1 }, stars: [] }
  }
  const s = (ms - f.fly) / 1000, size = f.size
  const alpha = Math.min(1, Math.max(0, 1 - (s - 0.35) / 0.45))
  const prop = alpha > 0 ? { x: x1 + f.away * size * 2.2 * s, y: y1 - size * 3.2 * s + size * 7 * s * s, rotation: f.spin * Math.PI * 2 + f.away * 6 * s, alpha } : null
  const e = s / 0.55, stars: Star[] = []
  if (e < 1) {
    const out = 1 - (1 - e) * (1 - e)
    for (let i = 0; i < 5; i++) {
      const a = f.burst + i * Math.PI * 2 / 5, d = size * (0.35 + 0.9 * out)
      stars.push({ x: x1 + Math.cos(a) * d, y: y1 + Math.sin(a) * d - size * 0.3 * out, r: size * 0.15 * (1 - 0.4 * e), rotation: a + e * 2, alpha: 1 - e * e })
    }
  }
  return { prop, stars }
}

type Painter = Pick<CanvasRenderingContext2D, 'save' | 'restore' | 'translate' | 'rotate' | 'drawImage' | 'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'fill' | 'stroke'> & {
  globalAlpha: number; fillStyle: unknown; strokeStyle: unknown; lineWidth: number; lineJoin: CanvasLineJoin
}
/** the props in the air and their stars, in stage pixels */
export function paintFlights(g: Painter, list: { f: Flight; ms: number }[], images: ReadonlyMap<PropId, CanvasImageSource>) {
  for (const { f, ms } of list) {
    const at = flightAt(f, ms), image = images.get(f.prop)
    if (!at) continue
    for (const s of at.stars) {
      g.save(); g.globalAlpha = s.alpha; g.translate(s.x, s.y); g.rotate(s.rotation)
      g.beginPath()
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? s.r * 0.45 : s.r; if (i) g.lineTo(Math.cos(a) * d, Math.sin(a) * d); else g.moveTo(Math.cos(a) * d, Math.sin(a) * d) }
      g.closePath(); g.fillStyle = '#ffd447'; g.fill(); g.lineJoin = 'round'; g.lineWidth = Math.max(1, s.r * 0.16); g.strokeStyle = '#6b4a1f'; g.stroke()
      g.restore()
    }
    if (at.prop && image) {
      const p = at.prop
      g.save(); g.globalAlpha = p.alpha; g.translate(p.x, p.y); g.rotate(p.rotation)
      g.drawImage(image, -f.size / 2, -f.size / 2, f.size, f.size)
      g.restore()
    }
  }
}

/** a recording's throws (tape.ts take.throws, null: all cleared) at `t` s of the video */
export function flightsAt(log: { t: number; f: Flight | null }[], t: number) {
  let cleared = -Infinity
  for (const e of log) if (!e.f && e.t <= t) cleared = Math.max(cleared, e.t)
  const list: { f: Flight; ms: number }[] = []
  for (const e of log) if (e.f && e.t >= cleared && e.t <= t) { const ms = (t - e.t) * 1000; if (ms < lasts(e.f)) list.push({ f: e.f, ms }) }
  return list
}
