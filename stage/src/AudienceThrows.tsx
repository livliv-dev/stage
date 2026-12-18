// The audience panel's 观众投喂 (throws.ts), in the order a first stream needs it: on, what throws how many (each with
// a 试一下 that counts as a real one), the buttons to throw one or stop, then at whom, which props, the reaction, the
// limits.
import { useEffect, useState } from 'react'
import { PartyPopper } from 'lucide-react'
import { actors, onActors } from './actors'
import { useChat } from './danmaku'
import { getLocale, tr } from './i18n'
import { openOutput, outputOpen } from './link'
import { participants, store, useScene } from './scene'
import { hitExpression, HIT_ACTIONS, PROP_IDS, readThrows, VOLLEY, type Ask, type HitAction, type ThrowSettings } from './throwPlan'
import { propName, propUrl } from './throwProps'
import { resumeThrows, stopThrows, throwsName, tryThrow, useThrows } from './throws'

const MOVES: Record<HitAction, () => string> = { flinch: () => tr('吓一跳'), tilt: () => tr('歪头'), shake: () => tr('摇头'), hop: () => tr('跳一下'), nod: () => tr('点头'), none: () => tr('不动') }

function Count({ label, value, min = 1, max = VOLLEY, set }: { label: string; value: number; min?: number; max?: number; set: (n: number) => void }) {
  return <label className="field"><span>{label}</span><input type="number" min={min} max={max} value={value} onChange={(e) => { const n = +e.target.value; if (Number.isInteger(n) && n >= min && n <= max) set(n) }} /></label>
}

export function AudienceThrows() {
  const { scene } = useScene(), s = readThrows(scene.talk.throws), live = useThrows(), chat = useChat(), name = throwsName()
  const [open, setOpen] = useState(s.on)
  const [word, setWord] = useState(s.command.word), [copied, setCopied] = useState(false)
  const [output, setOutput] = useState(outputOpen())
  const [, redraw] = useState(0)
  useEffect(() => onActors(() => redraw((n) => n + 1)), [])
  useEffect(() => { const timer = setInterval(() => setOutput(outputOpen()), 500); return () => clearInterval(timer) }, [])
  const cast = participants(scene).filter((c) => !c.remote)
  const target = cast.find((c) => c.id === s.character) ?? cast[0]
  const actor = target && actors.get(target.id)
  const expressions = actor && actor.format !== 'png' ? actor.player.expressions : []
  const set = (p: Partial<ThrowSettings>) => store.setTalk({ throws: { ...s, ...p } })
  // a result is shown by the button that asked for it: its row, or the buttons at the top
  const [asked, setAsked] = useState<string | null>(null)
  const test = (a: Ask, row: string, said?: (count: number) => string) => { setAsked(row); tryThrow(a, undefined, said) }
  const noteFor = (row: string) => asked === row && live.note && !live.paused ? <p className={'hint ' + (live.note.ok ? 'ok' : 'error')} role="status">{live.note.text}</p> : null
  const copy = () => {
    const parts = [
      s.cheer.on && tr('Cheer 每 {0} Bits 投喂 {1} 个', s.cheer.bits, s.cheer.count),
      s.sub.on && tr('订阅投喂 {0} 个', s.sub.count),
      s.gift.on && tr('送订阅每份投喂 {0} 个', s.gift.count),
      s.command.on && tr('发 {0} 投喂 {1} 个（每人 {2} 秒 1 次）', s.command.word, s.command.count, s.perViewer),
    ].filter(Boolean)
    void navigator.clipboard?.writeText(tr('投喂 {0}：', target?.name ?? '') + parts.join(' · ')).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }, () => {})
  }
  return <details className="audience-throws" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
    <summary><PartyPopper size={14} />{name}{s.on && live.paused && <span className="chip warn">{tr('已暂停')}</span>}</summary>
    {/* stop is beside the switch, where a streamer looks first when something goes wrong on air */}
    <div className="throw-switch">
      <label className="switch"><span>{tr('启用{0}', name)}</span><input type="checkbox" checked={s.on} onChange={(e) => { set({ on: e.target.checked }); if (e.target.checked) resumeThrows() }} /><i /></label>
      {s.on && cast.length > 0 && (live.paused ? <button onClick={resumeThrows}>{tr('继续')}</button> : <button onClick={stopThrows}>{tr('停下')}</button>)}
    </div>
    <p className="hint">{tr('观众 Cheer、订阅或发口令时，小道具会飞向角色，角色会有反应')}</p>
    {s.on && <>
      {!cast.length ? <p className="hint warn">{tr('先添加角色')}</p> : <>
        {live.paused && <p className="hint warn" role="status">{tr('已暂停：不再投喂，点「继续」再开始')}</p>}
        {chat.status !== 'on' && <p className="hint warn">{tr('先连接 Twitch：连上以后才收得到 Cheer 和订阅')}</p>}
        {output ? <p className="hint ok" role="status">{tr('输出窗口已打开')}</p> : <p className="hint warn">{tr('OBS 里还看不到：输出窗口没开')} <button className="link" onClick={() => openOutput(scene.width, scene.height, scene.background === 'transparent')}>{tr('打开输出窗口')}</button></p>}
        <h4>{tr('什么时候投喂')}</h4>
        <div className={chat.status === 'on' ? 'when' : 'when muted'}>
          <div className="audience-rule">
            <div className="audience-rule-head"><label className="switch"><span>{tr('Cheer（Bits）')}</span><input type="checkbox" checked={s.cheer.on} onChange={(e) => set({ cheer: { ...s.cheer, on: e.target.checked } })} /><i /></label><button disabled={!s.cheer.on || live.paused} onClick={() => test({ kind: 'cheer', bits: s.cheer.bits }, 'cheer', (n) => tr('模拟 {0} Bits Cheer：已投喂 {1} 个', s.cheer.bits, n))}>{tr('试一下')}</button></div>
            {noteFor('cheer')}
            <div className="pair"><Count label={tr('每多少 Bits')} value={s.cheer.bits} max={100_000} set={(bits) => set({ cheer: { ...s.cheer, bits } })} /><Count label={tr('投喂几个')} value={s.cheer.count} set={(count) => set({ cheer: { ...s.cheer, count } })} /></div>
          </div>
          <div className="audience-rule">
            <div className="audience-rule-head"><label className="switch"><span>{tr('订阅 / 续订')}</span><input type="checkbox" checked={s.sub.on} onChange={(e) => set({ sub: { ...s.sub, on: e.target.checked } })} /><i /></label><button disabled={!s.sub.on || live.paused} onClick={() => test({ kind: 'sub' }, 'sub', (n) => tr('模拟一次订阅：已投喂 {0} 个', n))}>{tr('试一下')}</button></div>
            {noteFor('sub')}
            <Count label={tr('投喂几个')} value={s.sub.count} set={(count) => set({ sub: { ...s.sub, count } })} />
          </div>
          <div className="audience-rule">
            <div className="audience-rule-head"><label className="switch"><span>{tr('送订阅')}</span><input type="checkbox" checked={s.gift.on} onChange={(e) => set({ gift: { ...s.gift, on: e.target.checked } })} /><i /></label><button disabled={!s.gift.on || live.paused} onClick={() => test({ kind: 'gift', count: 5 }, 'gift', (n) => tr('模拟送 {0} 份订阅：已投喂 {1} 个', 5, n))}>{tr('试一下')}</button></div>
            {noteFor('gift')}
            <Count label={tr('每份投喂几个（一次最多 {0} 个）', VOLLEY)} value={s.gift.count} set={(count) => set({ gift: { ...s.gift, count } })} />
          </div>
          <div className="audience-rule">
            <div className="audience-rule-head"><label className="switch"><span>{tr('弹幕口令')}</span><input type="checkbox" checked={s.command.on} onChange={(e) => set({ command: { ...s.command, on: e.target.checked } })} /><i /></label><button disabled={!s.command.on || live.paused} onClick={() => test({ kind: 'command' }, 'command', (n) => tr('模拟一条口令：已投喂 {0} 个', n))}>{tr('试一下')}</button></div>
            {noteFor('command')}
            <div className="pair">
              <label className="field"><span>{tr('口令')}</span><input maxLength={40} value={word} onChange={(e) => { setWord(e.target.value); if (e.target.value.trim()) set({ command: { ...s.command, word: e.target.value } }) }} onBlur={() => setWord(readThrows(store.get().talk.throws).command.word)} /></label>
              <Count label={tr('投喂几个')} value={s.command.count} set={(count) => set({ command: { ...s.command, count } })} />
            </div>
          </div>
        </div>
        <div className="throw-buttons">
          <button disabled={live.paused} onClick={() => test({ kind: 'manual' }, 'manual')}>{tr('投喂一个')}</button>
        </div>
        {noteFor('manual')}
        <label className="field spaced"><span>{tr('投喂谁')}</span><select value={target?.id} onChange={(e) => set({ character: e.target.value })}>{cast.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <div className="field"><span>{tr('投喂什么')}</span><div className="props">{PROP_IDS.map((id) => {
          const on = s.props.includes(id)
          return <button key={id} className={on ? 'on' : ''} aria-pressed={on} disabled={on && s.props.length === 1} onClick={() => set({ props: on ? s.props.filter((p) => p !== id) : PROP_IDS.filter((p) => p === id || s.props.includes(p)) })}><img src={propUrl(id)} alt="" />{propName(id)}</button>
        })}</div></div>
        <h4>{tr('收到以后')}</h4>
        <div className="pair">
          <label className="field"><span>{tr('动作')}</span><select value={s.action} onChange={(e) => set({ action: HIT_ACTIONS.find((a) => a === e.target.value) ?? s.action })}>{HIT_ACTIONS.map((a) => <option key={a} value={a}>{MOVES[a]()}</option>)}</select></label>
          <label className="field"><span>{tr('表情')}</span><select value={hitExpression(s.expression, expressions.map((e) => e.id)) ?? ''} disabled={!expressions.length} onChange={(e) => set({ expression: e.target.value || null })}>
            <option value="">{tr('不换表情')}</option>
            {expressions.map((e) => <option key={e.id} value={e.id}>{e.labels?.[getLocale()] ?? e.labels?.en ?? e.label}</option>)}
          </select></label>
        </div>
        <h4>{tr('不刷屏')}</h4>
        <div className="pair">
          <Count label={tr('屏幕上最多几个')} value={s.most} max={20} set={(most) => set({ most })} />
          <Count label={tr('同一位观众的口令间隔（秒）')} value={s.perViewer} min={0} max={600} set={(perViewer) => set({ perViewer })} />
        </div>
        <button className="link copy-help" onClick={copy}>{copied ? tr('已复制') : tr('复制给观众的说明')}</button>
      </>}
    </>}
  </details>
}
