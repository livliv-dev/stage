// A goal's 准备清单 from what Stage knows now (shell/checks.ts decides the items).
import { useEffect, useState } from 'react'
import { actors, onActors } from '../actors'
import { brainReady, useBrainConfig, useLivLiv } from '../brain'
import { chooseEngine, engineReason } from '../brains/select'
import { features } from '../core/platform'
import { useChat } from '../danmaku'
import { useInputs } from '../devices'
import { currentMotion, useMotion } from '../networkTracking'
import { loadRealtime, onRealtimeSettings, realtimeCredentials } from '../realtime'
import { participants, useScene, type Goal } from '../scene'
import { apiVoice, asrReady, useActiveSpeech, voiceRoute } from '../voiceApi'
import { profileName, useVoicebox, voiceboxHere, voiceboxReady } from '../voicebox'
import { checklist, type Check, type CheckContext } from './checks'
import { SITE } from '../host'

export function useChecks(goal: Goal, partner: boolean): Check[] {
  const { scene } = useScene(), brain = useBrainConfig(), speech = useActiveSpeech(), livliv = useLivLiv(), chat = useChat()
  useInputs(); useMotion()
  const voicebox = useVoicebox()
  const [, redraw] = useState(0)
  useEffect(() => {
    const offActors = onActors(() => redraw((n) => n + 1))
    const offRealtime = onRealtimeSettings(() => redraw((n) => n + 1))
    return () => { offActors(); offRealtime() }
  }, [])
  useEffect(() => {
    if (goal !== 'perform') return
    const timer = setInterval(() => redraw((n) => n + 1), 700)
    return () => clearInterval(timer)
  }, [goal])
  const cast = participants(scene).filter((c) => !c.remote), ai = cast.filter((c) => c.lines === 'ai'), me = cast.find((c) => c.lines === 'me')
  const actor = me && actors.get(me.id), realtime = realtimeCredentials(loadRealtime())
  const engine = chooseEngine(brain, ai, { kind: 'live', needsAiri: true }, features)
  const context: CheckContext = {
    // the demo, played and still on: livliv.ai's text when it is on, else none of your own
    model: brain.kind === 'demo' ? (livliv.text ? SITE.name : null) : !brainReady(brain) ? null : brain.kind === 'livliv' ? SITE.name : brain.model,
    ai: ai.map((c) => ({ name: c.name, voice: voiceRoute(c, speech), muted: c.muted })),
    face: me ? { name: me.name, tracking: actor?.inputPhase === 'on' && !!actor.tracking?.face, calibrated: !!actor && actor.calibratedAt > 0 } : null,
    partner, hear: livliv.voice || asrReady(speech), microphone: !!actor?.micActive,
    phone: { here: features.tracking, on: currentMotion().active },
    twitch: { status: chat.status, channel: chat.channel },
    game: { here: features.games, engine, reason: engineReason(engine, ai.length) },
    realtime: { ready: !!(realtime.key && realtime.base && realtime.model), provider: realtime.provider === 'openai' ? 'OpenAI' : '阿里云百炼' },
    voicebox: {
      here: voiceboxHere(), on: voicebox.status === 'on' && voiceboxReady(),
      profile: speech.provider === 'voicebox' && ai[0] && voiceRoute(ai[0], speech) === 'api' ? profileName(apiVoice(ai[0], speech, cast)) : undefined,
    },
  }
  return checklist(goal, context)
}
