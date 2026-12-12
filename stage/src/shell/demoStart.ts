// The demo: the three sample characters' prepared conversation in their recorded voices, which needs no model, key or
// voice. Started from the start page, the model card, Space on the site, and the phone page. While its three load, a
// small card over the stage says how many are drawn, or why it didn't start (Overlays.tsx DemoLoading): the start page
// that started it is gone by then, as the stage is no longer empty.
import { useSyncExternalStore } from 'react'
import { tr } from '../i18n'
import { actors, onActors } from '../actors'
import { playDemo } from '../brain'
import { talk } from '../conversation'
import { demoFor } from '../demo'
import { cancel as pttCancel } from '../ptt'
import { characters, store } from '../scene'
import { buildTemplate } from '../templates'
import { controlSettings } from '../workflow'

/** the demo's load, for its card: how many of its three are drawn, or why it didn't start */
export type DemoLoad = { phase: 'idle' } | { phase: 'loading'; ready: number; of: number } | { phase: 'failed'; error: string }
let load: DemoLoad = { phase: 'idle' }
const loadSubs = new Set<() => void>()
const setLoad = (next: DemoLoad) => { load = next; loadSubs.forEach((f) => f()) }
export const useDemoLoad = () => useSyncExternalStore((f) => { loadSubs.add(f); return () => { loadSubs.delete(f) } }, () => load)
export const closeDemoLoad = () => setLoad({ phase: 'idle' })

/** the card's 重试: the characters that failed load again, then the demo waits for them as before */
export function retryDemo() {
  for (const item of characters(store.get())) { const a = actors.get(item.id); if (a?.status === 'error') a.reload() }
  void beginDemo().catch(() => {})
}

/** the demo's three left the stage while it waited (another template, removed): it doesn't start, and says nothing */
class Replaced extends Error {}

/** the demo's three on the stage (as they stand in it), unless they already are */
let building: Promise<void> | null = null
export function ensureTrio() {
  const current = characters(store.get()).filter((item) => !item.hidden)
  if (current.length === 3 && !current.some((item) => item.remote) && demoFor(current)?.script.template === 'trio') return Promise.resolve()
  return building ??= buildTemplate('trio').then((next) => {
    next.name = tr('三人聊天演示')
    pttCancel(); talk.detach(); store.replace(next); store.select(characters(next)[0]?.id ?? null)
  }).finally(() => { building = null })
}

/** waits for the demo's characters to be drawn, saying how many are (progress); a character that can't load, or a
 *  load slower than three minutes, stops the demo with a message, so it never plays over 载入中 */
function drawn(ids: string[], progress?: (ready: number, of: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => { off(); reject(new Error(tr('角色载入太慢，演示没有开始。请再试一次'))) }, 180_000)
    const check = () => {
      const here = new Set(characters(store.get()).map((item) => item.id))
      if (ids.some((id) => !here.has(id))) { off(); clearTimeout(timer); reject(new Replaced()); return }
      const states = ids.map((id) => actors.get(id)?.status)
      progress?.(states.filter((s) => s === 'ready').length, ids.length)
      if (states.includes('error')) { off(); clearTimeout(timer); reject(new Error(tr('有角色没能载入，演示没有开始'))) }
      else if (states.every((s) => s === 'ready')) { off(); clearTimeout(timer); resolve() }
    }
    const offActors = onActors(check), offScene = store.subscribe(check), off = () => { offActors(); offScene() }
    check()
  })
}

export async function beginDemo(done?: () => void) {
  setLoad({ phase: 'loading', ready: 0, of: 3 })
  try { await loadDemo() } catch (e) {
    if (e instanceof Replaced) { setLoad({ phase: 'idle' }); return }
    setLoad({ phase: 'failed', error: (e as Error).message })
    // the card speaks of the stage as it failed: once its characters change (another template, one added or removed)
    // it goes, and its 重试 can't put the trio back over a scene made since
    const cast = (scene = store.get()) => characters(scene).map((item) => item.id).join(' '), failedOn = cast()
    const off = store.subscribe(() => {
      if (load.phase !== 'failed') off()
      else if (cast() !== failedOn) { off(); setLoad({ phase: 'idle' }) }
    })
    throw e
  }
  setLoad({ phase: 'idle' })
  pttCancel(); talk.detach(); playDemo(true); done?.(); talk.start()
}

async function loadDemo() {
  await ensureTrio()
  const demo = demoFor(characters(store.get()))!
  const cast = new Map(Object.values(demo.who).map((item) => [item.id, { ...item,
    y: item.y === store.get().height - item.h ? item.y + Math.round(store.get().height * 0.022) : item.y }])), captionSize = 32
  store.set({ topic: demo.script.topic, items: store.get().items.map((item) => {
    if (item.kind === 'subtitle') {
      const speaker = cast.get(item.of)
      return { ...item, showName: true, typewriter: false, linger: .8, size: captionSize,
        y: item.style === 'bubble' && speaker ? Math.max(0, speaker.y - item.h - captionSize) : item.y }
    }
    return item.kind === 'character' && cast.has(item.id) ? { ...item, ...controlSettings('ai'), muted: false,
      y: cast.get(item.id)!.y } : item
  }) }); store.select(null)
  await drawn([...cast.keys()], (ready, of) => setLoad({ phase: 'loading', ready, of }))
}

