import { PRODUCT } from './core/product'
import { tr } from './i18n'
// Recording the whole stage: 录制 takes it down while it plays (tape.ts; the microphone too when asked, the conversation
// started with it when asked), 停止 makes the video (render.ts), kept here until it is saved or a new take starts.
// A take stops by itself at MAX_SECONDS, or where a sound being taken down fails (the video is made of what came
// before, and says so). Stopping a take that started the conversation stops that conversation too (not one started
// after it). A take whose video fails is kept, to make it again. A browser that can't make the video refuses to record.
import { useSyncExternalStore } from 'react'
import { conversation, talk } from './conversation'
import { registerRecording } from './sessions/recordingOutput'
import { renderTake, videoCodecs, type Made } from './render'
import { store } from './scene'
import { MAX_SECONDS, record, type Recorder, type Take } from './tape'
import { features } from './core/platform'
import { accountNow } from './livliv'

/** how long a take may run, and whether its video carries the LivLiv mark: on livliv.ai/stage the visitor's plan says
 *  (as the site's 录制: free 30 s with the mark, paid 5 min), elsewhere 10 minutes and no mark of Stage's own */
export const takeLimit = () => features.host === 'site' ? { seconds: Math.min(MAX_SECONDS, accountNow().recordSeconds), mark: accountNow().recordMark } : { seconds: MAX_SECONDS, mark: false }

export type RecPhase = 'idle' | 'starting' | 'recording' | 'making' | 'done' | 'error'
/** retry: the video failed and its take is kept, to make it again */
export type RecState = { phase: RecPhase; started: number; progress: number; made: Made | null; error: string; retry: boolean }

let state: RecState = { phase: 'idle', started: 0, progress: 0, made: null, error: '', retry: false }
const subs = new Set<() => void>()
const set = (p: Partial<RecState>) => { state = { ...state, ...p }; subs.forEach((f) => f()) }
export const useRecording = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => state)
export const recording = () => state
/** told each time the recording changes */
export const onRecording = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
// a take on is an output: the session is public while one is (sessions/recordingOutput.ts)
registerRecording({ on: () => ['starting', 'recording'].includes(state.phase), subscribe: onRecording })

let recorder: Recorder | null = null
let stopTalk: (() => void) | null = null
let limit = 0
let making: AbortController | null = null
let kept: Take | null = null
let marked = false  // this take's video gets the mark (decided when it started)

/** a file name from the stage's name and the time: 未命名舞台-20261103-1142 */
function fileName() {
  const d = new Date(), p = (n: number) => String(n).padStart(2, '0')
  const base = store.get().name.replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^-+|-+$/g, '') || PRODUCT.slug
  return `${base}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

async function make(take: Take) {
  kept = null
  set({ phase: 'making', progress: 0, retry: false })
  const ctl = making = new AbortController()
  try {
    const made = await renderTake(take, fileName(), (progress) => set({ progress }), ctl.signal, { mark: marked })
    set({ phase: 'done', made })
  } catch (e) {
    if (ctl.signal.aborted) set({ phase: 'idle' })
    else { kept = take; set({ phase: 'error', retry: true, error: tr("视频没有做出来：{0}", (e as Error).message) }) }
  } finally { making = null }
}

export const rec = {
  async start(o: { mic: boolean; talk: boolean }) {
    if (state.phase === 'recording' || state.phase === 'starting' || state.phase === 'making') return
    kept = null
    set({ phase: 'starting', made: null, error: '', progress: 0, retry: false })
    // the video is made after the take, by the scene's size as it starts (render.ts): a browser that can't make it
    // says so now, not after a take that could never become one
    const { width, height } = store.get()
    if (!(await videoCodecs(width, height).catch(() => null))) { set({ phase: 'error', error: tr("这台设备做不了 MP4 视频，没法录制。更新浏览器或系统后再试") }); return }
    try {
      recorder = await record(o.mic, (error) => set({ error: error?.message ?? '' }), () => void rec.stop())
    } catch (e) {
      set({ phase: 'error', error: o.mic ? tr("麦克风没有打开：{0}", (e as Error).message) : (e as Error).message })
      return
    }
    const most = takeLimit()
    marked = most.mark
    set({ phase: 'recording', started: performance.now() })
    limit = window.setTimeout(() => void rec.stop(), most.seconds * 1000)
    stopTalk = o.talk && !conversation().running ? talk.start() : null
  },

  async stop() {
    const r = recorder
    if (!r || state.phase !== 'recording') return
    recorder = null
    clearTimeout(limit)
    stopTalk?.(); stopTalk = null
    let take
    try { take = await r.stop() } catch (error) { set({ phase: 'error', error: (error as Error).message }); return }
    // a sound that failed ended the take: what came before it is kept, and the video says it stopped early
    const early = r.failure ? tr("录制提前停了：{0}", r.failure.message) : ''
    if (take.seconds < 0.5) { set(early ? { phase: 'error', error: early } : { phase: 'idle' }); return }
    if (early) set({ error: early })
    await make(take)
  },

  /** stops making the video (the take is dropped) */
  cancel() { making?.abort() },

  /** makes the video again from the take kept when it failed */
  async retry() { if (state.phase === 'error' && kept) { set({ error: '' }); await make(kept) } },

  /** the video into the downloads (or where the browser asks) */
  save() {
    const f = state.made?.file
    if (!f) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(f); a.download = f.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  },

  reset() { if (state.phase === 'done' || state.phase === 'error') { kept = null; set({ phase: 'idle', made: null, error: '', retry: false }) } },
}
