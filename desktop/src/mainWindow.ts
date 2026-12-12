// The main window: the website itself, as in a browser.
import { app, BrowserWindow, dialog } from 'electron'
import { APP, APP_ORIGIN, DEV, NAME } from './config'
import { crashReload } from './crashReload'
import { leaveText } from './leaving'
import { guard, webPreferences } from './security'
import { openStage } from './stages'
import { withChannel } from './urls'
import type { CmdBody } from '#protocol/commands'

let main: BrowserWindow | null = null
let quitAfterEditor = false
/** quitting with an output open (OBS captures it): the editor goes first, as it may ask Leave / Stay (live, recording).
 *  Quitting closes every window at once, newest first, so the output would be gone before the question and Stay would
 *  keep the stream without it. Leave closes the editor, its outputs go with it (security.ts) and the quit goes on; Stay
 *  keeps both and the quit is dropped. False when there is no editor to close */
export function closeEditorThenQuit(): boolean {
  if (!main || main.isDestroyed()) return false
  quitAfterEditor = true
  main.close()
  return true
}
/** a development run that Playwright drives (the desktop checks, over the debugging port) */
const AUTOMATED = DEV && app.commandLine.hasSwitch('remote-debugging-port')
export const mainContents = () => main && !main.isDestroyed() ? main.webContents : null
export function deliverMain(cmd: CmdBody) { if (main && !main.isDestroyed()) main.webContents.send('livliv:command', cmd) }

/** when the site can't be reached: a plain page that tries again (navigating back to the site is allowed) */
const offline = (to: string) => `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><meta charset="utf-8">
<body style="margin:0;display:grid;place-items:center;height:100vh;background:#0e0e10;color:#e4e4e7;font:15px system-ui,sans-serif">
<div style="text-align:center"><p>连不上 ${new URL(to).host}</p><p style="color:#a1a1aa">检查网络后重试</p>
<p><a href="${to}" style="color:#fff">重试</a></p></div>`)}`

export function openMain(): BrowserWindow {
  if (main && !main.isDestroyed()) {
    if (main.isMinimized()) main.restore()
    main.show(); main.focus()
    return main
  }
  // LivLiv Stage: a light editor, wider (its tools, the stage and its panel side by side)
  const stage = APP === 'stage'
  const win = new BrowserWindow({
    width: stage ? 1440 : 1280, height: stage ? 900 : 820, minWidth: stage ? 1100 : 900, minHeight: stage ? 700 : 600, show: false,
    title: NAME, backgroundColor: stage ? '#efece6' : '#0e0e10', autoHideMenuBar: true,
    // Stage's editor drives the output window and speaks: it goes on when a game covers it or it is minimized
    webPreferences: webPreferences(stage ? { backgroundThrottling: false } : {}),
  })
  main = win
  if (DEV && process.argv.includes('--mute')) win.webContents.setAudioMuted(true)  // tests with real voices, on someone's computer
  guard(win.webContents, 'main', (r) => openStage(r.url, r.id))
  const home = withChannel(new URL('/', APP_ORIGIN)).toString()
  win.webContents.on('did-fail-load', (_e, code, _desc, url, isMain) => {
    if (isMain && code !== -3 && !url.startsWith('data:')) win.loadURL(offline(home))  // -3: aborted by a newer load
  })
  // the editor's renderer went by itself (a crash, out of memory, killed): reloaded once, not again within a minute
  // (crashReload.ts)
  if (stage) {
    const reload = crashReload()
    win.webContents.on('render-process-gone', (_e, { reason, exitCode }) => {
      const again = reload(reason, Date.now())
      console.error(`[editor] its page went (${reason}, exit code ${exitCode})${again ? ': reloading it' : reason === 'clean-exit' ? '' : ': not reloaded, it went again within a minute'}`)
      if (again && !win.isDestroyed()) win.webContents.reload()
    })
  }
  // the editor asks before it goes mid-recording, mid-video or live (its beforeunload, stage/src/leaving.ts). Electron
  // would keep the window without a word: the question is the app's own (leaving.ts), and Leave lets the page go. A run
  // that Playwright drives leaves without it, as Playwright's own browsers accept a beforeunload: a check that ends
  // mid-recording or live would otherwise wait for an answer
  if (stage) win.webContents.on('will-prevent-unload', (event) => {
    if (AUTOMATED) { event.preventDefault(); return }
    const t = leaveText(app.getLocale())
    const choice = dialog.showMessageBoxSync(win, { type: 'question', message: t.message, detail: t.detail, buttons: [t.leave, t.stay], defaultId: 1, cancelId: 1, noLink: true })
    if (choice === 0) event.preventDefault()
    else quitAfterEditor = false
  })
  win.once('ready-to-show', () => win.show())
  win.on('closed', () => {
    if (main === win) main = null
    if (quitAfterEditor) { quitAfterEditor = false; app.quit() }
  })
  win.loadURL(home)
  return win
}
