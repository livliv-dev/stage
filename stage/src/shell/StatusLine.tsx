// The console's status line: small tags for where things stand, each one a way to change it. 模型, 声音, 直播间,
// 引擎 (AIRI or the standard one, and why), and 公开对话 / 私聊: the scope the start would get, and the one place to
// choose private, which is offered only for 只有我 with no output on. Running, the
// session's own state joins them.
import { tr } from '../i18n'
import { brainReady, useBrainConfig, useLivLiv } from '../brain'
import { talk, useConversation } from '../conversation'
import { useChat } from '../danmaku'
import { participants, useScene, type Goal } from '../scene'
import { useActiveSpeech, voiceRoute } from '../voiceApi'
import { optionsOf } from './goals'
import { startGoesOut } from './start'
import { demoFor } from '../demo'
import { useTrial } from '../trial'
import { readiness } from './checks'
import { useChecks } from './useChecks'
import { SITE } from '../host'

function ChecklistTag({ goal, partner, onChecklist }: { goal: Goal; partner: boolean; onChecklist: () => void }) {
  const { ready, of } = readiness(useChecks(goal, partner))
  return <button className={`st-tag${ready === of ? ' ok' : ' need'}`} onClick={onChecklist}>{tr('准备清单')}<b className="num">{ready}/{of}</b></button>
}

export function StatusLine({ goal, partner, onModel, onVoice, onAudience, onChecklist, onRealtime }: { goal: Goal; partner: boolean; onModel: () => void; onVoice: () => void; onAudience: () => void; onChecklist?: () => void; onRealtime?: () => void }) {
  const { scene } = useScene(), brain = useBrainConfig(), speech = useActiveSpeech(), conv = useConversation(), chat = useChat()
  const ai = participants(scene).filter((c) => c.lines === 'ai' && !c.remote)
  const options = optionsOf(scene.talk, goal, partner)
  // the demo stays on after it has played (for 再看一次); with livliv.ai's text on, that is the model you have
  const livliv = useLivLiv()
  const trial = useTrial(), inTrial = brain.kind === 'demo' && trial.on
  const model = inTrial ? tr('免费试用') : brain.kind === 'demo' ? (livliv.text ? SITE.name : tr('演示')) : !brainReady(brain) ? null : brain.kind === 'livliv' ? SITE.name : brain.model
  // the demo's lines come with their own recorded voices
  const silent = brain.kind === 'demo' ? [] : ai.filter((c) => !c.muted && voiceRoute(c, speech) === 'none')
  // a conversation with the demo on is the demo: it counts its own lines
  const limit = (brain.kind === 'demo' && demoFor(participants(scene))?.script.lines.length) || conv.limit
  // the scope the session gets: public with any output on, and with what this start turns on itself (a 直播间, a recording)
  const goesOut = startGoesOut(goal, options)
  const scope = conv.running ? conv.scope : conv.output || goesOut ? 'public' : conv.chatScope
  return <div className="status-line" role="group" aria-label={tr('状态')}>
    <button className={`st-tag${model ? ' ok' : ' need'}`} onClick={onModel}>{tr('模型')}<b>{model ?? tr('需要设置')}</b></button>
    {ai.length > 0 && <button className={`st-tag${silent.length ? ' warn' : ' ok'}`} onClick={onVoice}>{tr('声音')}<b>{silent.length ? tr('只有字幕') : '✓'}</b></button>}
    {options.audience === 'live' && <button className="st-tag" onClick={onAudience}>{tr('直播间')}<b>{chat.status === 'on' ? `Twitch ${chat.channel}` : tr('不接弹幕')}</b></button>}
    {/* the one place to choose private: only with no output on (OBS, a recording, 好友联播, a 直播间) */}
    <button className={`st-tag scope-tag ${scope}`} aria-label={tr('对话范围')} disabled={conv.running || conv.output || goesOut}
      title={tr(conv.output ? '输出开着，只用公开对话' : goesOut ? (goal === 'video' ? '录视频时只用公开对话' : '对直播间时只用公开对话') : conv.running ? '对话范围' : '切换私聊 / 公开对话')}
      onClick={() => void talk.setScope(scope === 'private' ? 'public' : 'private')}>{tr(scope === 'public' ? '公开对话' : '私聊')}</button>
    {conv.running && (conv.mode === 'realtime'
      ? <button className="st-tag live" role="status" onClick={onRealtime}>{tr('实时通话中')}<b className="num">{`${conv.generations}/${conv.generationLimit}`}</b></button>
      : <span className="st-tag live" role="status">{tr(conv.paused ? '已暂停' : conv.waitingAudience ? '等待弹幕' : conv.waitingInput ? '等你说话' : conv.thinking ? '正在思考' : '回应中')}<b className="num">{inTrial ? tr('还剩 {0} 句', trial.left ?? 0) : conv.mode === 'conversation' ? `${conv.turns}/${limit}` : `${conv.generations}/${conv.generationLimit}`}</b></span>)}
    {!conv.running && onChecklist && <ChecklistTag goal={goal} partner={partner} onChecklist={onChecklist} />}
  </div>
}
