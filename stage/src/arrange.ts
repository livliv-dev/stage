// Where the characters stand when they are arranged (自动排好角色, a new stage shape, a character added to a full stage),
// and whether a newly placed one stands over another. Pure: test/arrange.test.ts.
// The shapes it reads, not scene.ts's types (scene.ts uses this): a stage's size and items with a place, characters,
// and the bubbles that follow them
type Box = { id: string; kind: string; x: number; y: number; w: number; h: number }
type Figure = Box & { kind: 'character'; hidden?: boolean }
type Bubble = Box & { kind: 'subtitle'; of: string; size: number }
type Stage<I extends Box> = { width: number; height: number; items: readonly I[] }

const characters = <I extends Box>(s: Stage<I>) => s.items.filter((i): i is I & Figure => i.kind === 'character')

/** the characters spread across the stage for its shape, standing on the bottom edge, and each one's own subtitles
 *  over its head. Landscape: one row, left to right as they were; 78 % of the height for one or two, 72 % for three,
 *  62 % for more. Portrait: rows of two at most, as large as the frame takes; the back rows stand higher, a little
 *  smaller and drawn behind, each staggered against the row in front so its faces show; the front row has the one left
 *  over. Bubbles are no wider than the space between characters, so they don't cover each other */
export function arrange<I extends Box>(s: Stage<I>): I[] {
  const cs = characters(s).sort((a, b) => (a.x + a.w / 2) - (b.x + b.w / 2)), n = cs.length
  if (!n) return [...s.items]
  const W = s.width, H = s.height
  const placed = new Map<string, I & Figure>(), room = new Map<string, number>()
  // a tall stage draws its back rows first; a wide one keeps the order they are drawn in
  let drawn: (I & Figure)[] | null = null
  if (H > W) {
    const rows = Math.ceil(n / 2), front = n - 2 * (rows - 1), rise = 0.4, shrink = 0.85
    const aspect = Math.max(...cs.map((c) => c.w / c.h))
    // as tall as fits: the back row's head inside the frame, a row of two inside its width
    const h0 = Math.min(H * (n === 1 ? 0.62 : 0.55), H * 0.95 / ((rows - 1) * rise + shrink ** (rows - 1)), W * (n === 1 ? 0.95 : 0.62) / aspect)
    const row = (i: number) => i < front ? 0 : 1 + Math.floor((i - front) / 2)
    cs.forEach((c, i) => {
      const r = row(i), inRow = cs.filter((_, j) => row(j) === r), k = inRow.indexOf(c)
      const h = Math.round(h0 * shrink ** r), w = Math.round(h * c.w / c.h), spread = r % 2 ? 0.3 : 0.2
      const cx = inRow.length === 1 ? W / 2 : W / 2 + (k ? spread : -spread) * W
      placed.set(c.id, { ...c, w, h, x: Math.round(Math.min(Math.max(cx - w / 2, 0), W - w)), y: Math.round(H - r * rise * h0 - h) })
      room.set(c.id, inRow.length === 1 ? W : spread * 2 * W)
    })
    drawn = [...cs].sort((a, b) => row(cs.indexOf(b)) - row(cs.indexOf(a)))
  } else {
    const h = Math.round(H * (n <= 2 ? 0.78 : n === 3 ? 0.72 : 0.62)), step = W * 0.8 / n
    cs.forEach((c, i) => {
      const w = Math.round(h * c.w / c.h), cx = W / 2 + (i - (n - 1) / 2) * step
      placed.set(c.id, { ...c, w, h, x: Math.round(cx - w / 2), y: H - h }); room.set(c.id, n > 1 ? step : W)
    })
  }
  const fit = (i: I) => {
    if (i.kind !== 'subtitle') return i
    const b = i as I & Bubble, c = placed.get(b.of)
    if (!c) return i
    const size = Math.max(24, Math.min(48, Math.round(34 * c.h / (1080 * 0.78))))
    const bw = Math.round(Math.min(c.w * 1.1, room.get(c.id)! * 0.98, W * 0.9)), bh = Math.round(c.h * 0.2)
    return { ...b, w: bw, h: bh, size, x: Math.round(Math.min(Math.max(0, c.x + (c.w - bw) / 2), W - bw)), y: Math.round(Math.max(H * 0.05, c.y - bh * 0.4)) }
  }
  // a character's own subtitles right after it in the list (as the templates add them) go with it, so the layers stay
  // in pairs; others stay where they are
  const own = new Map<string, I[]>(), carried = new Set<I>()
  s.items.forEach((i, at) => {
    if (i.kind !== 'character') return
    const run: I[] = []
    for (const n of s.items.slice(at + 1)) { if (n.kind !== 'subtitle' || (n as I & Bubble).of !== i.id) break; run.push(n) }
    own.set(i.id, run); run.forEach((n) => carried.add(n))
  })
  // back rows drawn first: the characters (with their own subtitles) take the places in the list the characters had,
  // in drawing order
  let next = 0
  return s.items.flatMap((i) => {
    if (i.kind === 'character') { const c = drawn ? drawn[next++] : i; return [placed.get(c.id) ?? c, ...own.get(c.id)!.map(fit)] }
    return carried.has(i) ? [] : [fit(i)]
  })
}

/** whether a character just placed would stand over another one: more than a third of either's width covered */
export function crowded<I extends Box>(s: Stage<I>, c: Figure) {
  return characters(s).some((o) => o.id !== c.id && !o.hidden && Math.min(c.x + c.w, o.x + o.w) - Math.max(c.x, o.x) > Math.min(c.w, o.w) / 3)
}
