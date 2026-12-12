// node scripts/smoke-stage-win.mjs install|launch|uninstall: LivLiv Stage's Windows installer end to end, on a
// throwaway Windows machine (the windows-installer job in .github/workflows/ci.yml). It installs for this user, writes
// the app's profile (%APPDATA%\LivLiv Stage) and uninstalls with the app data, so it runs only where CI is set.
//   install [setup.exe | folder]   the installer (LivLiv-Stage-Setup-<version>.exe) with /S; checks the per-user entry,
//                                  the files and the shortcuts
//   launch [--timeout s]           starts the installed app and waits until its editor answers, then closes it
//   uninstall [--delete-app-data]  the entry's quiet uninstall; checks nothing is left
// Each writes <out>/<step>.json (--out, default release-stage/smoke); launch also the app's output (app.log) and, when
// it fails, a screenshot.
//
// Ready: a packaged app ignores the development flags (config.ts) and Playwright can't attach to it (the inspect fuse),
// so the check asks the app itself. Before the start, launch writes the profile's settings.json with the local Stage
// API on and a token of its own (settings.ts), then polls
//   GET /api/health       the main process is up and listening: app livliv-stage, the installer's version
//   GET /api/stage/state  main asks the editor page over IPC and the page answers with its scene (stageControl.ts →
//                         preload.ts onControl → stage/src/desktop.ts), so livliv-stage://app served the editor, the
//                         page started and the bridge works
// and asks the page again a few seconds later. Then it closes the window as a person would, and kills what is left.
//
// To try the script itself anywhere: launch --exe <a stand-in> --profile <its folder> [--version v] -- <its args>.
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { basename, join, resolve, win32 } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

/** productName, shortcutName and the profile's folder (electron-builder.stage.yml, config.ts) */
export const NAME = 'LivLiv Stage'
const UNINSTALL = 'Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall'
const PORT = 21480  // settings.ts's default; the app takes the first free one of ten from it (localApi.ts)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---------------------------------------------------------------- pieces (no Windows needed)

/** `reg query` output → { key: { value name: data } } */
export function parseReg(text) {
  const keys = {}
  let current = null
  for (const line of text.split(/\r?\n/)) {
    if (/^HKEY_/.test(line)) { current = keys[line.trim()] ??= {}; continue }
    const m = current && line.match(/^ {4}(.+?) {4}(REG_[A-Z0-9_]+)(?: {4}(.*))?$/)
    if (m) current[m[1]] = m[3] ?? ''
  }
  return keys
}

/** an uninstall entry → where the app is: QuietUninstallString `"<dir>\Uninstall LivLiv Stage.exe" /currentuser /S`,
 *  DisplayIcon `<dir>\LivLiv Stage.exe,0` */
export function describe(entry) {
  const m = (entry.QuietUninstallString ?? '').match(/^"([^"]+)"\s*(.*)$/)
  if (!m) throw new Error(`unexpected QuietUninstallString: ${JSON.stringify(entry.QuietUninstallString)}`)
  const dir = win32.dirname(m[1]), icon = (entry.DisplayIcon ?? '').replace(/,-?\d+$/, '')
  return {
    key: entry.key, guid: win32.basename(entry.key), name: entry.DisplayName, version: entry.DisplayVersion, dir,
    exe: /\.exe$/i.test(icon) ? icon : win32.join(dir, `${NAME}.exe`),
    uninstaller: m[1], uninstallArgs: m[2].split(/\s+/).filter(Boolean),
  }
}

/** the installer: the file, or the one LivLiv-Stage-Setup-<version>.exe in a folder; and its version */
export function findSetup(path) {
  const pattern = /^LivLiv-Stage-Setup-(.+)\.exe$/
  let file = resolve(path)
  if (statSync(file).isDirectory()) {
    const found = readdirSync(file).filter((f) => pattern.test(f))
    if (found.length !== 1) throw new Error(`expected one LivLiv-Stage-Setup-*.exe in ${file}, found ${found.length}: ${found.join(', ')}`)
    file = join(file, found[0])
  }
  const version = basename(file).match(pattern)?.[1]
  if (!version) throw new Error(`${basename(file)} is not named LivLiv-Stage-Setup-<version>.exe`)
  return { file, version }
}

/** the settings.json launch starts the app with: the local Stage API on, with this token (settings.ts merge()) */
export const seedSettings = (token, port = PORT) => ({ format: 2, token, stageApi: { enabled: true, port } })

/** calls `read(note)` every `every` ms until it returns something other than undefined. `note` keeps the latest
 *  thing seen for the timeout's message; `read` throwing stops at once */
export async function poll(read, { timeout, every = 500, what }) {
  const until = Date.now() + timeout
  let last = null
  for (;;) {
    const value = await read((n) => { last = n })
    if (value !== undefined) return value
    if (Date.now() >= until) throw new Error(`no ${what} after ${Math.round(timeout / 1000)} s${last ? ` (last: ${last})` : ''}`)
    await sleep(every)
  }
}

/** GET → { status, body } or { error } when nothing answers */
export async function get(url, headers = {}, ms = 10_000) {
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(ms) })
    let body = null
    try { body = await res.json() } catch { /* not JSON */ }
    return { status: res.status, body }
  } catch (error) { return { error: error.cause?.code ?? error.name ?? String(error) } }
}
const said = (r) => r.error ?? `HTTP ${r.status} ${JSON.stringify(r.body)}`

/** the app's health on one of the ten ports it may have taken */
export async function findHealth(port) {
  const tries = await Promise.all(Array.from({ length: 10 }, (_, i) => get(`http://127.0.0.1:${port + i}/api/health`, {}, 2000).then((r) => ({ port: port + i, ...r }))))
  const hit = tries.find((r) => r.status === 200 && r.body?.app === 'livliv-stage')
  return hit ? { port: hit.port, ...hit.body } : undefined
}

/** the editor's answer: { ok: true, state: { apiVersion: 1, scene, characters, … } } (stage/src/control.ts) */
export async function editorState(port, token, note = () => {}) {
  const r = await get(`http://127.0.0.1:${port}/api/stage/state`, { Authorization: `Bearer ${token}` })
  if (r.status === 200 && r.body?.ok && r.body.state?.apiVersion === 1 && typeof r.body.state.scene?.id === 'string') return r.body.state
  if (r.status === 403 || r.status === 404) throw new Error(`/api/stage/state refused: ${said(r)}`)
  note(said(r))  // 503 while the page loads, or before it has connected to the bridge
  return undefined
}

// ---------------------------------------------------------------- on Windows

const reg = (...args) => parseReg(spawnSync('reg', ['query', ...args], { encoding: 'utf8', windowsHide: true }).stdout || '')

/** the app's uninstall entries in a hive (HKCU, HKLM), both registry views */
function entries(hive) {
  const found = new Map()
  for (const view of ['/reg:64', '/reg:32']) {
    for (const key of Object.keys(reg(`${hive}\\${UNINSTALL}`, '/s', '/f', NAME, '/d', view))) {
      const values = reg(key, view)[key] ?? {}
      if (values.DisplayName?.startsWith(`${NAME} `)) found.set(key, { key, ...values })
    }
  }
  return [...found.values()]
}

/** where NSIS puts this user's shortcuts ($DESKTOP, $SMPROGRAMS) */
function shortcuts() {
  const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', "[Environment]::GetFolderPath('Desktop'); [Environment]::GetFolderPath('Programs')"], { encoding: 'utf8', windowsHide: true })
  const [desktop, programs] = r.stdout.split(/\r?\n/).map((s) => s.trim())
  if (!desktop || !programs) throw new Error(`no Desktop or Programs folder: ${r.stdout} ${r.stderr}`)
  return { desktop: win32.join(desktop, `${NAME}.lnk`), startMenu: win32.join(programs, `${NAME}.lnk`) }
}

function screenshot(file) {
  const ps = `Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $b = [System.Windows.Forms.SystemInformation]::VirtualScreen;
    $i = New-Object System.Drawing.Bitmap $b.Width, $b.Height; [System.Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Left, $b.Top, 0, 0, $i.Size);
    $i.Save($env:SMOKE_SHOT, [System.Drawing.Imaging.ImageFormat]::Png)`
  return spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')],
    { env: { ...process.env, SMOKE_SHOT: file }, timeout: 30_000, windowsHide: true }).status === 0
}

const appData = () => process.env.APPDATA ?? ''
// long names on both sides (a runner's variables may hold 8.3 ones, RUNNER~1)
const real = (p) => { try { return realpathSync.native(p) } catch { return p } }
const same = (a, b) => real(a).toLowerCase() === real(b).toLowerCase()
const under = (path, dir) => real(path).toLowerCase().startsWith(real(dir).toLowerCase().replace(/\\?$/, '\\'))

async function install(o, report) {
  const setup = findSetup(o.positionals[0] ?? 'release-stage')
  Object.assign(report, { setup: setup.file, version: setup.version })
  if (entries('HKCU').length || entries('HKLM').length) throw new Error(`${NAME} is installed already`)
  const started = Date.now()
  const r = spawnSync(setup.file, ['/S'], { timeout: 10 * 60_000, windowsHide: true })
  if (r.status !== 0) throw new Error(`the installer exited with ${r.status ?? r.signal ?? r.error}`)
  const app = describe(await poll(() => entries('HKCU')[0], { timeout: 60_000, what: 'uninstall entry for this user' }))
  report.seconds = Math.round((Date.now() - started) / 1000)
  const links = shortcuts()
  Object.assign(report, { app, links })
  const problems = [
    app.version !== setup.version && `the entry says version ${app.version}, the installer ${setup.version}`,
    entries('HKLM').length && 'there is an entry for all users too (perMachine is false)',
    !under(app.dir, win32.join(process.env.LOCALAPPDATA ?? '', 'Programs')) && `installed in ${app.dir}, not under %LOCALAPPDATA%\\Programs`,
    !same(reg(`HKCU\\Software\\${app.guid}`)[`HKEY_CURRENT_USER\\Software\\${app.guid}`]?.InstallLocation ?? '', app.dir) && `HKCU\\Software\\${app.guid} has no InstallLocation ${app.dir}`,
    ...[app.exe, app.uninstaller, win32.join(app.dir, 'resources', 'app.asar'), win32.join(app.dir, 'resources', 'stage', 'index.html'), links.desktop, links.startMenu]
      .map((f) => !existsSync(f) && `missing: ${f}`),
  ].filter(Boolean)
  if (problems.length) throw new Error(problems.join('\n'))
}

async function launch(o, report) {
  let { exe, version } = o.values
  if (!exe) {
    const app = entries('HKCU')[0]
    if (!app) throw new Error(`${NAME} is not installed for this user`)
    ;({ exe } = describe(app))
    version ??= app.DisplayVersion
  }
  const profile = o.values.profile ?? win32.join(appData(), NAME), settingsFile = join(profile, 'settings.json')
  if (!o.values.profile && !appData()) throw new Error('no %APPDATA%')
  if (existsSync(settingsFile)) throw new Error(`${settingsFile} exists: launch writes the app's settings and runs only where there are none`)
  const token = randomBytes(16).toString('hex'), port = Number(o.values.port), timeout = Number(o.values.timeout) * 1000
  mkdirSync(profile, { recursive: true })
  writeFileSync(settingsFile, JSON.stringify(seedSettings(token, port), null, 2))
  Object.assign(report, { exe, version, profile, port })

  const log = createWriteStream(join(o.out, 'app.log'))
  const started = Date.now(), since = () => Math.round((Date.now() - started) / 100) / 10
  // ELECTRON_ENABLE_LOGGING: Chromium's log and the pages' console on stderr, into app.log
  const child = spawn(exe, o.positionals, { env: { ...process.env, ELECTRON_ENABLE_LOGGING: '1' }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: false })
  let exited = null, tail = ''
  const gone = new Promise((r) => {
    child.on('exit', (code, signal) => { exited = { code, signal, at: since() }; r() })
    child.on('error', (error) => { exited = { error: String(error), at: since() }; r() })
  })
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (d) => {
    log.write(d)
    if (!report.startLine) { tail = (tail + d).slice(-8192); report.startLine = tail.match(/\[livliv\] [^\r\n]*/)?.[0] }  // main.ts at start
  })
  const alive = (when = 'before it was ready') => { if (exited) throw new Error(`the app exited ${when}: ${JSON.stringify(exited)}`) }
  const exit = (ms) => Promise.race([gone.then(() => true), sleep(ms).then(() => false)])
  const kill = async () => {
    if (exited) return
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true })
    else child.kill('SIGKILL')
    await exit(10_000)
  }
  try {
    const until = Date.now() + timeout, left = () => Math.max(1000, until - Date.now())
    const health = await poll(async (note) => { alive(); note('nothing listening'); return findHealth(port) }, { timeout: left(), what: 'answer from /api/health' })
    Object.assign(report, { health, healthAt: since() })
    if (version && health.version !== version) throw new Error(`the app says version ${health.version}, the installer ${version}`)
    const state = await poll((note) => { alive(); return editorState(health.port, token, note) }, { timeout: left(), what: 'answer from the editor (/api/stage/state)' })
    report.readyAt = since()
    report.editor = { scene: state.scene.name, characters: state.characters.map((c) => `${c.name}: ${c.status}`) }
    await sleep(5000)
    alive('after it was ready')
    if (!await editorState(health.port, token)) throw new Error('the editor stopped answering after it was ready')
    report.stillAt = since()
    console.log(`ready in ${report.readyAt} s: ${health.app} ${health.version} on port ${health.port}, scene ${JSON.stringify(state.scene.name)}`)
    // closed as a person would (a window close: window-all-closed quits), else killed
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid)], { windowsHide: true })
    else child.kill('SIGTERM')
    report.closed = await exit(20_000) ? { ...exited } : 'did not quit on a window close within 20 s; killed'
    if (typeof report.closed === 'string') console.log(`::warning::${report.closed}`)
  } catch (error) {
    if (process.platform === 'win32') report.screenshot = screenshot(join(o.out, 'failure.png')) ? 'failure.png' : 'failed'
    throw error
  } finally {
    await kill()
    log.end()
  }
}

async function uninstall(o, report) {
  const entry = entries('HKCU')[0]
  if (!entry) throw new Error(`${NAME} is not installed for this user`)
  const app = describe(entry), links = shortcuts(), profile = win32.join(appData(), NAME)
  const args = [...app.uninstallArgs, ...(o.values['delete-app-data'] ? ['--delete-app-data'] : [])]
  Object.assign(report, { app, args })
  if (!args.includes('/S')) args.push('/S')
  const started = Date.now()
  // NSIS copies the uninstaller to %TEMP% and runs that copy: this one returns at once, the work goes on
  const r = spawnSync(app.uninstaller, args, { timeout: 5 * 60_000, windowsHide: true })
  if (r.status !== 0) throw new Error(`the uninstaller exited with ${r.status ?? r.signal ?? r.error}`)
  await poll((note) => {
    const left = [entries('HKCU').length && 'uninstall entry', existsSync(app.dir) && app.dir].filter(Boolean)
    note(`still there: ${left.join(', ')}`)
    return left.length ? undefined : true
  }, { timeout: Number(o.values.timeout) * 1000, every: 1000, what: 'clean uninstall' })
  report.seconds = Math.round((Date.now() - started) / 1000)
  const problems = [
    entries('HKLM').length && 'an entry for all users is there',
    Object.keys(reg(`HKCU\\Software\\${app.guid}`)).length && `HKCU\\Software\\${app.guid} is still there`,
    ...[links.desktop, links.startMenu, ...(o.values['delete-app-data'] ? [profile] : [])].map((f) => existsSync(f) && `still there: ${f}`),
  ].filter(Boolean)
  if (problems.length) throw new Error(problems.join('\n'))
}

// ---------------------------------------------------------------- command line

export function options(argv) {
  const { values, positionals } = parseArgs({
    args: argv, allowPositionals: true,
    options: {
      out: { type: 'string', default: 'release-stage/smoke' },
      exe: { type: 'string' }, profile: { type: 'string' }, version: { type: 'string' },
      port: { type: 'string', default: String(PORT) }, timeout: { type: 'string' },
      'delete-app-data': { type: 'boolean', default: false },
    },
  })
  const [step, ...rest] = positionals
  if (!['install', 'launch', 'uninstall'].includes(step)) throw new Error('usage: smoke-stage-win.mjs install|launch|uninstall [options]')
  values.timeout ??= step === 'launch' ? '180' : '120'
  for (const k of ['port', 'timeout']) if (!(Number(values[k]) > 0)) throw new Error(`--${k} must be a positive number, not ${values[k]}`)
  // with a stand-in and its own profile, launch touches nothing of a real install
  const standIn = step === 'launch' && !!values.exe && !!values.profile
  if (!standIn && (process.platform !== 'win32' || !process.env.CI)) throw new Error(`${step} installs, starts or removes ${NAME} with its real profile: only on a throwaway Windows machine with CI set`)
  return { step, values, positionals: rest, out: resolve(values.out) }
}

async function main() {
  const o = options(process.argv.slice(2)), report = { step: o.step }
  mkdirSync(o.out, { recursive: true })
  const steps = { install, launch, uninstall }
  try {
    await steps[o.step](o, report)
    report.ok = true
  } catch (error) {
    report.ok = false
    report.error = error.message
    for (const line of error.message.split('\n')) console.log(`::error::${o.step}: ${line}`)
  }
  writeFileSync(join(o.out, `${o.step}.json`), JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
  process.exit(report.ok ? 0 : 1)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error); process.exit(1) })
}
