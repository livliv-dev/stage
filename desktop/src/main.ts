// LivLiv desktop shell: the website in a window, its live window as a transparent stage on the desktop,
// and what a browser can't do, as modules that can each be switched off (settings.ts, the tray): global hotkeys
// (hotkeys.ts) and the local command endpoint (localApi.ts). The runtime and the pages are the site's own: nothing
// of them is copied here. Built as LivLiv Stage (config.ts APP), it is the Stage editor in a window instead
// (stageApp.ts). Global commands go to the editor; the site shell keeps its separate live windows, endpoint and tray.
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { app, BrowserWindow, globalShortcut, Menu, net, safeStorage, type MenuItemConstructorOptions } from 'electron'
import { parseDo } from '#protocol/commands'
import { APP, APP_ORIGIN, DEV, flag, LIVLIV_API, NAME, ORIGINS, STAGE_BUILT, STAGE_DIR, VERSION, WEBGL_CONTEXTS } from './config'
import { applyHotkeys, defaultBindings, hotkeyState, stageBindings } from './hotkeys'
import { registerIpc } from './ipc'
import { startLocalApi, type LocalApi } from './localApi'
import { closeEditorThenQuit, deliverMain, mainContents, openMain } from './mainWindow'
import { startProbe, startStageProbe } from './probe'
import { hardenSession, outputOpen } from './security'
import { saveDownloads } from './downloads'
import { registerStageScheme, serveStage } from './stageApp'
import { flush, settings, update } from './settings'
import { allStages, deliver, keyOk, onStagesChanged, openStage } from './stages'
import { createTray, refreshTray } from './tray'
import { stageControl } from './stageControl'
import { MotionInput } from './motionInput'
import { stageFromPath } from './urls'
import { NeuroHost } from './neuroHost'
import { CollabHost } from './collabHost'
import { AiriGameHost } from './airiGameHost'
import { VOICEBOX_URL, voiceboxClient } from './voicebox'
import { secretsStore } from './secrets'
import { realtimeSockets, type Socket } from './realtimeSocket'
import { updateCheck } from './updates'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'

// ---------------------------------------------------------------- global hotkeys

let hotkeysSig = ''
function syncHotkeys() {
  const h = settings().hotkeys, bindings = h.bindings ?? (APP === 'stage' ? stageBindings(h.prefix) : defaultBindings(h.prefix))
  const on = h.enabled && (APP === 'stage' || allStages().length > 0)
  const sig = JSON.stringify([bindings, on])
  if (sig === hotkeysSig) return
  hotkeysSig = sig
  applyHotkeys(bindings, on, (d) => { const c = parseDo(d); if (c) { if (APP === 'stage') deliverMain(c); else deliver(c) } })
}
function enableHotkeys(on: boolean) {
  update((s) => { s.hotkeys.enabled = on })
  syncHotkeys()
  refreshTray()
}

// ---------------------------------------------------------------- local command endpoint

const motionInput = APP === 'stage' ? new MotionInput((event) => { const editor = mainContents(); if (editor && !editor.isDestroyed()) editor.send('livliv:motion', event) }) : null
const control = APP === 'stage' ? stageControl(mainContents) : undefined
const neuro = APP === 'stage' ? new NeuroHost({ editor: mainContents }) : null
const collab = APP === 'stage' ? new CollabHost({ editor: mainContents }) : null
const airiGames = APP === 'stage' ? new AiriGameHost(process.env.AIRICRAFT_BRIDGE_STATE_FILE || join(app.getPath('home'), '.airicraft', 'bridge-state.json')) : null
// Voicebox where it listens (a test points it at a stand-in, in development)
const voicebox = APP === 'stage' ? voiceboxClient({ fetch, base: (DEV && process.env.VOICEBOX_URL) || VOICEBOX_URL }) : null
// a realtime call's WebSocket with the key in its header; `maxPayload` caps what comes in (ws allows 100 MiB)
const { WebSocket: SocketClient } = require('ws') as { WebSocket: new (url: string, options: { headers: Record<string, string>; maxPayload: number; handshakeTimeout: number }) => Socket }
const sockets = APP === 'stage' ? realtimeSockets({ connect: (url, options) => new SocketClient(url, { ...options, handshakeTimeout: 15_000 }) }) : null
// the API keys, encrypted by the system, in the app's own folder (written whole, readable by this user only)
const keysFile = () => join(app.getPath('userData'), 'keys.json')
const secrets = APP === 'stage' ? secretsStore({
  encryption: safeStorage,
  platform: process.platform,
  read: () => { try { return readFileSync(keysFile(), 'utf8') } catch { return null } },
  write: (text) => { const file = keysFile(), next = file + '.tmp'; writeFileSync(next, text, { mode: 0o600 }); renameSync(next, file) },
}) : null
// the keys open before the editor first loads (it reads them as it starts); every way of opening it waits for them
const keysOpen = secrets ? app.whenReady().then(() => secrets.open()).catch(() => false) : Promise.resolve(false)
// a newer release on GitHub, once a day (updates.ts), through the system's network settings (a proxy too). A packaged
// app only: in development app.getVersion() is this folder's package.json (the site shell's 0.1.0), no release's
const updates = APP === 'stage' && !DEV ? updateCheck({
  fetch: (url, init) => net.fetch(url, init), version: VERSION, now: () => new Date(),
  settings: () => settings().updates, update: (change) => update((s) => change(s.updates)), log: console.error,
}) : null
const openEditor = APP === 'stage' ? () => { void keysOpen.then(() => openMain()) } : openMain
let api: LocalApi | null = null
let apiError: string | null = null
let apiQueue = Promise.resolve()
function syncLocalApi() {
  apiQueue = apiQueue.then(async () => {
    const config = APP === 'stage' ? settings().stageApi : settings().localApi
    const want = config.enabled
    if (want && !api) {
      try {
        api = await startLocalApi(config.port, {
          ...(control ? { stage: control } : {}),
          token: () => settings().token, deliver, keyOk, stages: () => APP === 'stage' ? Number(!!mainContents()) : allStages().length, version: VERSION, origins: ORIGINS,
        })
        apiError = null
      } catch (e) {
        apiError = String(e)
        console.error('[local api]', e)
      }
    } else if (!want && api) {
      await api.close()
      api = null
    }
    if (!want) apiError = null
    refreshTray()
  })
  return apiQueue
}
const stageApiState = () => ({ enabled: settings().stageApi.enabled, port: api?.port ?? null, token: settings().token, error: apiError })
const commandUrl = () => (api ? `http://127.0.0.1:${api.port}/api/live/cmd?token=${settings().token}&do=` : null)

// ---------------------------------------------------------------- app

function capabilities() {
  return ['stage-window', 'click-through', 'background-unthrottled',
    ...(settings().hotkeys.enabled ? ['global-hotkeys'] : []), ...(api ? ['local-commands'] : [])]
}

function appMenu() {
  const view: MenuItemConstructorOptions[] = [{ role: 'reload' }, { role: 'forceReload' }, ...(DEV ? [{ role: 'toggleDevTools' } as const] : []),
    { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }]
  // the app menu by NAME, not Electron's app name (which keeps the old one, config.ts)
  const named: MenuItemConstructorOptions = { label: NAME, submenu: [
    { role: 'about', label: `About ${NAME}` }, { type: 'separator' }, { role: 'services' }, { type: 'separator' },
    { role: 'hide', label: `Hide ${NAME}` }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' },
    { role: 'quit', label: `Quit ${NAME}` }] }
  app.setAboutPanelOptions({ applicationName: NAME })
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [named] : []),
    { role: 'editMenu' }, { role: 'viewMenu', submenu: view }, { role: 'windowMenu' },
  ]))
}

/** --stage=/live/<id>?… opens that stage at start (or in the running shell, from a second launch) */
function stageArg(argv: string[]) {
  const a = argv.find((x) => x.startsWith('--stage='))
  const r = a ? stageFromPath(a.slice('--stage='.length), APP_ORIGIN) : null
  if (r) openStage(r.url, r.id)
  return !!r
}

function startStage() {
  if (STAGE_BUILT) serveStage(STAGE_DIR, LIVLIV_API, () => api?.port ?? null)
  openEditor()
  syncHotkeys()
  void syncLocalApi()
  void motionInput?.configure(settings().trackingInput)
  console.log(`[livliv] LivLiv Stage ${VERSION} on ${APP_ORIGIN}${STAGE_BUILT ? ` (${STAGE_DIR}, LivLiv at ${LIVLIV_API})` : ''}${DEV ? ' (development)' : ''}`)
}

if (APP === 'stage') {
  registerStageScheme()
  // Each character on the stage holds a WebGL context, and the video being made one more for each of its characters.
  // Chromium keeps 16 live per renderer process and takes one away past that; this switch raises it (Chromium has no
  // separate per-page cap to lift). Measured: 24 characters at 50 fps, 32 at 23 fps
  app.commandLine.appendSwitch('max-active-webgl-contexts', String(WEBGL_CONTEXTS))
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', (_e, argv) => { if (APP === 'stage' || !stageArg(argv)) openEditor() })
  app.whenReady().then(() => {
    hardenSession()
    saveDownloads()
    appMenu()
    registerIpc({
      ...(collab ? { collab } : {}),
      ...(neuro ? { neuro } : {}),
      ...(airiGames ? { airiGames } : {}),
      ...(voicebox ? { voicebox } : {}),
      ...(secrets ? { secrets } : {}),
      ...(sockets ? { realtimeSockets: sockets } : {}),
      ...(updates ? { updates } : {}),
      ...(motionInput ? { tracking: { get: () => motionInput.state(), set: async (value) => { update((s) => { s.trackingInput = value }); return motionInput.configure(value) } } } : {}),
      capabilities: () => (APP === 'stage' ? ['global-hotkeys', ...(api ? ['local-commands'] : [])] : capabilities()),
      ...(APP === 'stage' ? { stageApi: { get: stageApiState, set: async (enabled: boolean) => { update((s) => { s.stageApi.enabled = enabled }); await syncLocalApi(); return stageApiState() }, rotate: () => { update((s) => { s.token = randomBytes(16).toString('hex') }); return stageApiState() } } } : {}),
      local: () => (api ? { port: api.port, commandUrl: commandUrl()! } : null),
      hotkeys: {
        list: hotkeyState,
        set: (b) => { update((s) => { s.hotkeys.bindings = b }); syncHotkeys(); refreshTray(); return hotkeyState() },
        enabled: () => settings().hotkeys.enabled,
        enable: (on) => { enableHotkeys(on); return hotkeyState() },
      },
    })
    if (APP === 'stage') {
      startStage()
      const probe = DEV ? flag('probe') : undefined
      if (probe) startStageProbe(probe, process.argv.includes('--probe-scenario'))
      return
    }
    createTray({
      openMain,
      hotkeys: () => ({ enabled: settings().hotkeys.enabled, list: hotkeyState() }),
      setHotkeys: enableHotkeys,
      local: () => ({ enabled: settings().localApi.enabled, port: api?.port ?? null, commandUrl: commandUrl(), error: apiError }),
      setLocal: (on) => { update((s) => { s.localApi.enabled = on }); syncLocalApi() },
    })
    onStagesChanged(() => { syncHotkeys(); refreshTray() })
    syncHotkeys()
    syncLocalApi()
    const probe = DEV ? flag('probe') : undefined
    if (probe) startProbe(probe, process.argv.includes('--probe-scenario'))
    if (!stageArg(process.argv) || process.argv.includes('--main')) openMain()
    console.log(`[livliv] ${VERSION} on ${APP_ORIGIN}${DEV ? ' (development)' : ''}`)
  })
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) openEditor() })
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
  // a key just saved is written before the app goes; with an output open, the editor is asked first (mainWindow.ts)
  app.on('before-quit', (event) => {
    if (secrets?.pending()) {
      event.preventDefault()
      void secrets.flush().finally(() => app.quit())
      return
    }
    if (APP === 'stage' && outputOpen() && closeEditorThenQuit()) event.preventDefault()
  })
  // an AIRI game closes when the app really goes: after its windows, as the editor may first ask Leave / Stay
  // (mainWindow.ts) and Stay keeps the game. Leave lets the page go, which starts closing it (ipc.ts); quitting waits
  // for that to finish
  let closingGame = false, gameClosed = false
  app.on('will-quit', (event) => {
    if (gameClosed || !airiGames?.needsClose()) return
    event.preventDefault()
    if (closingGame) return
    closingGame = true
    void airiGames.stop().catch((error: unknown) => console.error('[AIRI game close]', error)).finally(() => { gameClosed = true; app.quit() })
  })
  app.on('will-quit', () => { globalShortcut.unregisterAll(); void collab?.close().catch((error: unknown) => console.error('[collab close]', error)); void neuro?.close().catch((error: unknown) => console.error('[Neuro close]', error)); void motionInput?.close().catch((error) => console.error('[tracking close]', error)); flush() })
}
