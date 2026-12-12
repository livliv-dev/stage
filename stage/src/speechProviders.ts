// The speech APIs Stage knows (voiceApi.ts uses them): OpenAI-compatible ones, Bailian's own, Kokoro on this computer,
// Voicebox through the desktop app, anything else that speaks the same API; and what makes one ready to speak, and to
// hear you. A speech API ready to hear you is your own recognition: hearing you spends no LivLiv points.

export type SpeechApi = { provider: string; base: string; key: string; model: string; voice: string; asr: string }
/** where a character's voice comes from: LivLiv's (points), your speech API, the system's, or none (subtitles) */
export type VoiceRoute = 'livliv' | 'api' | 'system' | 'none'
/** tone: the model takes a speaking style (OpenAI's instructions); voicesPath: the API lists its voices there */
export type SpeechProvider = { id: string; label: string; base: string; model: string; asr: string; voices?: string[]; voicesPath?: string; noKey?: boolean; keyUrl?: string; tone?: boolean
  /** said under the row when it is chosen: what it is, for a service from someone else */
  note?: string
  /** gives a WAV as it is made: a line starts being heard with its first piece (speakLive) */
  live?: boolean
  /** its voices that sound like a woman / a man, the best first: who gets which (apiVoice) */
  women?: string[]; men?: string[] }
const COSY = ['alex', 'anna', 'bella', 'benjamin', 'charles', 'claire', 'david', 'diana'].map((v) => `FunAudioLLM/CosyVoice2-0.5B:${v}`)
export const SPEECH_PROVIDERS: SpeechProvider[] = [
  { id: 'qwen', label: '阿里云百炼', base: 'https://dashscope.aliyuncs.com/api/v1', model: 'qwen-audio-3.1-tts-flash', asr: 'qwen-audio-3.0-asr-flash', tone: true,
    voices: ['longanhuan_v3.1', 'longanlingxi_v3.1', 'longanlang_v3.1', 'longhan_v3.1', 'longyuan_v3.1', 'longanzhi_v3.1'], keyUrl: 'https://bailian.console.aliyun.com/',
    women: ['longanhuan_v3.1', 'longyuan_v3.1'], men: ['longhan_v3.1', 'longanzhi_v3.1'] },
  { id: 'openai', label: 'OpenAI', live: true, base: 'https://api.openai.com/v1', model: 'gpt-4o-mini-tts', asr: 'gpt-4o-mini-transcribe', tone: true,
    // tts-1, tts-1-hd and gpt-4o-mini-tts end on 2027-01-06 (OpenAI's deprecations page, read 12-12): its replacement
    // is a realtime model, not this API
    note: 'OpenAI 的这些语音模型 2027 年 1 月 6 日停用，之后请换一家',
    voices: ['alloy', 'ash', 'ballad', 'coral', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer', 'verse'], keyUrl: 'https://platform.openai.com/api-keys',
    women: ['coral', 'nova', 'shimmer', 'sage'], men: ['ash', 'onyx', 'echo', 'verse'] },
  { id: 'siliconflow', label: '硅基流动', base: 'https://api.siliconflow.cn/v1', model: 'FunAudioLLM/CosyVoice2-0.5B', asr: 'FunAudioLLM/SenseVoiceSmall',
    voices: COSY, keyUrl: 'https://cloud.siliconflow.cn/account/ak',
    women: ['anna', 'bella', 'claire', 'diana'].map((v) => `FunAudioLLM/CosyVoice2-0.5B:${v}`), men: ['alex', 'benjamin', 'charles', 'david'].map((v) => `FunAudioLLM/CosyVoice2-0.5B:${v}`) },
  // Aniwaffle: expressive Japanese (and English) voices on its OpenAI-compatible /audio/speech; GET /voices lists the
  // built-in voices and the ones cloned in the key's workspace. Speaks only, no recognition
  { id: 'aniwaffle', label: 'Aniwaffle', base: 'https://aniwaffle.com/v1', model: 'waffle:0.1-preview', asr: '', voicesPath: '/voices', keyUrl: 'https://aniwaffle.com/app/keys',
    note: '日语、英语动漫声线 · aniwaffle.com 的付费服务 · 用你自己的密钥',
    women: ['builtin_voice_051', 'builtin_voice_067', 'builtin_voice_048', 'builtin_voice_068', 'builtin_voice_065', 'builtin_voice_066', 'builtin_voice_069', 'builtin_voice_062'],
    men: ['builtin_voice_040', 'builtin_voice_041', 'builtin_voice_052', 'builtin_voice_059', 'builtin_voice_046', 'builtin_voice_054', 'builtin_voice_058', 'builtin_voice_056', 'builtin_voice_061'] },
  { id: 'kokoro', label: 'Kokoro', base: 'http://localhost:8880/v1', model: 'kokoro', asr: '', voicesPath: '/audio/voices', noKey: true },
  // Voicebox on this computer, through the desktop app (voicebox.ts): its voices are its profiles; recognition by Whisper
  { id: 'voicebox', label: 'Voicebox', base: 'voicebox', model: 'voicebox', asr: 'whisper', noKey: true },
  { id: 'custom', label: '其他', base: '', model: 'tts-1', asr: 'whisper-1', voicesPath: '/audio/voices' },
]
export const speechProviderOf = (s: SpeechApi) => SPEECH_PROVIDERS.find((p) => p.id === s.provider) ?? SPEECH_PROVIDERS.at(-1)!
export const speechReady = (s: SpeechApi) => !!s.base && !!s.model && (!!s.key || s.provider === 'custom' || !!speechProviderOf(s).noKey)
export const asrReady = (s: SpeechApi) => !!s.base && !!s.asr && (!!s.key || s.provider === 'custom' || !!speechProviderOf(s).noKey)
export const SPEECH_UNSET: SpeechApi = { provider: '', base: '', key: '', model: '', voice: '', asr: '' }
/** chosen in settings: no speech API, not even the model key's */
export const SPEECH_OFF: SpeechApi = { ...SPEECH_UNSET, provider: 'off' }
/** Voicebox as the speech API: its voices. Its Whisper hears you only once you switch it on (asr: 'whisper', saved
 *  with it in settings): Voicebox found running never moves 按住说 / 免按键 off the recognition you had */
export const VOICEBOX_SPEECH: SpeechApi = { provider: 'voicebox', base: 'voicebox', key: '', model: 'voicebox', voice: '', asr: '' }
