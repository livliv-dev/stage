import { tr } from './i18n'
// The user's own speech API (bring your own key, as for the AI model): any OpenAI-compatible /audio/speech gives the
// characters' voices, /audio/transcriptions push to talk. Presets for OpenAI, SiliconFlow (CosyVoice), Kokoro-FastAPI
// on this computer, and anything else that speaks the same API; the key kept on this computer. A clip from it plays
// like a LivLiv one: the mouth follows the sound, a recording takes it in.
// A model key from Bailian or SiliconFlow speaks and transcribes too, with nothing more to fill in (activeSpeech), each character in a
// voice of its own (apiVoice).
// In the desktop app, Voicebox running on this computer (voicebox.ts) is a voice too, free and local, and the one used
// when no other is set.
// Which voice a character speaks in (voiceRoute): with livliv.ai's voices on (Settings → 连接), livliv.ai's for every
// character (its own on the site, else a system voice), unless its card says your own or the system's; off, your API,
// else none: its lines show as subtitles. The system's voice only if chosen. A card set to your own never falls back to
// livliv.ai's.
import { useSyncExternalStore } from 'react'
import { bailianAudio } from './bailianAudio'
import { aiFetch, failed, livlivNow, loadBrainConfig, ownVoicesKnown, previousModelConfig, useBrainConfig, type BrainConfig } from './brain'
import type { Emotion, StreamingVoice } from './core/lines'
import { modelId } from './livliv'
import type { CharacterItem } from './scene'
import { features } from './core/platform'
import { clearKey, readKeyed, writeKeyed } from './core/secrets'
import { current } from './sessions/run'
import { voiceNow } from './sessions/spend'
import { asrReady, SPEECH_OFF, SPEECH_PROVIDERS, SPEECH_UNSET, speechProviderOf, speechReady, VOICEBOX_SPEECH, type SpeechApi, type SpeechProvider, type VoiceRoute } from './speechProviders'
export { asrReady, SPEECH_OFF, SPEECH_PROVIDERS, SPEECH_UNSET, speechProviderOf, speechReady, VOICEBOX_SPEECH, type SpeechApi, type SpeechProvider }
import { defaultProfile, detectVoicebox, onVoicebox, voiceboxHere, voiceboxReady, voiceboxSpeak, voiceboxState, voiceboxTranscribe } from './voicebox'

const QWEN_FEATURED: Record<string, string> = { d03ft: 'longanlingxi_v3.1', k01: 'longanhuan_v3.1', v04: 'longanlang_v3.1' }
/** the ones offered: on livliv.ai/stage only those a web page can call straight (Kokoro runs on your computer, any
 *  other service is unknown); Voicebox only in the desktop app, which calls it for the page; the desktop app reaches
 *  all */
export const SPEECH_HERE = SPEECH_PROVIDERS.filter((p) => (p.id !== 'voicebox' || voiceboxHere()) && (features.host !== 'site' || !['kokoro', 'custom'].includes(p.id)))

const KEY = 'livliv-stage:speech'
function load(): SpeechApi {
  try { return { ...SPEECH_UNSET, ...JSON.parse(readKeyed(KEY) || 'null') } } catch { return SPEECH_UNSET }
}
let config = load()
const subs = new Set<() => void>()
export const loadSpeech = () => config
/** the speech API's key cleared (Settings › 连接's 清除), here and in the desktop app's encrypted store */
export function clearSpeechKey() {
  try { void clearKey(KEY) } catch { /* private mode */ }
  config = { ...config, key: '' }
  subs.forEach((f) => f())
}
export function saveSpeech(s: SpeechApi) {
  config = s
  try { void writeKeyed(KEY, s) } catch { /* private mode */ }
  subs.forEach((f) => f())
}
export const useSpeech = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => config)

/** the speech API that comes with this model's key: the same service, the same address and key (while the demo
 *  plays, the saved model's) */
export function speechOfModel(c: BrainConfig = loadBrainConfig()): SpeechApi | null {
  const b = c.kind === 'openai' ? c : previousModelConfig()  // the demo, livliv.ai's text: the saved model's key
  if (!b.key) return null
  const p = SPEECH_PROVIDERS.find((q) => q.id === b.provider && q.women && q.id !== 'openai')
  return p ? { provider: p.id, base: p.id === 'qwen' ? b.base.replace(/\/compatible-mode\/v1\/?$/, '/api/v1') : b.base, key: b.key, model: p.model, voice: '', asr: p.asr } : null
}
/** the speech API in use: the one set in settings; none set, the one that comes with the model's key, else Voicebox
 *  when it is running on this computer */
export const activeSpeech = (s = config, b: BrainConfig = loadBrainConfig()): SpeechApi => (s.provider ? s : speechOfModel(b) ?? (voiceboxReady() ? VOICEBOX_SPEECH : s))
// livliv.ai's voices never chosen are worked out once voices of one's own are known (brain.ts): at once on a web page; in
// the desktop app once its first look for Voicebox has settled, or after 5 s
const ownVoicesReady = () => { const s = activeSpeech(); return speechReady(s) || asrReady(s) }
if (!voiceboxHere()) ownVoicesKnown(ownVoicesReady)
else void Promise.race([detectVoicebox(), new Promise((resolve) => setTimeout(resolve, 5000))]).then(() => ownVoicesKnown(ownVoicesReady))
export function useActiveSpeech() {
  const s = useSpeech(), b = useBrainConfig()
  useSyncExternalStore(onVoicebox, voiceboxState)
  return activeSpeech(s, b)
}

/** a character's voice of this API: its own choice, the default set for the API, else one nobody else on the stage
 *  has: the next free woman's or man's voice by its gender, either in turn when it isn't known */
export function apiVoice(c: CharacterItem, s: SpeechApi, cast: CharacterItem[]): string {
  // Voicebox: a profile it lists (a voice chosen for another API is no profile of its), else its open voices with their
  // model in turn, among the characters with none of their own
  if (s.provider === 'voicebox') {
    const listed = (id: string) => !!id && voiceboxState().profiles.some((p) => p.id === id)
    if (listed(c.voice.api)) return c.voice.api
    if (listed(s.voice)) return s.voice
    return defaultProfile(cast.filter((x) => x.lines === 'ai' && !listed(x.voice.api)).findIndex((x) => x.id === c.id))
  }
  if (c.voice.api) return c.voice.api
  if (s.voice) return s.voice
  // Keep the featured cast's voices consistent with the demo, even when reordered or used solo.
  const featured = s.provider === 'qwen' ? QWEN_FEATURED[modelId(c) ?? ''] : undefined
  if (featured) return featured
  const p = speechProviderOf(s)
  if (!p.women || !p.men) return ''
  const mine = cast.filter((x) => x.gender === c.gender && !x.voice.api), i = Math.max(0, mine.findIndex((x) => x.id === c.id))
  const list = c.gender === 'f' ? p.women : c.gender === 'm' ? p.men : p.women.flatMap((v, k) => [v, p.men![k]])
  return list[i % list.length]
}

const endpoint = (s: SpeechApi, path: string) => `${s.base.replace(/\/+$/, '')}${path}`
const auth = (s: SpeechApi): Record<string, string> => (s.key ? { Authorization: `Bearer ${s.key}` } : {})
// the speaking style for a feeling, where the model takes one
const TONE: Partial<Record<Emotion, string>> = { happy: '语气开心、轻快，带着笑意', shy: '语气害羞、小声', sad: '语气低落、温柔', angry: '语气有点生气', surprised: '语气惊讶，尾音上扬' }

/** a line in `voice` (or the API's default one) as MP3 */
export async function speakApi(s: SpeechApi, text: string, voice: string, emotion: Emotion, rate: number, signal?: AbortSignal): Promise<Blob> {
  if (s.provider === 'voicebox') return voiceboxSpeak(voice || s.voice || defaultProfile(0), text, signal)
  if (s.provider === 'qwen') {
    // as a stream: the line comes in the answer's events, never from the file Bailian leaves on its storage (bailianAudio.ts)
    const r = await aiFetch(endpoint(s, '/services/audio/tts/SpeechSynthesizer'), {
      method: 'POST', signal, headers: { 'Content-Type': 'application/json', 'X-DashScope-SSE': 'enable', ...auth(s) },
      body: JSON.stringify({ model: s.model, input: { text, voice: voice || s.voice || speechProviderOf(s).voices![0], format: 'wav', sample_rate: 24000, rate,
        ...(TONE[emotion] ? { instruction: TONE[emotion] } : {}) } }),
    })
    if (!r.ok) throw await failed(r, 'voice')
    const { blob } = finished(bailianAudio(await r.text()), 'audio/wav')
    if (!blob.size) throw new Error(tr('语音接口没有返回声音'))
    return blob
  }
  const tone = speechProviderOf(s).tone && TONE[emotion]
  const r = await aiFetch(endpoint(s, '/audio/speech'), {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json', ...auth(s) },
    body: JSON.stringify({ model: s.model, input: text, voice: voice || s.voice, response_format: 'mp3', ...(rate !== 1 ? { speed: rate } : {}), ...(tone ? { instructions: tone } : {}) }),
  })
  if (!r.ok) throw await failed(r, 'voice')
  return r.blob()
}

/** a WAV of unknown length as it was sent: its header given the real sizes, and its seconds */
function finished(parts: Uint8Array[], type: string): { blob: Blob; seconds: number | null } {
  const n = parts.reduce((a, p) => a + p.length, 0), all = new Uint8Array(n)
  let at = 0
  for (const p of parts) { all.set(p, at); at += p.length }
  if (!/wav/.test(type) || n < 44) return { blob: new Blob([all], { type }), seconds: null }
  const v = new DataView(all.buffer)
  let i = 12, rate = 0, align = 1
  while (i + 8 <= n) {
    const id = String.fromCharCode(all[i], all[i + 1], all[i + 2], all[i + 3]), size = v.getUint32(i + 4, true)
    if (id === 'fmt ' && size >= 16 && i + 24 <= n) { rate = v.getUint32(i + 16, true); align = v.getUint16(i + 20, true) || 1 }  // bytes a second
    if (id === 'data') {
      const end = n - ((n - i - 8) % align)
      v.setUint32(4, end - 8, true); v.setUint32(i + 4, end - i - 8, true)
      return { blob: new Blob([all.subarray(0, end)], { type }), seconds: rate ? (end - i - 8) / rate : null }
    }
    i += 8 + size + (size & 1)
  }
  return { blob: new Blob([all], { type }), seconds: null }
}

/** a line as WAV as it is made, once the first of it has come back. It keeps coming in whether or not it is being
 *  played yet; a line made ahead of its turn is complete by the time it is said. A service that sends something else
 *  still works: the player takes it whole */
export async function speakLive(s: SpeechApi, text: string, voice: string, emotion: Emotion, rate: number, signal?: AbortSignal): Promise<StreamingVoice> {
  const tone = speechProviderOf(s).tone && TONE[emotion]
  const r = await aiFetch(endpoint(s, '/audio/speech'), {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json', ...auth(s) },
    body: JSON.stringify({ model: s.model, input: text, voice: voice || s.voice, response_format: 'wav', ...(rate !== 1 ? { speed: rate } : {}), ...(tone ? { instructions: tone } : {}) }),
  })
  if (!r.ok) throw await failed(r, 'voice')
  const type = r.headers.get('content-type') || 'audio/wav', parts: Uint8Array[] = []
  if (!r.body) throw new Error(tr("语音接口没有返回声音"))
  let over = false, failure: unknown, secs: number | null = null, wake = () => {}
  const whole = (async () => {
    const reader = r.body!.getReader()
    try {
      for (;;) { const { value, done } = await reader.read(); if (done) break; parts.push(value); wake() }
      const f = finished(parts, type)
      if (!f.blob.size) throw new Error(tr("语音接口返回了空文件"))
      secs = f.seconds
      return f.blob
    } catch (e) {
      if (signal?.aborted) { const f = finished(parts, type); secs = f.seconds; return f.blob }
      failure = new Error(tr("声音传输中断，请检查网络或语音接口"), { cause: e })
      throw failure
    } finally { over = true; reader.releaseLock(); wake() }
  })()
  // It may fail before the caller starts playback; keep the rejecting promise for callers to await.
  void whole.catch(() => {})
  return {
    whole, seconds: () => secs,
    open() {
      let i = 0
      return new Response(new ReadableStream<Uint8Array>({
        async pull(c) {
          while (i >= parts.length && !over) await new Promise<void>((go) => { wake = go })
          if (failure) { c.error(failure); return }
          if (i < parts.length) c.enqueue(parts[i++])
          else c.close()
        },
      }), { headers: { 'content-type': type } })
    },
  }
}

/** what was said in a recording (a WAV) */
export async function transcribeApi(s: SpeechApi, wav: Blob, signal?: AbortSignal): Promise<string> {
  if (s.provider === 'voicebox') return voiceboxTranscribe(wav, signal)
  if (s.provider === 'qwen') {
    const bytes = new Uint8Array(await wav.arrayBuffer())
    signal?.throwIfAborted()
    let binary = ''
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
    const r = await aiFetch(endpoint(s, '/services/aigc/multimodal-generation/generation'), {
      method: 'POST', signal, headers: { 'Content-Type': 'application/json', ...auth(s) },
      body: JSON.stringify({ model: s.asr, input: { messages: [{ role: 'user', content: [{ type: 'input_audio', input_audio: { data: `data:audio/wav;base64,${btoa(binary)}` } }] }] }, parameters: { format: 'wav', sample_rate: '16000' } }),
    })
    if (!r.ok) {
      const error = await r.clone().json().catch(() => null)
      // Bailian reports silence as an HTTP error; PTT already handles an empty transcript.
      if (r.status === 400 && error?.code === 'CLIENT_ERROR' && error?.message === 'ASR_RESPONSE_HAVE_NO_WORDS') return ''
      throw await failed(r)
    }
    const data = await r.json()
    if (data?.code) throw new Error(data.message || data.code)
    if (typeof data?.output?.text !== 'string') throw new Error(tr('语音识别接口没有返回文字'))
    return data.output.text.trim()
  }
  const fd = new FormData()
  fd.append('file', wav, 'say.wav')
  fd.append('model', s.asr)
  const r = await aiFetch(endpoint(s, '/audio/transcriptions'), { method: 'POST', signal, headers: auth(s), body: fd })
  if (!r.ok) throw await failed(r)
  return String((await r.json())?.text ?? '').trim()
}

/** a voice to pick: its id, and the name shown for it (the id when the API gives none) */
export type ApiVoice = { id: string; name: string }
/** voices shown by their names: only when the list has names of its own; ids alone stay a free field */
export const named = (voices: ApiVoice[]) => voices.some((v) => v.name !== v.id)
/** the voices to pick from: the preset's, or what the API lists (its /audio/voices: names, or objects with an id).
 *  A refused key (401, 403) or a host out of reach fails, in words (the voice fields say so). Any other answer that
 *  isn't a list is none, a free field: a server with no voice list (OpenAI itself) answers 404 or 405 */
export async function listVoices(s: SpeechApi, signal?: AbortSignal): Promise<ApiVoice[]> {
  if (s.provider === 'voicebox') return (await detectVoicebox()).profiles.map((p) => ({ id: p.id, name: p.name }))
  const p = speechProviderOf(s)
  if (p.voices) return p.voices.map((id) => ({ id, name: id }))
  if (!p.voicesPath || !s.base) return []
  const r = await aiFetch(endpoint(s, p.voicesPath), { headers: auth(s), signal })
  if (r.status === 401 || r.status === 403) throw await failed(r, 'voice')
  if (!r.ok) return []
  const j = await r.json().catch(() => null), found: unknown = Array.isArray(j) ? j : j?.voices ?? j?.data
  const list: unknown[] = Array.isArray(found) ? found : []
  return list.map((v) => {
    if (typeof v === 'string') return { id: v, name: v }
    const { id, name } = (v ?? {}) as { id?: string; name?: string }
    return { id: id ?? name ?? '', name: name || id || '' }
  }).filter((v) => v.id)
}

export type { VoiceRoute }
/** a character's voice for a line of the session running: never livliv.ai's when the session started without it
 *  (sessions/spend.ts) */
export const sessionRoute = (c: CharacterItem, s = activeSpeech()): VoiceRoute => voiceNow(c.id, voiceRoute(c, s), c.voice.source === 'livliv', current()?.spend)
/** where a character's voice comes from now: the system's or your API's when its card says so, else livliv.ai's while
 *  its voices are on, else your API, else none */
export function voiceRoute(c: CharacterItem, s = activeSpeech()): VoiceRoute {
  const api = speechReady(s), want = c.voice.source
  if (want === 'system') return 'system'
  if (want === 'api') return api ? 'api' : 'none'
  return livlivNow().voice ? 'livliv' : api ? 'api' : 'none'
}
