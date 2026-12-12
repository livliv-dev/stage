// After the demo on livliv.ai/stage, signed out (trial.ts): 和他们聊聊 starts the free trial with the same characters;
// stopped, it goes on (接着聊) or the demo plays again; its lines used, three ways to go on: sign up, your own key, the
// desktop app. Without the trial (closed, signed in, another stage), the demo's own two: 再看一次 and 用你的模型重来一遍.
import { useRef } from 'react'
import { Bot, Download, LoaderCircle, MessageCircle, Play, UserPlus } from 'lucide-react'
import { showDesktopNotice } from '../DesktopNotice'
import { talk } from '../conversation'
import { signUpUrl } from '../host'
import { tr } from '../i18n'
import { participants, useScene } from '../scene'
import { beginTrial, endTrial, trialOffered, useTrial } from '../trial'

export function TrialBar({ onOwnModel }: { onOwnModel: () => void }) {
  const { scene } = useScene(), trial = useTrial(), box = useRef<HTMLDivElement>(null)
  const again = <button onClick={() => { endTrial(); talk.start() }}><Play size={14} />{tr('再看一次')}</button>
  const ownModel = <button className="demo-own-model" onClick={onOwnModel}><Bot size={14} /><span>{tr('用你的模型重来一遍')}</span></button>
  const usedUp = trial.status !== null && trial.left === 0
  const offered = trialOffered(participants(scene))
  // the new conversation the trial starts: the demo's lines are left behind (the site gave none of them)
  const start = () => { talk.detach(); talk.start() }
  return <>
    {trial.on && !usedUp ? <>
      <button className="primary" onClick={() => talk.start()}><MessageCircle size={14} />{tr('接着聊（还剩 {0} 句）', trial.left ?? 0)}</button>
      {again}
    </> : usedUp ? <>
      <span className="trial-done">{tr('免费的 {0} 句聊完了', trial.status?.lines ?? 30)}</span>
      <a className="button primary" href={signUpUrl()}><UserPlus size={14} />{tr('注册接着聊')}</a>
      <button onClick={onOwnModel}><Bot size={14} />{tr('填自己的 key')}</button>
      <button onClick={showDesktopNotice}><Download size={14} />{tr('下载桌面版')}</button>
      {again}
    </> : offered ? <>
      <button className="primary" disabled={trial.starting} onClick={() => void beginTrial(box.current!, start)}>
        {trial.starting ? <LoaderCircle size={14} className="spin" /> : <MessageCircle size={14} />}{tr('和他们聊聊（免费 {0} 句）', trial.left ?? trial.status?.lines ?? 30)}</button>
      {again}
      {ownModel}
    </> : <>
      <button className="primary" onClick={() => talk.start()}><Play size={14} />{tr('再看一次')}</button>
      {/* after the demo: the same characters, with a model of one's own (its form, then the checklist and its start) */}
      {ownModel}
    </>}
    {/* Turnstile's check, shown only when it needs a click */}
    <div ref={box} className="trial-check" />
  </>
}

/** what the trial has to say under the console: why it didn't start, a message of yours it didn't pass on */
export function TrialNote() {
  const trial = useTrial()
  if (trial.error) return <p className="talk-err" role="alert">{trial.error}</p>
  if (trial.on && trial.note) return <p className="talk-err talk-note" role="status">{trial.note}</p>
  return null
}
