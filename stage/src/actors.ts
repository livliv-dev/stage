import { tr } from './i18n'
import { LivLivError, type ExpressionOptions, type PlaybackPose } from '@livliv-dev/player'
import { refused } from './modelCheck'
import { startFaceTracking, type FaceTracking } from '@livliv-dev/player/tracking'
import { createSpeech, startLipSync, type LipSync, type LipSyncOptions, type Speech } from '@livliv-dev/player/voice'
import { onQuality, pixelRatio } from './quality'
import { formatOf, makePlayer, setPixelated, sourceOf, type Format, type StagePlayer } from './bodies'
import { busGain, onMixer } from './mixer'
import { startInputTracking, type InputTracking } from './inputTracking'
import { networkSource } from './networkTracking'
import { gamepadSource } from './gamepad'
import { deviceError, inputs, microphoneConstraints, onInputs, refreshDevices } from './devices'
import type { Emotion, Move } from './core/lines'
import { AUTO_AWAY, participants, store, type CharacterItem, type ModelRef } from './scene'
import { ReactionDirector, type ReactionCue, type ReactionMove, type ReactionPhase } from './reactions'
import { estimate, say, type Utterance } from './speech'
import { isOutput, outputOpen, post } from './link'
import { length, livlivLine, type Clip } from './livliv'
import { activeSpeech, apiVoice, sessionRoute, speakApi, speakLive, speechProviderOf, voiceRoute } from './voiceApi'
import { crowd, released } from './contexts'
import { mediapipeBase } from './host'

const FACE_MODEL = { wasmUrl: mediapipeBase + 'wasm', modelUrl: mediapipeBase + 'face_landmarker.task' }
export const actors = new Map<string, Actor>()
const listeners = new Set<() => void>()
export const onActors = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
const changed = () => listeners.forEach((f) => f())
const frameTaps = new Set<(a: Actor) => void>()
export const onFrame = (f: (a: Actor) => void) => { frameTaps.add(f); return () => { frameTaps.delete(f) } }
export type Heard = { who: string; blob: Blob; start: number; stop: number | null; ready?: Promise<unknown>; gain: { at: number; value: number }[] }
const heardTaps = new Set<(h: Heard) => void>()
export const onHeard = (f: (h: Heard) => void) => { heardTaps.add(f); return () => { heardTaps.delete(f) } }
export type Take = { text: string; seconds: number; clip: Clip | null; aloud: boolean; mute?: boolean }
type Look = { x: number; y: number }
const mouse = { x: 0, y: 0, seen: false }
addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.seen = true })
document.addEventListener('pointerout', (e) => { if (!e.relatedTarget) mouse.seen = false })
document.addEventListener('pointerdown', () => actors.forEach((a) => a.unlock()), { capture: true })

/** another character still draws: a context that went away was taken for room (contexts.ts). With none left
 *  anywhere, the graphics device went away instead */
const othersDraw = (self?: Actor) => [...actors.values()].some((a) => a !== self && a.status !== 'error' && !a.player.contextLost)
/** the browser gave this character no WebGL context, or took it, because there are too many on the page */
export const crowdedOut = (e: unknown, self?: Actor) => e instanceof LivLivError && (e.code === 'context-lost' || e.code === 'no-webgl') && othersDraw(self)

/** why a character can't be shown, in words (modelCheck.ts) */
export { refused }

export class Actor {
  readonly player: StagePlayer
  readonly format: Format
  item: CharacterItem
  status: 'loading' | 'ready' | 'error' = 'loading'
  error = ''
  voiceError = ''
  /** the error behind voiceError when a voice call failed (its status, or Unreachable): a live stream waits out a busy
   *  service and stops at a refused key by it (sessions/errors.ts failureKind) */
  voiceCause: unknown = undefined
  inputPhase: 'idle' | 'opening' | 'on' | 'error' = 'idle'
  calibratedAt = 0
  lastPose: PlaybackPose
  source: string | Map<string, Blob> | null = null
  listening = false
  private model = ''
  private loadRun = 0
  private driverKey = ''
  private driverRun = 0
  private stopDriver: (() => void) | null = null
  private face: FaceTracking | null = null
  private input: InputTracking | null = null
  private mic: LipSync | null = null
  private micStream: MediaStream | null = null
  private voice: Speech
  private liveVoice: { output: MediaStreamAudioDestinationNode; gain: GainNode; lip: LipSync | null; silent: boolean; close(): void } | null = null
  private speechOptions: LipSyncOptions = { motion: 0.6 }
  private utter: Utterance | null = null
  private heard: Heard | null = null
  private pace = 0
  private next: { at: number; look: Look | null | 'free' } | null = null
  private aim: Look | null | 'free' = null
  /** look() calls so far: a glance gives the eyes back only if nothing turned them meanwhile */
  private turns = 0
  private glancing: { back: Look | null | 'free'; turn: number; timer: number } | null = null
  private nodAt: number | null = null
  private nodTime = -1
  private disposed = false
  private offInputs: () => void
  private offQuality: () => void
  private offMixer: () => void
  private systemVoice = false
  private expressionId: string | null = null
  private expressionRevision = 0
  private expressionExpiry = 0
  /** an expression shown for a moment (flashExpression), and the one to go back to */
  private flash: { id: string; back: string | null } | null = null
  /** dozing (setAway): by your hand (manual), or because the camera saw no face for a while (auto, ends when one is back) */
  private awayBy: 'manual' | 'auto' | null = null
  /** the face driver: when it last saw a face, and since when it sees one again (0: none now) */
  private faceAt = 0
  private faceSince = 0
  /** the last frame the player's own loop drew, and the last one drawn for it while that loop stood still (keepUp) */
  private loopAt = performance.now()
  private stepAt = 0
  private stepping = false
  private reactions: ReactionDirector

  constructor(canvas: HTMLCanvasElement, item: CharacterItem) {
    this.item = item
    this.format = formatOf(item.model)
    this.player = makePlayer(canvas, this.format, { renderWhenHidden: !isOutput && !item.remote, autoplay: !isOutput && !item.remote, idle: !isOutput && !item.remote && (item.driver === 'pointer' || item.tuning.idle) })
    if (!isOutput && !item.remote) this.player.parameterProfile = item.tuning.tracking
    this.player.maxPixelRatio = pixelRatio()
    this.offQuality = onQuality(() => { this.player.maxPixelRatio = pixelRatio() })
    this.lastPose = this.player.getPose()
    this.voice = createSpeech(this.player, this.speechOptions)
    this.reactions = new ReactionDirector({
      settings: () => this.item.reactions ?? { enabled: true, intensity: 1 },
      canReact: () => !this.disposed && !isOutput && !this.item.remote && !this.item.hidden && this.status === 'ready' && (this.item.driver === 'auto' || this.item.driver === 'mic'),
      expressions: () => this.player.expressions,
      expressionStrength: () => this.item.tuning.expressionStrength,
      expression: (id, weight, options) => this.applyExpression(id, weight, options),
      act: (action, strength) => this.player.act(action, strength),
      look: (direction) => {
        if (this.item.gaze !== 'people') return
        if (direction === 'camera') this.look(null)
        else {
          const face = faceOf(this.item)
          this.look({ x: face.x + this.item.w * 0.35, y: face.y + this.item.h * 0.25 })
        }
      },
    })
    this.offMixer = isOutput || item.remote ? () => {} : onMixer(() => this.syncVolume())
    this.offInputs = isOutput || item.remote ? () => {} : onInputs(() => void this.drive())
    actors.set(item.id, this)
    this.player.onContextLost = () => {
      if (this.disposed) return
      this.status = 'error'; this.error = tr("图形设备已重置，请重新加载角色")
      if (othersDraw(this)) crowd(this.item.id)
      changed()
    }
    this.player.onFrame = (pose) => {
      this.lastPose = pose
      if (!this.stepping) this.loopAt = performance.now()
      if (outputOpen()) post({ t: 'pose', id: this.item.id, pose })
      for (const f of frameTaps) f(this)
    }
    if (!isOutput) {
      if (!item.remote) this.player.use({ order: -20, update: (f) => {
        const scale = { calm: 0.55, natural: 0.8, lively: 1.15 }[this.item.motion]
        for (const k of ['angleX', 'angleY', 'angleZ', 'bodyX', 'bodyZ'] as const) f.params[k] *= scale
        if (this.next && performance.now() >= this.next.at) { this.aim = this.next.look; this.next = null; this.applyLook() }
        if (this.item.driver === 'pointer') {
          const r = canvas.getBoundingClientRect(), x = (mouse.x - r.left) / r.width
          if (mouse.seen) this.player.lookAt((this.item.mirror ? 1 - x : x) * 2 - 1, 1 - (mouse.y - r.top) / r.height * 2)
          else this.player.lookAt(null)
        }
      } })
      if (!item.remote) this.player.use({ order: 20, update: (f) => {
        if (this.utter) { f.params.mouthOpen = Math.max(f.params.mouthOpen, this.utter.level()); f.params.vowel = this.utter.vowel() }
        this.watchFace()
        if (!f.tracked && this.listening && this.item.reactions?.listen !== false && !this.utter && this.reactions.available) {
          this.nodAt ??= f.time + 2.4 + Math.random() * 3.6
          if (this.nodTime < 0 && f.time > this.nodAt) this.nodTime = 0
          if (this.nodTime >= 0) {
            this.nodTime += f.dt
            if (this.nodTime > 0.7) { this.nodTime = -1; this.nodAt = f.time + 7 + Math.random() * 6 }
            else f.add({ angleY: -2.5 * (this.item.reactions?.intensity ?? 1) * (this.item.reactions?.motion ?? 0.85) * Math.sin(Math.PI * this.nodTime / 0.7) })
          }
        }
      } })
    }
    void this.sync(item)
  }

  unlock() { if (!isOutput) this.voice.unlock() }
  get faceVideo() { return this.face?.video ?? null }
  get trackingSample() { return !isOutput && !this.item.remote ? this.player.parameterSample : null }
  get expression() { return this.expressionId }
  setExpression(id: string | null, weight = this.item.tuning.expressionStrength, options?: ExpressionOptions) {
    if (!this.applyExpression(id, weight, options)) return false
    this.reactions.manual(id !== null)
    return true
  }
  private applyExpression(id: string | null, weight = this.item.tuning.expressionStrength, options?: ExpressionOptions) {
    const applied = this.player.setExpression(id, weight, options)
    if (applied) { clearTimeout(this.expressionExpiry); this.expressionExpiry = 0; this.expressionId = id; this.expressionRevision++; changed() }
    return applied
  }
  pulseExpression(id: string, seconds: number, weight?: number, options?: ExpressionOptions) {
    if (!this.setExpression(id, weight, options)) return false
    const revision = this.expressionRevision
    this.expressionExpiry = window.setTimeout(() => {
      if (!this.disposed && this.expressionRevision === revision) this.setExpression(null, undefined, { blink: true })
    }, seconds * 1000)
    return true
  }
  /** an expression for a moment (a prop hit, throws.ts), then the one shown before, whoever set it; one set meanwhile
   *  stays. Hits in a row keep the first one's way back */
  flashExpression(id: string, seconds: number) {
    const back = this.flash && this.expressionId === this.flash.id ? this.flash.back : this.expressionId
    if (!this.applyExpression(id, undefined, { speed: 2.5 })) return false
    const revision = this.expressionRevision
    this.flash = { id, back }
    this.expressionExpiry = window.setTimeout(() => {
      if (this.disposed || this.expressionRevision !== revision) return
      this.flash = null
      this.applyExpression(back, undefined, { blink: true })
    }, seconds * 1000)
    return true
  }
  /** Manual actions briefly take priority over automatic movement. */
  act(move: ReactionMove | 'away', strength = this.item.reactions?.motion ?? 0.85) {
    this.reactions.manualAction()
    if (move === 'away') this.player.setAway(true)
    else if (move !== 'none') this.player.act(move, strength)
  }
  setPhase(phase: ReactionPhase) {
    this.listening = phase === 'listening'
    if (!this.listening) { this.nodTime = -1; this.nodAt = null }
    this.reactions.setPhase(phase)
  }
  react(cue: ReactionCue, planned = false) { return this.reactions.react(cue, planned) }
  previewReaction(cue: ReactionCue) { return this.reactions.react(cue, true) }
  get tracking() { return this.face ? { face: this.face.face, fps: this.face.fps, dark: this.face.dark } : null }
  /** dozing: eyes closed, head down (B, act:away), or by itself after the camera saw no face for a while */
  get away() { return this.awayBy !== null }
  setAway(on: boolean, auto = false) {
    const by = on ? (auto ? 'auto' : 'manual') : null
    if (by === this.awayBy) return
    this.awayBy = by; this.player.setAway(on); changed()
  }
  /** away by itself once no face was seen for item.autoAway seconds (after one was seen), back after a second with one */
  private watchFace() {
    const t = this.face, now = performance.now()
    if (!t) { if (this.awayBy === 'auto') this.setAway(false); return }
    if (t.face) { this.faceAt = now; this.faceSince ||= now } else this.faceSince = 0
    const after = this.item.autoAway ?? AUTO_AWAY
    if (this.awayBy === 'auto' && (this.faceSince && now - this.faceSince > 1000 || after <= 0)) this.setAway(false)
    else if (!this.awayBy && after > 0 && this.faceAt && now - this.faceAt > after * 1000) this.setAway(true, true)
  }
  /** Draws a frame now when the player's own loop has stood still: a browser gives a page out of sight no animation
   *  frames (another tab in front, the window minimised), and the output window would freeze. Called by a worker's
   *  clock while an output is open (outputFeed.ts); on a page in sight only after a second without a frame, so a slow
   *  machine isn't given more to draw. The Player draws its frames in a method it keeps to itself (draw, 0.4.0);
   *  without it, resize() draws one too, without time passing */
  keepUp(now: number) {
    if (isOutput || this.item.remote || this.disposed || this.status !== 'ready' || !this.player.playing) return
    if (now - this.loopAt < (document.hidden ? 150 : 1000)) { this.stepAt = 0; return }
    const dt = this.stepAt ? Math.min(0.05, (now - this.stepAt) / 1000) : 1 / 30
    this.stepAt = now; this.stepping = true
    try {
      const draw = (this.player as unknown as { draw?: (dt: number) => void }).draw
      if (typeof draw === 'function') draw.call(this.player, dt); else this.player.resize()
    } finally { this.stepping = false }
  }
  get inputLevel() { return this.mic?.level ?? this.voice.level }
  get speaking() { return !!this.utter || (this.liveVoice?.lip?.level ?? 0) > .02 }
  get audio() { return this.liveVoice?.output.stream ?? this.voice.stream }
  /** Already mixed at the character's real volume; recording must not apply that gain a second time. */
  get liveAudio() { return this.liveVoice?.output.stream ?? null }
  private get volume() { return this.item.muted ? 0 : this.item.tuning.volume * busGain('characters') }
  private syncVolume() {
    const volume = this.volume
    this.voice.volume = volume
    if (this.liveVoice) this.liveVoice.gain.gain.value = this.liveVoice.silent ? 0 : volume
    if (this.heard && this.heard.start > 0 && this.heard.gain.at(-1)?.value !== volume) this.heard.gain.push({ at: performance.now(), value: volume })
    if (!volume && this.systemVoice) this.silence()
  }
  /** Open from a user gesture. The incoming WebRTC track uses the same character bus, lip sync and recording path. */
  realtimeVoice() {
    this.liveVoice?.close()
    const context = new AudioContext(), output = context.createMediaStreamDestination(), gain = context.createGain()
    gain.gain.value = this.volume; gain.connect(output); gain.connect(context.destination)
    let source: MediaStreamAudioSourceNode | null = null, decoder: HTMLAudioElement | null = null, closed = false
    const value = {
      output, gain, lip: null as LipSync | null, silent: false,
      close: () => {
        if (closed) return
        closed = true; value.lip?.stop(); source?.disconnect(); gain.disconnect()
        if (decoder) { decoder.pause(); decoder.srcObject = null; decoder = null }
        // Capture listeners detach before this stream is stopped.
        if (this.liveVoice === value) { this.liveVoice = null; changed() }
        output.stream.getTracks().forEach((track) => track.stop()); void context.close()
      },
    }
    this.liveVoice = value; changed()
    const actor = this, resumed = context.resume()
    void resumed.catch(() => {})
    return {
      stream: output.stream, ready: resumed,
      level: () => value.lip?.level ?? 0,
      async connect(stream: MediaStream) {
        await resumed
        if (closed) return
        if (decoder) { decoder.pause(); decoder.srcObject = null }
        // Chromium can receive RTP without decoding samples until a media element starts the remote track.
        // Keep that element muted: the only audible and recorded output is the gain-controlled WebAudio route.
        decoder = new Audio(); decoder.srcObject = stream; decoder.muted = true
        await decoder.play()
        if (closed) return
        source?.disconnect(); source = context.createMediaStreamSource(stream); source.connect(gain)
        value.lip?.stop()
        const lip = await startLipSync(actor.player, output.stream, { motion: actor.item.talk })
        if (closed) lip.stop(); else value.lip = lip
      },
      silent: (silent: boolean) => { value.silent = silent; this.syncVolume() },
      close: value.close,
    }
  }
  get canCalibrate() { return !!this.face?.face || !!this.input?.canCalibrate }
  get micActive() { return !!this.mic }
  calibrate() {
    if (this.face?.face) this.face.calibrate()
    else if (!this.input?.calibrate()) return
    this.calibratedAt = Date.now(); changed()
  }

  follow(pose: PlaybackPose) {
    const now = performance.now(), dt = Math.min(0.05, (now - this.followedAt) / 1000)
    this.followedAt = now
    this.lastPose = pose
    if (this.status === 'ready') this.player.renderPose(pose, dt)
  }
  private followedAt = performance.now()

  /** the model again, after it failed to load (a download that broke off): the demo card's 重试 (shell/demoStart.ts) */
  reload() { if (this.status !== 'error' || this.disposed) return; this.model = ''; void this.sync(this.item) }

  async sync(item: CharacterItem) {
    const gazeChanged = item.gaze !== this.item.gaze
    const mutedChanged = item.muted !== this.item.muted
    const oldProfile = this.item.tuning.tracking, oldStrength = this.item.tuning.expressionStrength
    this.item = item
    if (item.reactions?.enabled === false || item.reactions?.intensity === 0 || !['auto', 'mic'].includes(item.driver)) this.reactions.stop()
    if (this.listening && item.reactions?.listen === false) this.reactions.stop()
    this.player.bodyMotion = item.tuning.bodyMotion
    setPixelated(this.player, item.tuning.pixelated)
    if (!isOutput && !item.remote) Object.assign(this.player.view, item.tuning.view)
    if (!isOutput && !item.remote && oldProfile !== item.tuning.tracking) this.player.parameterProfile = item.tuning.tracking
    if (oldStrength !== item.tuning.expressionStrength) this.player.setExpression(this.expressionId, item.tuning.expressionStrength)
    this.speechOptions.motion = item.talk
    this.speechOptions.bounce = item.tuning.bounce
    this.player.idle = !isOutput && !item.remote && (item.driver === 'pointer' || item.tuning.idle)
    if (this.mic) this.mic.gain = item.micGain
    this.syncVolume()
    if (mutedChanged && item.muted && item.voice.source === 'system') this.silence()
    if (gazeChanged) this.rest()
    const key = JSON.stringify(item.model)
    if (key !== this.model) { this.model = key; await this.load(item.model) }
    if (!this.disposed && !isOutput && !this.item.remote) await this.drive()
  }

  private async load(ref: ModelRef) {
    const run = ++this.loadRun
    this.status = 'loading'; changed()
    try {
      const source = await sourceOf(ref)
      if (this.disposed || run !== this.loadRun) return
      await this.player.load(source)
      if (this.disposed || run !== this.loadRun) return
      this.source = source
      this.status = 'ready'; this.error = ''
      if (isOutput || this.item.remote) this.player.renderPose(this.lastPose)
      else this.rest()
    } catch (e) {
      if ((e as Error).name === 'AbortError' || this.disposed) return
      this.status = 'error'; this.error = refused(e, this.format, ref.type === 'url')
      if (crowdedOut(e, this)) crowd(this.item.id)
    }
    changed()
  }

  private async drive() {
    const kind = this.item.driver, device = kind === 'face' ? inputs().camera : kind === 'mic' ? inputs().microphone : ''
    // the face driver with the microphone on the mouth too (faceMic): the camera's mouth and the voice's, whichever is wider
    const withMic = kind === 'face' && !!this.item.faceMic
    const key = JSON.stringify([kind, device, kind === 'face' || kind === 'replay' ? [this.item.smooth, this.item.tuning.faceFollow, this.item.tuning.faceFps] : 0, withMic ? inputs().microphone : null])
    if (key === this.driverKey) return
    this.driverKey = key
    const run = ++this.driverRun
    this.stopDriver?.(); this.stopDriver = null; this.face = null; this.input = null; this.mic = null; this.faceAt = 0; this.faceSince = 0
    this.micStream?.getTracks().forEach((t) => t.stop()); this.micStream = null
    this.inputPhase = kind === 'face' || kind === 'replay' || kind === 'mic' || kind === 'gamepad' || kind === 'network' ? 'opening' : 'idle'
    this.error = ''; changed()
    try {
      if (kind === 'face' || kind === 'replay') {
        const t = await startFaceTracking(this.player, { ...FACE_MODEL, deviceId: device || undefined,
          trace: kind === 'replay' ? 'synth' : undefined, remember: 'stage:' + this.item.id + ':' + device, smoothing: this.item.smooth, profile: {}, follow: this.item.tuning.faceFollow, maxFps: this.item.tuning.faceFps })
        if (run !== this.driverRun || this.disposed) { t.stop(); return }
        this.face = t; this.stopDriver = () => t.stop()
        this.inputPhase = 'on'
        void refreshDevices()
        if (withMic) { changed(); await this.mouthFromMic(run, () => t.stop()) }
      } else if (kind === 'network') {
        const tracking = startInputTracking(this.player, networkSource(), { profile: {}, smoothing: () => this.item.smooth,
          status: (active, error) => {
            if (run !== this.driverRun || this.disposed) return
            this.inputPhase = error ? 'error' : active ? 'on' : 'opening'; this.error = error?.message ?? ''; changed()
          } })
        this.input = tracking; this.stopDriver = () => tracking.stop()
      } else if (kind === 'gamepad') {
        const source = gamepadSource(() => this.item.tuning.gamepad, (effect) => {
          if (effect.do === 'act') this.act(effect.id)
          else this.pulseExpression(effect.id, effect.seconds)
        })
        const tracking = startInputTracking(this.player, source.poll, { calibrate: source.calibrate, profile: {}, smoothing: () => this.item.smooth,
          status: (active, error) => {
            if (run !== this.driverRun || this.disposed) return
            this.inputPhase = error ? 'error' : active ? 'on' : 'opening'; this.error = error?.message ?? ''; changed()
          } })
        this.input = tracking; this.stopDriver = () => { tracking.stop(); source.stop() }
      } else if (kind === 'mic') {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: microphoneConstraints() })
        if (run !== this.driverRun || this.disposed) { stream.getTracks().forEach((t) => t.stop()); return }
        this.micStream = stream
        const m = await startLipSync(this.player, stream, { motion: 0 })
        if (run !== this.driverRun || this.disposed) { m.stop(); stream.getTracks().forEach((t) => t.stop()); return }
        this.mic = m; m.gain = this.item.micGain
        this.stopDriver = () => m.stop(); this.inputPhase = 'on'
        void refreshDevices()
      }
    } catch (e) {
      if (run !== this.driverRun || this.disposed) return
      this.inputPhase = 'error'
      this.error = deviceError(kind === 'mic' ? tr("麦克风") : tr("摄像头"), e as Error)
      this.micStream?.getTracks().forEach((t) => t.stop()); this.micStream = null
    }
    changed()
  }

  /** the microphone on the mouth beside the camera: one that can't be had leaves the camera on and says why */
  private async mouthFromMic(run: number, stopFace: () => void) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: microphoneConstraints() })
      if (run !== this.driverRun || this.disposed) { stream.getTracks().forEach((t) => t.stop()); return }
      this.micStream = stream
      const m = await startLipSync(this.player, stream, { motion: 0 })
      if (run !== this.driverRun || this.disposed) { m.stop(); stream.getTracks().forEach((t) => t.stop()); return }
      this.mic = m; m.gain = this.item.micGain
      this.stopDriver = () => { stopFace(); m.stop() }
    } catch (e) {
      if (run !== this.driverRun || this.disposed) return
      this.micStream?.getTracks().forEach((t) => t.stop()); this.micStream = null
      this.error = deviceError(tr("麦克风"), e as Error); changed()
    }
  }

  retryInput() { this.driverKey = ''; void this.drive() }

  /** recorded: its voice, made already (the demo's); line: the line this is a sentence of (a livliv.ai voice is paid by
   *  the line: the sentences of one share its charge) */
  async prepare(text: string, emotion: Emotion, aloud = true, signal?: AbortSignal, recorded?: string, line?: string): Promise<Take> {
    const v = this.item.voice, wanted = aloud ? voiceRoute(this.item) : 'none', route = aloud ? sessionRoute(this.item) : 'none'
    // livliv.ai's voice wasn't this character's when the session started: subtitles, never points (sessions/spend.ts);
    // its card says your own service, which has stopped: subtitles too
    this.voiceCause = undefined
    this.voiceError = wanted !== route ? tr('这次会话开始时它没用 livliv.ai 的声音：这句只出字幕')
      : aloud && v.source === 'api' && route === 'none' ? tr('它的声音接口停了，这句只出字幕') : ''
    if (recorded && aloud) {
      const r = await fetch(recorded, { signal })
      if (!r.ok) throw new Error(tr("演示声音读取失败（") + r.status + '）')
      const blob = await r.blob()
      return { text, seconds: await length(blob), clip: { blob, seconds: await length(blob), expression: null }, aloud: true }
    }
    if (route === 'livliv' || route === 'api') {
      try {
        const clip = route === 'livliv' ? await livlivLine(this.item, text, emotion, participants(store.get()), signal, line) : await this.fromApi(text, emotion, signal)
        if (clip.seconds <= 0) throw new Error(tr("声音文件无法播放"))
        this.voiceError = ''; this.voiceCause = undefined; changed()
        return { text, seconds: clip.seconds, clip, aloud }
      } catch (e) {
        if (signal?.aborted) throw e
        this.voiceError = (e as Error).message; this.voiceCause = e; changed()
      }
    }
    return { text, seconds: estimate(text, route === 'system' ? v.rate : 1), clip: null, aloud: route === 'system', mute: aloud && route !== 'system' }
  }

  private async fromApi(text: string, emotion: Emotion, signal?: AbortSignal): Promise<Clip> {
    const s = activeSpeech(), v = this.item.voice, voice = apiVoice(this.item, s, participants(store.get()))
    if (!speechProviderOf(s).live) {
      const blob = await speakApi(s, text, voice, emotion, v.rate, signal)
      return { blob, seconds: await length(blob), expression: null }
    }
    const live = await speakLive(s, text, voice, emotion, v.rate, signal), chars = [...text].length
    const clip: Clip = { blob: new Blob(), seconds: this.pace ? chars / this.pace : estimate(text, v.rate), expression: null, live }
    void live.whole.then((blob) => { clip.blob = blob; const seconds = live.seconds(); if (seconds) { clip.seconds = seconds; if (!signal?.aborted) this.pace = chars / seconds } }, (e) => { if (!signal?.aborted && !this.disposed) { this.voiceError = (e as Error).message; this.voiceCause = e; changed() } })
    return clip
  }

  async speak(text: string, emotion: Emotion, move: Move, aloud = true) { await this.perform(await this.prepare(text, emotion, aloud), emotion, move) }

  async perform(take: Take, emotion: Emotion, move: Move, signal?: AbortSignal, cues: readonly ReactionCue[] = [], onStart?: () => void) {
    // Removing an actor cancels any speech that was still being prepared for it.
    if (this.disposed) return
    signal?.throwIfAborted()
    this.setPhase('idle')
    const picked = take.clip?.expression
    const beginReactions = () => {
      const opening: ReactionCue = { at: 0, duration: this.item.reactions?.holdSeconds ?? 1.8 }
      if (!cues.some((cue) => cue.at === 0 && cue.feeling !== undefined)) { opening.feeling = emotion; opening.expression = picked ?? undefined }
      if (!cues.some((cue) => cue.at === 0 && cue.action !== undefined)) opening.action = move
      this.reactions.play([opening, ...cues], take.seconds)
      onStart?.()
    }
    this.systemVoice = !take.clip && take.aloud
    const u = take.clip ? this.play(take.clip, take.text, beginReactions) : take.aloud && this.volume > 0 ? say(take.text, this.item.voice, this.volume) : quiet(take.text, take.mute)
    if (!take.clip) beginReactions()
    this.utter = u; changed()
    const cancel = () => { if (this.utter === u) this.silence() }
    signal?.addEventListener('abort', cancel, { once: true })
    if (signal?.aborted) cancel()
    try { await u.done } finally {
      signal?.removeEventListener('abort', cancel)
      if (this.utter === u) { this.utter = null; this.systemVoice = false; this.reactions.finish() }
      changed()
    }
  }

  private play(clip: Clip, text: string, onStart?: () => void): Utterance {
    const heard: Heard = { who: this.item.id, blob: clip.blob, start: 0, stop: null, gain: [] }
    this.heard = heard
    if (clip.live) { heard.ready = clip.live.whole.then((b) => { heard.blob = b }); void heard.ready.catch(() => {}) }
    let resolve!: () => void, reject!: (error: Error) => void
    const done = new Promise<void>((r, fail) => { resolve = r; reject = fail })
    const over = () => { if (this.heard === heard) this.heard = null; resolve() }
    this.voice.volume = this.volume
    this.voice.say(clip.live ? clip.live.open() : clip.blob, {
      // the line: on a Chinese line the mouth makes each syllable's vowel and shuts before b, p, m and f where the text fits
      // the sound (other languages, and text that doesn't fit, follow the sound). A stage talking Japanese says so, or a
      // line of kanji alone would be read as Chinese
      text, ...(store.get().talk.language === 'ja' ? { lang: 'ja' } : {}),
      onStart: () => { if (heard.stop !== null || this.disposed) return; heard.start = performance.now(); heard.gain.push({ at: heard.start, value: this.volume }); onStart?.(); heardTaps.forEach((f) => f(heard)) },
      onEnd: over,
      onFail: () => { if (heard.stop === null) { this.voiceError = tr("声音播放失败，请检查声音设置"); changed(); reject(new Error(this.voiceError)) } over() },
    })
    return { level: () => this.voice.level, vowel: () => this.voice.vowel, done,
      stop: () => { heard.stop = performance.now(); this.voice.stop() } }
  }

  silence() { this.utter?.stop(); this.utter = null; this.systemVoice = false; this.reactions.stop() }
  look(at: Look | null | 'free', delay = 0) {
    this.turns++
    this.next = { at: performance.now() + delay * 1000, look: at && at !== 'free' ? {
      x: Math.max(-1, Math.min(1, (at.x - this.item.x) / this.item.w * 2 - 1)),
      y: Math.max(-1, Math.min(1, 1 - (at.y - this.item.y) / this.item.h * 2)),
    } : at }
  }
  private applyLook() {
    if (this.aim === 'free') this.player.lookAt(null)
    else this.player.lookAt(this.aim ? this.aim.x * (this.item.mirror ? -1 : 1) : 0, this.aim?.y ?? 0.5)
  }
  rest(delay = 0) { this.setPhase('idle'); this.look(this.item.gaze === 'free' ? 'free' : null, delay) }
  /** looks at `at` (stage coordinates) for `seconds`, then back where it looked before (at the one talking, the
   *  camera, …), unless something else turned the eyes meanwhile. Glances in a row go back to where the first began */
  glance(at: Look, seconds: number) {
    const g = this.glancing
    const back = g && g.turn === this.turns ? g.back : this.next ? this.next.look : this.aim
    if (g) clearTimeout(g.timer)
    this.look(at)
    const turn = this.turns
    this.glancing = { back, turn, timer: window.setTimeout(() => {
      this.glancing = null
      if (!this.disposed && this.turns === turn) { this.turns++; this.next = { at: performance.now(), look: back } }
    }, seconds * 1000) }
  }
  dispose() {
    this.liveVoice?.close()
    this.disposed = true; this.driverRun++
    clearTimeout(this.expressionExpiry); if (this.glancing) clearTimeout(this.glancing.timer); this.silence(); this.offInputs(); this.offQuality(); this.offMixer(); this.stopDriver?.()
    this.micStream?.getTracks().forEach((t) => t.stop())
    const live = this.format !== 'png' && !this.player.contextLost  // a PNGTuber draws in 2D
    this.voice.dispose(); this.player.dispose({ release: true })
    if (actors.get(this.item.id) === this) actors.delete(this.item.id)
    changed()
    if (live) released()
  }
}
/** where a character's face is on the stage, for the others' eyes: about a quarter down its box, or on a full-body
 *  character, where its head was drawn last (its shot may show the whole figure) */
export function faceOf(c: CharacterItem) {
  const p = actors.get(c.id)?.player, m = p?.model, head = m && 'fullBody' in m && m.fullBody ? p!.getAnchor('head') : null
  return head ? { x: c.x + head.x * c.w, y: c.y + head.y * c.h } : { x: c.x + c.w / 2, y: c.y + c.h * 0.28 }
}
function quiet(text: string, mouth = false): Utterance {
  let stop = () => {}
  const t0 = performance.now(), done = new Promise<void>((r) => { const timer = setTimeout(r, estimate(text) * 1000); stop = () => { clearTimeout(timer); r() } })
  return { level: mouth ? () => Math.max(0.08, 0.55 * Math.sin(Math.PI * ((performance.now() - t0) / 220 % 1))) : () => 0, vowel: () => 0, done, stop: () => stop() }
}
