// The one start: a goal and its options, run as one of today's sessions (shell/goals.ts says which, and
// shell/startCalls.ts with which arguments).
import { talk } from '../conversation'
import { brainReady, livlivNow, loadBrainConfig, playDemo } from '../brain'
import { demoFor } from '../demo'
import { features } from '../core/platform'
import { tr } from '../i18n'
import { asrReady, activeSpeech, voiceRoute } from '../voiceApi'
import { participants, store, type Goal } from '../scene'
import { rec, recording } from '../recording'
import { setHandsFree } from '../ptt'
import { needsModel, startPlan, type StartOptions, type StartPlan, type StartStage } from './goals'
import { liveSetup } from './liveSetup'
import { startCalls, type StartInput } from './startCalls'

const stageNow = (): StartStage => ({ cast: participants(store.get()), hear: livlivNow().voice || asrReady(activeSpeech()) })

/** what the stage offers a start now */
export const planNow = (goal: Goal, options: StartOptions): StartPlan => startPlan(goal, options, stageNow())

/** the model the AI characters would think with now: one of your own, ready; or the demo, with lines for this cast */
export function modelNow() {
  const config = loadBrainConfig(), demo = config.kind === 'demo'
  // the demo, played and still on (for 再看一次): with livliv.ai's text on, that is the model a start uses (startGoal)
  return { ready: demo ? livlivNow().text : brainReady(config), demoLines: demo && !!demoFor(participants(store.get())) }
}

/** a start that has to ask for a model first: its button says 设置模型, and it starts nothing until there is one */
export const modelFirst = (goal: Goal, options: StartOptions) => needsModel(planNow(goal, options), modelNow())

/** thrown by startGoal before it starts anything (a recording above all) when there is no model to start with */
export class NeedsModel extends Error {}

/** what a start would be given now */
export function startInput(goal: Goal, options: StartOptions, firstLine = ''): StartInput {
  const ai = participants(store.get()).filter((c) => c.lines === 'ai' && !c.remote).map((c) => ({ id: c.id, remote: c.remote, muted: c.muted, voice: voiceRoute(c) }))
  return { goal, options, firstLine, stage: stageNow(), ai, brain: loadBrainConfig(), features, live: liveSetup.get() }
}

/** starts it; an error in words when it can't. A first line (和角色聊天's, typed before the start) starts the chat with
 *  that line as your first message */
export async function startGoal(goal: Goal, options: StartOptions, firstLine = '') {
  const calls = startCalls(startInput(goal, options, firstLine))
  if ('blocked' in calls) throw new Error(tr(calls.blocked, ...(calls.args ?? [])))
  if (modelFirst(goal, options)) throw new NeedsModel(tr('设置模型'))
  // a start of your own after the demo, with livliv.ai's text on: its lines, not the demo's again
  if (loadBrainConfig().kind === 'demo' && livlivNow().text) playDemo(false)
  if (calls.record) {
    await rec.start(calls.record)
    // a recording that couldn't start (the microphone refused, no way to make the video here): said, nothing started
    if (recording().phase === 'error') throw new Error(recording().error)
  }
  const call = calls.call
  if (call?.kind === 'conversation') talk.start()
  else if (call?.kind === 'chat') { if (call.firstLine) await talk.say(call.firstLine, { chat: true }); else await talk.startChat() }
  else if (call?.kind === 'live') talk.startLive(call.options)
  if (calls.handsFree) await setHandsFree(true)
}

/** 和角色聊天 started by you: the console's field takes your first line, not a topic */
export const firstLineStart = (goal: Goal, options: StartOptions) => goal === 'chat' && options.audience === 'me' && options.you !== 'none'

/** what a start would turn on that makes it public: a 直播间, a recording */
export const startGoesOut = (goal: Goal, options: StartOptions) => options.audience === 'live' || goal === 'video'

/** speech recognition a start would pay for with points: holding to talk or hands-free while livliv.ai's voices are
 *  on (its recognition charges each utterance). Space starts nothing that pays */
export const paidHearing = (options: StartOptions) => (options.you === 'hold' || options.you === 'handsfree') && livlivNow().voice
