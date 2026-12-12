// livliv.ai/stage's free trial (the site's /api/stage/trial: livemaker's companion/stage_trial.py). Signed out, after
// the demo, the same characters go on with a real model and real voices: about 30 lines a visitor, and what you type
// is a viewer's message they answer. It is the demo going on: the brain stays the demo's (free, nothing saved, no
// memory, no points), and while the trial is on its lines come from the site instead of the script. Turnstile asks
// once that a person is there; the site keeps the count, writes the prompt and signs every line it gives, so the
// history sent back to it is only its own. Only on the demo's stage (its two scenes, their characters), on a computer.
import { useSyncExternalStore } from 'react'
import { onBrain, loadBrainConfig, playDemo } from './brain'
import type { Engine, TurnRequest, Utterance } from './brains/engines/types'
import { once } from './brains/engines/types'
import { asEmotion, asMove, type Line } from './core/lines'
import { features } from './core/platform'
import { demoFor } from './demo'
import { closeGuestGate } from './GuestGate'
import { getLocale, tr } from './i18n'
import { accountKnown, accountNow, onAccount } from './livliv'
import type { CharacterItem } from './scene'

const API = '/api/stage/trial'
/** what the site says of the trial: open or why not, lines a visitor gets and has left, Turnstile's site key */
export type TrialStatus = { on: boolean; why: string | null; lines: number; left: number | null; turnstile: string; scenes: string[] }
type State = { status: TrialStatus | null; on: boolean; left: number | null; starting: boolean; error: string; note: string }
let state: State = { status: null, on: false, left: null, starting: false, error: '', note: '' }
const subs = new Set<() => void>()
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach((f) => f()) }
export const useTrial = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => state)

/** the site's lines for the demo's characters, now */
export const trialOn = () => state.on
/** lines the trial has left (null: not known) */
export const trialLeft = () => state.left
/** where the trial can be offered at all: livliv.ai/stage, signed out, on a computer */
const here = () => features.host === 'site' && accountNow().status === 'out'

/** asks the site whether the trial is open, once the sign-in is known to be out */
export async function checkTrial() {
  if (!here()) return
  try {
    const r = await fetch(API, { credentials: 'same-origin' })
    if (!r.ok) return
    const s = await r.json() as TrialStatus
    set({ status: s, left: s.left ?? state.left })
  } catch { /* offline: no trial offered */ }
}

/** the trial can start on this stage: open, lines left, the demo's cast standing */
export function trialOffered(cast: CharacterItem[]) {
  const s = state.status
  return !!s && s.on && here() && (state.left ?? s.lines) > 0 && !!sceneOf(cast)
}

/** the demo's scene the stage stands for, if the trial knows it */
function sceneOf(cast: CharacterItem[]) {
  const d = demoFor(cast)
  return d && state.status?.scenes.includes(d.script.template) ? d : null
}

// ---------------------------------------------------------------- Turnstile, loaded only when a trial starts

type Turnstile = { render(el: HTMLElement, o: Record<string, unknown>): string; remove(id: string): void }
let loading: Promise<Turnstile> | null = null
function turnstile(): Promise<Turnstile> {
  const w = window as unknown as { turnstile?: Turnstile }
  if (w.turnstile) return Promise.resolve(w.turnstile)
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    s.async = true
    s.onload = () => (w.turnstile ? resolve(w.turnstile) : reject(new Error('turnstile')))
    s.onerror = () => { loading = null; reject(new Error(tr('人机验证没有加载出来，检查网络后再试'))) }
    document.head.appendChild(s)
  })
  return loading
}
/** a token that a person is here: in `box`, shown only if Turnstile needs them to click */
async function proveHuman(siteKey: string, box: HTMLElement): Promise<string> {
  const ts = await turnstile()
  return new Promise<string>((resolve, reject) => {
    const id = ts.render(box, {
      sitekey: siteKey, action: 'stage_trial', appearance: 'interaction-only', language: ({ 'zh-Hans': 'zh-cn', 'zh-Hant': 'zh-tw' } as Record<string, string>)[getLocale()] ?? getLocale(),
      callback: (token: string) => { resolve(token); setTimeout(() => ts.remove(id), 0) },
      'error-callback': () => { ts.remove(id); reject(new Error(tr('人机验证没有通过，刷新页面再试'))) },
      'timeout-callback': () => { ts.remove(id); reject(new Error(tr('人机验证超时了，再点一次'))) },
    })
  })
}

/** what the site said, in words: its own reason (Chinese), else by its status */
async function why(r: Response) {
  let detail = ''
  try { detail = String((await r.json() as { detail?: unknown }).detail ?? '') } catch { /* not JSON */ }
  if (detail && getLocale() === 'zh-Hans') return detail
  return tr(r.status === 402 ? '免费的句数用完了' : r.status === 429 ? '今天这个网络的试用次数用完了，明天再来' : r.status === 409 ? '已经登录了：直接用 livliv.ai 聊' : r.status === 503 ? '试用暂时关着，稍后再来' : '试用没开起来，稍后再试')
}

/** starts the trial (a person proven in `box`, if the site asks), then the demo's characters talk on it */
export async function beginTrial(box: HTMLElement, start: () => void) {
  if (state.starting) return
  set({ starting: true, error: '', note: '' })
  try {
    const key = state.status?.turnstile ?? ''
    const token = key ? await proveHuman(key, box) : ''
    const r = await fetch(`${API}/start`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ turnstile: token }) })
    if (!r.ok) throw new Error(await why(r))
    const { left } = await r.json() as { left: number }
    signed.clear(); sent.clear()
    playDemo(true)
    set({ on: true, left })
    // the site's timed sign-in prompt stays away for this visit: it would cover the stage they're talking to, and the
    // trial's end row asks them to sign up when its lines are used
    closeGuestGate()
    start()  // a new conversation: the demo's lines aren't the site's
  } catch (e) {
    set({ error: (e as Error).message })
  } finally {
    set({ starting: false })
  }
}

/** the trial ends here (the site keeps its count): the demo or the stage left, a sign-in, its lines used */
export function endTrial() { if (state.on) set({ on: false, note: '' }) }
onBrain(() => { if (state.on && loadBrainConfig().kind !== 'demo') endTrial() })
onAccount(() => { if (accountNow().status === 'in') endTrial(); else if (accountNow().status === 'out' && !state.status) void checkTrial() })
if (features.host === 'site') void accountKnown().then(checkTrial)

// ---------------------------------------------------------------- the lines

/** the site's signatures of the lines it gave (by who and text: a line's id is the session's), and the viewer's
 *  messages it let through; and the messages of yours already sent, so none is sent twice */
const signed = new Map<string, string>(), sent = new Set<string>()
const keyOf = (who: string, text: string) => `${who}\n${text}`
const HISTORY = 12, VIEWER_MAX = 60

function language(request: TurnRequest) {
  const l = request.constraints.language === 'auto' ? getLocale() : request.constraints.language
  return l === 'zh-Hant' ? 'zht' : l === 'en' || l === 'ja' ? l : 'zh'
}

/** a character's line from the site, for the demo's scene on the stage */
async function trialLine(request: TurnRequest, signal: AbortSignal): Promise<Utterance> {
  const d = sceneOf([request.speaker, ...request.cast.others])
  if (!d) throw new Error(tr('免费试用只在演示的舞台上'))
  const part = (c: { id: string }) => Object.keys(d.who).find((k) => d.who[k].id === c.id) ?? null
  const speaker = part(request.speaker)
  if (!speaker) throw new Error(tr('免费试用只在演示的舞台上'))
  const lines: { who: string; text: string; sig: string }[] = []
  let viewer: Line | null = null
  for (const l of request.context.lines) {
    if (l.human) {
      const sig = signed.get(keyOf('viewer', l.text.slice(0, VIEWER_MAX)))
      if (sig) lines.push({ who: 'viewer', text: l.text.slice(0, VIEWER_MAX), sig })
      else if (!sent.has(l.id)) viewer = l
      continue
    }
    const who = Object.keys(d.who).find((k) => d.who[k].id === l.who), sig = who && signed.get(keyOf(who, l.text))
    if (who && sig) lines.push({ who, text: l.text, sig })
  }
  const said = viewer?.text.slice(0, VIEWER_MAX) ?? null
  const body = JSON.stringify({ scene: d.script.template, speaker, lines: lines.slice(-HISTORY), viewer: said, language: language(request) })
  // one line at a time a trial (a line given up a moment ago may still be being made there: 429), and a few at once on
  // the whole site (503 while it is busy): asked again a moment later, a few times
  const ask = () => fetch(`${API}/line`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body, signal })
  let r = await ask()
  for (let attempt = 0; attempt < 3 && (r.status === 429 || r.status === 503); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    signal.throwIfAborted()
    r = await ask()
  }
  if (!r.ok) {
    if (r.status === 402 || r.status === 401) set({ left: 0 })
    throw new Error(await why(r))
  }
  const j = await r.json() as { text: string; emotion: string; action: string; to: string | null; look: string | null; audio: string | null; blocked: boolean; viewer_skipped: string | null; sig: string; viewer_sig: string | null; left: number }
  if (viewer) sent.add(viewer.id)
  signed.set(keyOf(speaker, j.text), j.sig)
  if (said && j.viewer_sig) signed.set(keyOf('viewer', said), j.viewer_sig)
  set({ left: j.left, note: viewer && j.viewer_skipped ? tr('刚才那句没有发给角色，换个说法吧') : '' })
  return { text: j.text, emotion: asEmotion(j.emotion), action: asMove(j.action), to: j.to, look: j.look, ...(j.audio ? { audio: j.audio } : {}) }
}

/** the trial as an engine: one whole line a turn, for any of the demo's characters */
export function trialEngine(): Engine {
  return { id: 'demo', caps: { stream: false, vision: false, tools: false, multiCast: true }, reply: (request, signal) => once(() => trialLine(request, signal)) }
}
