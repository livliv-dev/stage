// LivLiv Stage. Edit mode: the top bar (name, edit / show, undo, templates, files, AI), the tools on the left (add
// things), the panel on the right (the selected item; with nothing selected, the stage and its layers), at the bottom
// the cast (who is in the conversation, and in what state) over the console (topic, run, your line). ⌘\ folds the
// right panel away. Show mode: only the stage; moving the mouse brings back a small control bar for a moment.
// The parts live in shell/ (TopBar, Rail, Cast, Console, the cards); which card is open is the ui store's (shell/ui.ts).
import { keysOf } from './core/prefs'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { playDemo } from './brain'
import { conversation, talk, useConversation } from './conversation'
import { Panel, PanelTab } from './Inspector'
import { characters, hadSaved, participants, store, useScene, type Goal } from './scene'
import { controlSettings } from './workflow'
import { Stage, type Insets, type MenuAt, type Zoom } from './Stage'
import { OutputPanel } from './OutputPanel'
import { connectDesktop } from './desktop'
import { ageGate, refresh, setAge, watchSiteCards } from './livliv'
import { cancel as pttCancel, holdKey } from './ptt'
import { buildTemplate, TEMPLATES, type TemplateId } from './templates'
import { demoFor } from './demo'
import { connectNetworkTracking } from './networkTracking'
import { connectAudienceActions } from './audienceControl'
import { connectThrows } from './throws'
import { tr, useLocale } from './i18n'
import { features } from './core/platform'
import { linkedAs, linkedId, openLinked } from './entry'
import { PhoneIntro } from './SiteIntro'
import { closeGuestGate, GuestGate, useGuestGate } from './GuestGate'
import { closeDesktopNotice, DesktopNotice, showDesktopNotice, useDesktopNotice } from './DesktopNotice'
import { beginDemo, ensureTrio } from './shell/demoStart'
import { StartPage } from './shell/StartPage'
import { Checklist, type Fix } from './shell/Checklist'
import { StartOptionsCard } from './shell/StartBar'
import { Console } from './shell/Console'
import { loadRealtime, realtimeCredentials } from './realtime'
import { GOAL_TEMPLATE, GOALS, goalOf, goalOptions, optionsOf } from './shell/goals'
import { recording } from './recording'
import { askBeforeLeaving, wouldLose } from './leaving'
import { watchAppUpdate } from './appUpdate'
import { UpdateNote } from './shell/UpdateNote'
import { NeedsModel, paidHearing, startGoal, startGoesOut } from './shell/start'
import { endLive } from './shell/liveSetup'
import { showCardPage } from './shell/cardPage'
import { connectCharacterKeys } from './characterKeys'
import { connectOutputFeed } from './outputFeed'
import { connectNeuro } from './neuroBridge'
import { ui, useUi } from './shell/ui'
import { useNarrow, useShortcuts, useSmall } from './shell/hooks'
import { TopBar } from './shell/TopBar'
import { Rail, AddCharacter } from './shell/Rail'
import { Cast, SoloStatus } from './shell/Cast'
import { ShowControls } from './shell/ShowControls'
import { RecordCard } from './shell/RecordCard'
import { AgeDialog, ContextMenu, CrowdNotice, DemoLoading, Help, Kept } from './shell/Overlays'
import { handleStageDrop } from './shell/dropFiles'
import './chat.css'
import './shell/shell.css'

const LivePanel = lazy(() => import('./LivePanel').then((m) => ({ default: m.LivePanel })))
const RealtimePanel = lazy(() => import('./RealtimePanel').then((m) => ({ default: m.RealtimePanel })))
const CollabPanel = lazy(() => import('./CollabPanel').then((m) => ({ default: m.CollabPanel })))
const MixerPanel = lazy(() => import('./MixerPanel').then((m) => ({ default: m.MixerPanel })))
const GoLiveGuide = lazy(() => import('./GoLive').then((m) => ({ default: m.GoLiveGuide })))
const Transcript = lazy(() => import('./shell/Transcript').then((m) => ({ default: m.Transcript })))
const SettingsCard = lazy(() => import('./shell/SettingsCard').then((m) => ({ default: m.SettingsCard })))
// the settings card's code comes on first use: a slow link sees it coming, not a dimmed window
const SettingsLoading = () => <div className="card popover settings-loading" role="status"><LoaderCircle size={18} className="spin" />{tr('正在打开设置…')}</div>

const FOLDED = 'livliv-stage:panel-folded'

export default function App() {
  useLocale()
  const { mode, scene } = useScene()
  const hasAI = participants(scene).some((c) => c.lines === 'ai')
  const { pop, settingsTab, settingsModel, forStart, voiceSetup, back, detourBack, log, logView, castOpen, note, blankScene } = useUi()
  const [leftFolded, setLeftFolded] = useState(() => { try { const saved = localStorage.getItem('livliv-stage:left-folded'); return saved !== null ? saved === '1' : localStorage.getItem('livliv-stage:tools-folded') === '1' && localStorage.getItem('livliv-stage:cast-folded') === '1' } catch { return false } })
  const foldLeft = () => setLeftFolded((value) => { const next = !value; try { localStorage.setItem('livliv-stage:left-folded', next ? '1' : '') } catch { /* The preference still applies to this window. */ } return next })
  // the right panel folded to a tab (⌘\), remembered
  const [bare, setBareNow] = useState(() => { try { return localStorage.getItem(FOLDED) === '1' } catch { return false } })
  const setBare = (b: boolean | ((b: boolean) => boolean)) => setBareNow((x) => {
    const v = typeof b === 'function' ? b(x) : b
    try { localStorage.setItem(FOLDED, v ? '1' : '') } catch { /* private mode */ }
    return v
  })
  const [zoom, setZoom] = useState<Zoom>('fit')
  const resetLayout = () => {
    for (const key of keysOf(['layout'])) localStorage.removeItem(key)
    setBareNow(false); setLeftFolded(false); setZoom('fit')
  }
  const [menu, setMenu] = useState<MenuAt | null>(null)
  // livliv.ai/stage: a phone gets the demo to watch; a computer's first visit gets the demo's three on the stage and the
  // start page over them (none for a link to a character, which opens that one instead)
  const smallNow = useSmall(), phone = features.host === 'site' && smallNow
  // a page opened at a phone's size starts on show (the demo, the phone's intro); widened to a computer's size it goes
  // to editing once, and opens the character it was linked to. Narrowing never changes the mode: the editor and what is
  // open in it (a card, a key being typed, the selection) stay
  const phoneShow = useRef(phone)
  const firstVisit = features.host === 'site' && !phone && !hadSaved && !linkedId()
  // the site's 开播 (?c=<id>&as=face): its card, where the first-visit checklist goes
  const [goLive, setGoLive] = useState<string | null>(null)
  useEffect(() => { void refresh() }, [])  // the LivLiv account, if one is connected
  useEffect(() => watchSiteCards(), [])  // an account's own characters: their chat cards from the site
  // livliv.ai's text asks the site's age question once (brain.ts livlivFetch): answered here
  // (one question at a time: a second line asking while it is open waits for the same answer)
  const [ageAsk, setAgeAsk] = useState<((adult: boolean) => void) | null>(null)
  const agePending = useRef<Promise<boolean> | null>(null)
  useEffect(() => {
    ageGate.ask = () => agePending.current ??= new Promise<boolean>((resolve) => setAgeAsk(() => (adult: boolean) => { agePending.current = null; resolve(adult) }))
    return () => { ageGate.ask = null }
  }, [])
  const answerAge = async (adult: boolean) => {
    try { await setAge(adult) } catch { /* the line that asked says what went wrong */ }
    ageAsk?.(adult); setAgeAsk(null)
  }
  // the character the page was linked to (?c=<id>&as=…): opened as the editor starts (on a phone, once it is widened)
  const openLink = () => {
    const id = linkedId(), as = linkedAs()
    if (id) void openLinked(id, as).then(({ note, character }) => {
      if (note) ui.say(note)
      if (character && as === 'face') { setGoLive(character); setLeftFolded(false) }
      if (character && as === 'ai') { store.setTalk({ goal: 'live', ...goalOptions('live', false) }); ui.setPop('checklist') }
    })
  }
  useEffect(() => {
    if (phoneShow.current) store.setMode('show')
    if (features.host === 'site' && (phone || (!hadSaved && !linkedId()))) void ensureTrio().then(() => { store.select(null); if (phoneShow.current) store.setMode('show') }, () => {})
    if (!phone) openLink()
  }, [])  // eslint-disable-line react-hooks/exhaustive-deps
  // on the site, signing in or out happens on its own pages, maybe in another tab: asked again when this one is back
  useEffect(() => { if (!(features.host === 'site')) return; const again = () => void refresh(); addEventListener('focus', again); return () => removeEventListener('focus', again) }, [])
  useEffect(() => {
    if (phone || !phoneShow.current) return
    phoneShow.current = false
    if (store.mode() === 'show') store.setMode('edit')
    openLink()
  }, [phone])  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (firstVisit) ui.setPop('start') }, [])  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(connectDesktop, [])
  // the desktop app asks before it closes or reloads mid-recording, mid-video or live (leaving.ts)
  useEffect(() => features.host === 'desktop' ? askBeforeLeaving(() => wouldLose(recording().phase, conversation())) : undefined, [])
  useEffect(() => features.host === 'desktop' ? watchAppUpdate() : undefined, [])  // a newer release, the desktop app only (appUpdate.ts)
  useEffect(() => connectNeuro({ event: talk.externalEvent, dialogue: talk.externalDialogue, decide: talk.decideExternalAction, subscribeSpeech: talk.onSpeech }), [])
  const profilesKey = participants(scene).filter((character) => character.lines === 'ai' && !character.remote).map((character) => character.profileId ?? character.id).sort().join(',')
  useEffect(() => { const controller = new AbortController(); void talk.restore(controller.signal); return () => controller.abort() }, [profilesKey])
  useEffect(connectAudienceActions, [])
  useEffect(connectThrows, [])
  useEffect(connectNetworkTracking, [])
  useEffect(() => holdKey(), [])  // push to talk: hold `
  useEffect(connectCharacterKeys, [])  // 1-9 0 Q W E R T B (characterKeys.ts)
  useEffect(connectOutputFeed, [])
  // Choose the model before asking for a particular provider's account.
  const conv = useConversation()
  const pendingFirstLine = useRef('')
  const [blockedNotice, setBlockedNotice] = useState('')
  useEffect(() => { if (pop !== 'checklist' && blockedNotice) setBlockedNotice('') }, [pop, blockedNotice])
  // livliv.ai/stage: a visitor not signed in is asked to after three minutes (GuestGate.tsx)
  const gated = useGuestGate()
  // livliv.ai/stage in a browser on a computer: what the web version can't do and where the desktop app is
  // (DesktopNotice.tsx), opened only from the top bar's 下载桌面版 and the desktop-only links (OBS, Settings → General,
  // local models), never by itself. Not on a phone, in OBS, or in the desktop app showing the site (it is the desktop
  // app)
  const notice = useDesktopNotice()
  const onComputer = features.host === 'site' && !features.shell && !phone && !navigator.userAgent.includes('OBS/')
  const staged = scene.items.length > 0  // an empty stage shows the start page in its place
  const noticeShown = notice && staged && !pop && !gated && !ageAsk
  const openDesktopNotice = onComputer
    ? () => { ui.set({ forStart: false, settingsTab: 'general', back: null, pop: null }); showDesktopNotice() }
    : undefined
  useEffect(() => {
    if (!conv.needModel) return
    talk.modelAsked()
    // never a card over a recording that is going on: its stop button would be under it
    if (recording().phase === 'starting' || recording().phase === 'recording') { ui.say(tr('正在录制，停止后再设置文字模型')); return }
    // a phone on show keeps its own view, whose intro says a model is set up on a computer: the editor and its model
    // card are a computer's
    if (phone && store.mode() === 'show') return
    store.setMode('edit'); ui.openModels('chat', conv.modelIntent !== 'input' || !!pendingFirstLine.current)
  }, [conv.needModel])  // eslint-disable-line react-hooks/exhaustive-deps
  // a start that asked for a model first (start.ts NeedsModel): it goes on once one is set up, with the line typed
  const startAfterModel = useRef(false)
  useEffect(() => { if (pop !== 'settings') startAfterModel.current = false }, [pop])
  const continueAfterModel = () => {
    if (startAfterModel.current) { startAfterModel.current = false; void startNow(pendingFirstLine.current); return }
    if (conv.modelIntent === 'input' && pendingFirstLine.current) {
      const line = pendingFirstLine.current; pendingFirstLine.current = ''
      void startNow(line)
    } else if (conv.modelIntent === 'chat') void talk.startChat().catch(() => {})
    else if (conv.modelIntent === 'live') void startNow()
    else if (conv.modelIntent === 'conversation') talk.start()
  }
  // a live session ended: its game and window are not carried into the next
  const wasLive = useRef(false)
  useEffect(() => { const live = conv.running && conv.mode === 'live'; if (wasLive.current && !live) endLive(); wasLive.current = live }, [conv.running, conv.mode])
  const show = mode === 'show'
  // a phone or a narrow window: the stage full width, the console under it, cards over it
  const narrow = useNarrow()
  // what the stage is for (its goal), whether you play with an AI partner
  const ai = participants(scene).filter((c) => c.lines === 'ai' && !c.remote)
  const goal: Goal = goalOf(scene.talk, hasAI)
  const partner = goal === 'perform' && ai.length > 0
  // a goal picked: its stage (the template, unless your own characters are there) and its 准备清单
  const pickGoal = async (next: Goal, withPartner: boolean, fresh = false) => {
    const cast = participants(store.get()).filter((c) => !c.remote)
    // the demo's characters alone are no stage of yours: the goal's template takes their place
    const demo = demoFor(cast), demoCast = !!demo && Object.keys(demo.who).length === cast.length
    // from the Templates menu (fresh) the goal's template always: it is a template there
    if (fresh || !cast.length || demoCast) {
      await template(next === 'perform' && withPartner ? 'cohost' : GOAL_TEMPLATE[next])
      // the stage is named by what it is for
      store.set({ name: tr(GOALS.find((g) => g.id === next)!.label) })
    } else if (next === 'perform' && !cast.some((c) => c.lines === 'me') && (!withPartner || cast.length > 1)) {
      // 我来演 on a stage of AI characters: you perform one of them (the one picked, else the first; its card shows
      // it, where another can be chosen), rather than a partner's checklist with no one for you to perform. With a
      // partner asked for and one character on the stage, that one is the partner, and yours is added
      const mine = cast.find((c) => c.id === store.selected()) ?? cast[0]
      store.patch(mine.id, controlSettings('me'))
      store.select(mine.id)
    }
    store.setTalk({ goal: next, ...goalOptions(next, withPartner) })
    // on a phone the character sheet would cover the stage the list is about
    if (narrow) store.select(null)
    ui.setPop('checklist')
  }
  const startNow = async (firstLine = ''): Promise<boolean> => {
    ui.setPop(null)
    const trimmed = firstLine.trim()
    pendingFirstLine.current = trimmed
    try {
      await startGoal(goal, optionsOf(scene.talk, goal, partner), firstLine)
      pendingFirstLine.current = ''
      return true
    } catch (error) {
      // no model yet: its card, for this start, before anything has begun
      if (error instanceof NeedsModel) {
        // never a card over a recording that is going on (started without talk): its stop button would be under it
        if (recording().phase === 'starting' || recording().phase === 'recording') { ui.say(tr('正在录制，停止后再设置文字模型')); return false }
        store.setMode('edit'); ui.openModels('chat', true); startAfterModel.current = true; return false
      }
      ui.say((error as Error).message)
      return false
    }
  }
  // after the demo, the same characters with a model of one's own: they talk among themselves (和角色聊天, you only
  // watching), and the checklist says what is still needed
  // after the demo, a model of one's own: its form at once, then the checklist, where the same characters start
  const ownModel = () => { playDemo(false); store.setTalk({ goal: 'chat', audience: 'me', you: 'none' }); ui.openModels('chat', false, 'checklist') }
  // a phone: a character chosen closes the cast sheet (its card opens instead)
  const selectedId = store.selected()
  useEffect(() => { if (selectedId) ui.set({ castOpen: false }) }, [selectedId])
  const fix = (target: Fix) => {
    const select = (who: 'ai' | 'me') => { const c = participants(store.get()).find((x) => x.lines === who && !x.remote) ?? participants(store.get())[0]; if (c) store.select(c.id); setBare(false) }
    if (target === 'connect:model') ui.openModels('chat', false, 'checklist')
    else if (target === 'connect:speech') ui.openModels('speech', false, 'checklist')
    else if (target === 'connect:realtime') ui.openModels('realtime', false, 'checklist')
    // 实时通话 set up: its own card, where the call starts
    else if (target === 'realtime') { const rt = realtimeCredentials(loadRealtime()); if (rt.key && rt.base && rt.model) ui.setPop('realtime'); else ui.openModels('realtime', false, 'checklist') }
    else if (target === 'live-room') ui.detour('live')
    else if (target === 'character:who') { select('me'); showCardPage('who') }
    else if (target === 'character:voice') { select('ai'); showCardPage('persona') }
    else if (target === 'options') ui.detour('start-options')
    else ui.set({ settingsTab: 'general', pop: 'settings' })
  }
  useShortcuts({
    escape: () => { if (gated) closeGuestGate(); else if (menu) setMenu(null); else if (pop) ui.set({ forStart: false, pop: null }); else if (noticeShown) closeDesktopNotice(); else if (store.selected()) store.select(null); else if (store.mode() === 'show' && !phone) store.setMode('edit') },
    help: () => ui.toggle('help'),
    zoom: setZoom,
    bare: () => setBare((b) => !b),
    say: ui.say,
    // a key starts nothing that goes out (it opens the checklist) and no speech recognition paid with points
    start: () => { const options = optionsOf(scene.talk, goal, partner); if (startGoesOut(goal, options)) ui.setPop('checklist'); else if (paidHearing(options)) ui.say(tr('用积分识别语音时，请点按钮开始')); else startNow() },
  })
  // the stage's room: the same whatever is open (only ⌘\ changes it)
  // a phone: the stage above the intro card (or compact chat bar while chatting) at the bottom
  const insets: Insets = narrow && !show ? { top: 56, right: 8, bottom: 150, left: 8 } : show ? (phone ? { top: 12, right: 8, bottom: conv.running && conv.mode === 'chat' ? 140 : 360, left: 8 } : { top: 0, right: 0, bottom: 0, left: 0 }) : { top: 56, right: bare ? 80 : 312, bottom: hasAI ? 124 : 76, left: leftFolded ? 80 : 220 }
  const template = async (id: TemplateId) => {
    ui.setPop(null)
    // no question first: it can be undone, and the note says how
    try {
      const had = store.get().items.length > 0
      pttCancel(); talk.detach(); playDemo(false); store.replace(await buildTemplate(id)); store.select(characters(store.get())[0]?.id ?? null)  // a new scene starts a new conversation
      // 空白舞台: the start page goes, and the characters to add come up
      if (id === 'blank') ui.set({ blankScene: store.get().id, pop: 'add' })
      if (had) ui.say(tr("已换成「{0}」，⌘Z 可以换回来", tr(TEMPLATES.find((t) => t.id === id)!.label)))
    } catch (e) { ui.say((e as Error).message) }
  }
  const kept = ui.kept
  const dragDepth = useRef(0), [dropping, setDropping] = useState(false)
  const hasFiles = (e: React.DragEvent) => [...e.dataTransfer.types].includes('Files')
  const onDragEnter = (e: React.DragEvent) => { if (!hasFiles(e)) return; dragDepth.current++; setDropping(true) }
  const onDragOver = (e: React.DragEvent) => { if (!hasFiles(e)) return; e.preventDefault() }
  const onDragLeave = (e: React.DragEvent) => { if (!hasFiles(e)) return; dragDepth.current = Math.max(0, dragDepth.current - 1); if (dragDepth.current === 0) setDropping(false) }
  const onDrop = (e: React.DragEvent) => {
    dragDepth.current = 0; setDropping(false)
    if (e.defaultPrevented || !e.dataTransfer.files.length) return
    e.preventDefault()
    void handleStageDrop([...e.dataTransfer.files]).then((msg) => { if (msg) ui.say(msg) }, (err: unknown) => ui.say(err instanceof Error ? err.message : String(err)))
  }
  return (
    <div className={`app ${mode}${bare ? ' panels-folded' : ''}${hasAI ? '' : ' solo-mode'}${leftFolded ? ' tools-folded' : ''} next${narrow ? ' narrow' : ''}${narrow && castOpen ? ' cast-open' : ''}${store.selected() ? ' selected' : ''}`}
      onPointerDown={() => setMenu(null)} onDragEnter={onDragEnter} onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}>
      <Stage insets={insets} onMenu={setMenu} zoom={zoom} setZoom={setZoom} empty={narrow || blankScene === scene.id ? null : <StartPage onGoal={(g, p) => void pickGoal(g, p)} onTemplate={template} onAdd={() => ui.setPop('add')} />} />
      {show ? (phone ? <PhoneIntro onDemo={() => beginDemo()} /> : <ShowControls goal={goal} partner={partner} onStart={startNow} />) : <>
        <TopBar onTemplate={template} onGoal={(g) => void pickGoal(g, false, true)} onDesktop={openDesktopNotice} />
        <CrowdNotice insets={insets} />
        {noticeShown && <DesktopNotice />}
        <DemoLoading insets={insets} />
        <UpdateNote insets={insets} />
        <Rail folded={leftFolded} onFold={foldLeft} />
        {((pop === 'start' && (scene.items.length > 0 || blankScene === scene.id)) || (narrow && !scene.items.length && !pop && blankScene !== scene.id)) && <div className="start-overlay"><StartPage onGoal={(g, p) => void pickGoal(g, p)} onTemplate={template} onAdd={() => ui.setPop('add')} onClose={() => ui.setPop(null)} /></div>}
        {bare ? <PanelTab onOpen={() => setBare(false)} /> : <Panel onFold={() => setBare(true)} onAccount={ui.openAccount} onVoice={(id) => ui.openModels('speech', false, null, id)} />}
        {(!leftFolded || narrow) && <Cast onFriend={features.collab ? () => ui.toggle('collab') : undefined} friendOn={pop === 'collab'} guide={goLive ? <Suspense fallback={null}><GoLiveGuide id={goLive} onClose={() => setGoLive(null)} /></Suspense> : null} />}
        {(goal === 'perform' && !partner) || !ai.length ? <SoloStatus>{pop !== 'checklist' && scene.items.some((i) => i.kind === 'character') && <button className="st-tag solo-checks" onClick={() => ui.setPop('checklist')}>{tr('准备清单')}</button>}</SoloStatus>
          : <Console goal={goal} partner={partner} optionsOpen={pop === 'start-options'} onOptions={() => ui.toggle('start-options')} onChecklist={() => ui.toggle('checklist')} onStart={startNow}
            onBlocked={(reason) => { setBlockedNotice(reason); ui.setPop('checklist') }} onOwnModel={ownModel}
            onModel={() => ui.openModels('chat')} onVoice={() => fix('character:voice')} onRoom={() => ui.toggle('live')} onRealtime={() => ui.toggle('realtime')}
            onLog={() => ui.set((now) => ({ log: !now.log || now.logView === 'memory', logView: 'history' }))} onMemory={() => ui.set({ logView: 'memory', log: true })} />}
        {pop === 'checklist' && <Checklist goal={goal} partner={partner} blocked={blockedNotice || undefined} onStart={() => void startNow()} onFix={fix} onClose={() => ui.setPop(null)} />}
        {pop === 'start-options' && <StartOptionsCard goal={goal} partner={partner} onClose={() => ui.setPop(detourBack)} />}
        {kept('mixer') && <Kept on={pop === 'mixer'}><Suspense fallback={null}><MixerPanel onClose={() => ui.setPop(null)} onSettings={() => ui.openModels('speech', false, 'mixer')} /></Suspense></Kept>}
        {features.collab && kept('collab') && <Kept on={pop === 'collab'}><Suspense fallback={null}><CollabPanel onClose={() => ui.setPop(null)} onSettings={() => ui.openModels('speech', false, 'collab')} /></Suspense></Kept>}
        {kept('live') && <Kept on={pop === 'live'}><Suspense fallback={null}><LivePanel onClose={() => ui.setPop(detourBack)} /></Suspense></Kept>}
        {pop === 'realtime' && <Suspense fallback={null}><RealtimePanel onClose={() => ui.setPop(null)} onSettings={() => ui.openModels('realtime', false, 'realtime')} /></Suspense>}
        {log && <Suspense fallback={null}><Transcript view={logView} setView={(view) => ui.set({ logView: view })} onClose={() => ui.set({ log: false })} right={bare ? 80 : 324} /></Suspense>}
        {pop === 'add' && <AddCharacter left={228} onClose={() => ui.setPop(null)} onSignIn={() => ui.set({ settingsTab: 'account', pop: 'settings' })} />}
        {pop === 'settings' && <><div className="scrim" onPointerDown={ui.closeSettings} /><Suspense fallback={<SettingsLoading />}><SettingsCard key={voiceSetup ?? 'settings'} forVoice={voiceSetup} initialTab={settingsTab} initialModel={settingsModel} forStart={forStart} returns={back !== null} onContinue={continueAfterModel} onResetLayout={resetLayout} onAdd={() => ui.set({ forStart: false, pop: 'add' })} onDesktop={openDesktopNotice} onClose={ui.closeSettings} /></Suspense></>}
        {kept('record') && <Kept on={pop === 'record'}><RecordCard onClose={() => ui.setPop(null)} onVoices={() => ui.openModels('speech', false, 'record')} onModel={() => ui.openModels('chat', false, 'record')} /></Kept>}
        <OutputPanel open={pop === 'output'} onClose={() => ui.setPop(null)} onDesktop={openDesktopNotice} />
        {pop === 'help' && <Help onClose={() => ui.setPop(null)} />}
        {menu && <ContextMenu at={menu} close={() => setMenu(null)} />}

      </>}
      {ageAsk && <AgeDialog onAnswer={(adult) => void answerAge(adult)} />}
      {dropping && <div className="drop-overlay" aria-hidden="true"><div className="drop-card">{tr('松开即可导入：角色模型、角色卡、项目包或图片')}</div></div>}
      <GuestGate shown={gated} />
      {note && <div className="toast">{note}</div>}
    </div>
  )
}
