// The console under the stage. Before a start: the topic (和角色聊天 started by you: your first line, which Enter or the
// button sends as the chat's start, and the topic in the start options), the start's three rows and its button; while
// one runs, the topic stays above what you say; after the demo,
// watching it again or 用你的模型重来一遍 (the checklist). Once started: what you say (as whom, typed, held to talk, or
// hands-free while that is on), 跳过这句, 暂停, 结束, the transcript and the memory. Under both, the status line. On
// livliv.ai/stage, signed out, the demo's end offers the free trial (TrialBar), and in it what you type is a viewer's
// message (up to 60 characters; no one to speak as, no memory).
import { useCallback, useEffect, useRef, useState } from 'react'
import { LoaderCircle, MessagesSquare, Mic, Pause, Phone, Play, Send, SkipForward, Square } from 'lucide-react'
import { tr } from '../i18n'
import { useBrainConfig, useLivLiv } from '../brain'
import { talk, useConversation } from '../conversation'
import { cancel as pttCancel, clearError as pttClear, press as pttPress, release as pttRelease, setHandsFree, stopHearing, usePtt } from '../ptt'
import { useRealtime } from '../realtime'
import { participants, store, useScene, type Goal } from '../scene'
import { asrReady, useActiveSpeech } from '../voiceApi'
import { StartButton, StartRows } from './StartBar'
import { optionsOf } from './goals'
import { firstLineStart } from './start'
import { StatusLine } from './StatusLine'
import { TrialBar, TrialNote } from './TrialBar'
import { useTrial } from '../trial'

export type ConsoleProps = {
  goal: Goal; partner: boolean; optionsOpen: boolean
  onOptions: () => void; onChecklist: () => void; onStart: (firstLine?: string) => Promise<boolean>; onBlocked: (reason: string) => void; onOwnModel: () => void
  onModel: () => void; onVoice: () => void; onRoom: () => void; onRealtime: () => void; onLog: () => void; onMemory: () => void
}

export function Console({ goal, partner, optionsOpen, onOptions, onChecklist, onStart, onBlocked, onOwnModel, onModel, onVoice, onRoom, onRealtime, onLog, onMemory }: ConsoleProps) {
  const { scene } = useScene(), conv = useConversation(), ptt = usePtt(), livliv = useLivLiv(), speech = useActiveSpeech(), brain = useBrainConfig(), realtime = useRealtime()
  const trial = useTrial(), inTrial = brain.kind === 'demo' && trial.on
  const hear = livliv.voice || asrReady(speech)
  useEffect(() => { if (ptt.automatic && !hear) stopHearing() }, [hear, ptt.automatic])
  const [mine, setMine] = useState(''), input = useRef<HTMLInputElement>(null), [first, setFirst] = useState('')
  const typed = brain.kind !== 'demo' && firstLineStart(goal, optionsOf(scene.talk, goal, partner))
  const start = () => {
    const line = typed ? first : ''
    void onStart(line).then((ok) => { if (ok && line) setFirst((now) => now === line ? '' : now) })
  }
  // Clear a preserved first line once the chat resumes after configuring a model.
  useEffect(() => { if (conv.running) setFirst('') }, [conv.running])
  useEffect(() => { if (conv.waiting) input.current?.focus() }, [conv.waiting])
  const measure = useConsoleHeight()
  const yours = participants(scene).filter((c) => c.lines === 'me')
  const as = conv.waiting ?? (yours.some((c) => c.id === conv.as) || conv.as === 'narrator' ? conv.as : yours[0]?.id ?? 'narrator')
  const send = async () => { const text = mine; if (await talk.say(text) !== false) setMine((now) => now === text ? '' : now) }
  const live = conv.running && conv.mode === 'live', inRealtime = conv.running && conv.mode === 'realtime'
  const status = <StatusLine goal={goal} partner={partner} onModel={onModel} onVoice={onVoice} onAudience={live ? onRoom : onOptions} onChecklist={onChecklist} onRealtime={onRealtime} />
  const errors = <>
    {(conv.error || ptt.error) && <p className="talk-err">{conv.error || ptt.error}</p>}
    {/* why a chat or a 对谈 stopped by itself (its limit; on AIRI, its character or its model changed); the 直播间 and
        call cards say why theirs stopped */}
    {!conv.running && !conv.error && !ptt.error && conv.ended && (conv.mode === 'chat' || conv.mode === 'conversation') && <p className="talk-err talk-note" role="status">{conv.ended}</p>}
    {conv.storageError && <p className="talk-err" role="alert">{conv.storageError}</p>}
    <TrialNote />
  </>
  if (!conv.running) return <div className="console next" ref={measure} onPointerDown={(e) => e.stopPropagation()}>
    <div className="talkbar run-bar">
      {typed ? <input className="first-line" value={first} placeholder={tr('说点什么…')} aria-label={tr('你说的话')} onChange={(e) => setFirst(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && first.trim()) start() }} />
        : <input className="topic" value={scene.topic} placeholder={tr('话题，比如：周末去哪儿玩')} aria-label={tr('话题')} onChange={(e) => store.set({ topic: e.target.value })} />}
      {brain.kind === 'demo' ? <TrialBar onOwnModel={onOwnModel} /> : <>
        <StartRows goal={goal} partner={partner} open={optionsOpen} onToggle={onOptions} />
        <StartButton goal={goal} partner={partner} onStart={start} onBlocked={onBlocked} />
        {goal === 'chat' && <button className="icon" title={tr('实时通话')} aria-label={tr('实时通话')} onClick={onRealtime}><Phone size={15} /></button>}
      </>}
      <button className="icon" title={tr('对话记录')} aria-label={tr('对话记录')} onClick={onLog}><MessagesSquare size={16} />{conv.lines.length > 0 && <em>{conv.lines.length}</em>}</button>
    </div>
    {/* push to talk (the ` key) before a start: what it is doing, and a way to end it */}
    {ptt.phase !== 'idle' && <p className="handsfree-status" role="status">{tr(ptt.phase === 'listening' ? '正在听…' : ptt.phase === 'opening' ? '正在打开麦克风…' : '正在识别…')}
      <button onClick={ptt.phase === 'listening' ? () => void pttRelease() : pttCancel}>{tr(ptt.phase === 'listening' ? '结束语音输入' : '取消')}</button></p>}
    {status}
    {errors}
  </div>
  const closed = inRealtime && (realtime.phase === 'connecting' || conv.paused)
  return <div className="console next running" ref={measure} onPointerDown={(e) => e.stopPropagation()}>
    {/* the topic stays at hand: the next line is made with it (a call takes it when it starts) */}
    {!inRealtime && <div className="talkbar run-bar topic-bar"><input className="topic" value={scene.topic} placeholder={tr('话题，比如：周末去哪儿玩')} aria-label={tr('话题')} onChange={(e) => store.set({ topic: e.target.value })} /></div>}
    <div className={`talkbar say-bar${conv.waiting ? ' waiting' : ''}`}>
      {!inTrial && (yours.length > 0 || conv.mode === 'conversation') && <select className="as" value={as} aria-label={tr('以谁的身份说')} disabled={!!conv.waiting} onChange={(e) => talk.setAs(e.target.value)}>
        {yours.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="narrator">{tr('旁白')}</option>
      </select>}
      <input ref={input} value={mine} disabled={closed} aria-label={tr('你说的话')} maxLength={inTrial ? 60 : undefined} placeholder={tr(inTrial ? '对他们说点什么…' : ptt.phase === 'listening' ? ptt.automatic ? '正在听，停顿后自动发送' : '正在听，松开就说出去' : ptt.phase === 'recognizing' ? '正在识别…' : conv.waiting ? '轮到你了' : '说点什么…')} onChange={(e) => { setMine(e.target.value); pttClear() }}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) void send() }} />
      <button className="icon" title={tr('说')} aria-label={tr('说')} disabled={!mine.trim() || closed} onClick={() => void send()}><Send size={15} /></button>
      {!ptt.automatic && <button className={`hold mic ${ptt.phase}`} aria-label={tr('按住说话')} disabled={!hear || inRealtime || ptt.phase === 'recognizing'} style={{ ['--level' as string]: ptt.level }}
        title={tr(ptt.phase === 'recognizing' ? '正在识别，Esc 取消' : hear ? '也可以按住 ` 键' : '需要语音识别')}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); void pttPress() }} onPointerUp={() => void pttRelease()} onPointerCancel={pttCancel} onContextMenu={(e) => e.preventDefault()}>
        {ptt.phase === 'recognizing' ? <LoaderCircle size={15} className="spin" /> : <Mic size={15} />}{tr('按住说话')}</button>}
      {(ptt.automatic || (hear && !inRealtime && conv.mode !== 'conversation')) && <button className={`handsfree${ptt.automatic ? ' on' : ''}`} aria-label={tr('免按键语音')} aria-pressed={ptt.automatic}
        title={tr('建议戴耳机')} onClick={() => void setHandsFree(!ptt.automatic)}>{tr(ptt.automatic ? '关闭免按键' : '免按键')}</button>}
      {conv.waiting && <button onClick={talk.skip}><SkipForward size={14} />{tr('这次不说')}</button>}
      {!conv.waiting && !inRealtime && <button onClick={talk.next}><SkipForward size={14} />{tr('跳过这句')}</button>}
      {conv.paused ? <button onClick={talk.resume} disabled={inRealtime && realtime.phase === 'connecting'}><Play size={14} />{tr('继续')}</button> : <button onClick={talk.pause} disabled={inRealtime && realtime.phase === 'connecting'}><Pause size={14} />{tr('暂停')}</button>}
      <button className="danger" onClick={() => { pttCancel(); talk.stop() }}><Square size={13} />{tr('结束')}</button>
      <button className="icon" title={tr('对话记录')} aria-label={tr('对话记录')} onClick={onLog}><MessagesSquare size={16} />{conv.lines.length > 0 && <em>{conv.lines.length}</em>}</button>
      {!inTrial && <button className="console-memory" onClick={onMemory}>{tr('记忆')}</button>}
    </div>
    {ptt.automatic && <p className="handsfree-status" role="status">{tr(conv.paused ? '已暂停收音' : '免按键 · Esc 关闭')}</p>}
    {status}
    {errors}
  </div>
}

/** the console's height as --console-h, for what sits above it on a phone: the character sheet and the cards */
function useConsoleHeight() {
  const watch = useRef<ResizeObserver | null>(null)
  return useCallback((el: HTMLDivElement | null) => {
    watch.current?.disconnect(); watch.current = null
    if (!el || typeof ResizeObserver === 'undefined') return
    watch.current = new ResizeObserver(() => document.documentElement.style.setProperty('--console-h', `${Math.ceil(el.getBoundingClientRect().height)}px`))
    watch.current.observe(el)
  }, [])
}
