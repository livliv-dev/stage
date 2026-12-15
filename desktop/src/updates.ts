// Once a day LivLiv Stage asks GitHub for its latest release (the API's releases/latest, which never names a
// pre-release or a draft). When that is newer than this app, the editor shows a small note that links to the release
// page (stage/src/appUpdate.ts). It only links: nothing is downloaded or installed, so nothing here needs the app to be
// signed (a real auto-update would). A check made today is not made again at the next start: the day and the answer
// are kept in settings.json (settings.ts `updates`), with the switch (Settings → General) and the version whose note
// was closed. main.ts starts it in a packaged app only: a development run's version is the shell's own package.json
// (0.1.0), no release's. Plain logic: main.ts gives it fetch, the clock and the settings.
import type { UpdateNote } from '#protocol/bridge'

// The repository is to be renamed from livliv-dev/vtuber-stage to livliv-dev/stage. GitHub then answers the old API
// address with a redirect (301) to the repository's id, which net.fetch follows, and the release it gives has a page
// under the new name. So the address stays the old one (it works before and after), and both names' pages are read.
export const LATEST_RELEASE = 'https://api.github.com/repos/livliv-dev/vtuber-stage/releases/latest'
/** the only pages a note may link to: this repository's release pages, under its name now and after the rename */
export const RELEASE_PAGES = ['https://github.com/livliv-dev/vtuber-stage/releases/', 'https://github.com/livliv-dev/stage/releases/']

export type Release = { version: string; url: string }
/** check: the switch; checked: the day GitHub last answered (dayOf); latest: its release then; dismissed: the version
 *  whose note was closed */
export type UpdateSettings = { check: boolean; checked: string; latest: Release | null; dismissed: string }
export const defaultUpdates = (): UpdateSettings => ({ check: true, checked: '', latest: null, dismissed: '' })

type Version = { core: [number, number, number]; pre: string[] }

/** '1.0.0', a release's tag 'v1.0.0-preview.2' -> its parts; null for anything else */
export function parseVersion(text: string): Version | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(text.trim())
  return m ? { core: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ? m[4].split('.') : [] } : null
}

/** semver's order: numbers as numbers (1.10 after 1.9), a pre-release before its release (1.0.0-preview.2 before
 *  1.0.0), preview.2 before preview.10 */
export function compareVersions(a: Version, b: Version): number {
  for (let i = 0; i < 3; i++) if (a.core[i] !== b.core[i]) return a.core[i]! - b.core[i]!
  if (!a.pre.length || !b.pre.length) return b.pre.length - a.pre.length
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const x = a.pre[i], y = b.pre[i]
    if (x === undefined) return -1
    if (y === undefined) return 1
    if (x === y) continue
    const nx = /^\d+$/.test(x), ny = /^\d+$/.test(y)
    if (nx && ny) return Number(x) - Number(y)
    if (nx !== ny) return nx ? -1 : 1
    return x < y ? -1 : 1
  }
  return 0
}

/** whether a release (its tag or version) is newer than this app's version; never when either can't be read */
export function isNewer(release: string, current: string): boolean {
  const a = parseVersion(release), b = parseVersion(current)
  return !!a && !!b && compareVersions(a, b) > 0
}

/** GitHub's answer -> the release: its version (the tag without v) and its page, which must be one of this
 *  repository's release pages */
export function readRelease(body: unknown): Release | null {
  if (!body || typeof body !== 'object') return null
  const { tag_name: tag, html_url: url, draft, prerelease } = body as Record<string, unknown>
  if (typeof tag !== 'string' || !parseVersion(tag) || typeof url !== 'string' || !RELEASE_PAGES.some((page) => url.startsWith(page)) || /[\s"'<>]/.test(url)) return null
  if (draft === true || prerelease === true) return null
  return { version: tag.trim().replace(/^v/, ''), url }
}

/** what settings.json had, kept only where it has the right shape */
export function readUpdates(saved: unknown): UpdateSettings {
  const o = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>
  const latest = (o.latest && typeof o.latest === 'object' ? o.latest : {}) as Record<string, unknown>
  return {
    check: o.check !== false,
    checked: typeof o.checked === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.checked) ? o.checked : '',
    latest: typeof latest.version === 'string' ? readRelease({ tag_name: latest.version, html_url: latest.url }) : null,
    dismissed: typeof o.dismissed === 'string' ? o.dismissed.slice(0, 64) : '',
  }
}

/** the day on this computer's calendar: one check a day */
export const dayOf = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

type Answer = { ok: boolean; status: number; json(): Promise<unknown> }
export type UpdateDeps = {
  fetch: (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Answer>
  /** this app's version (app.getVersion(): electron-builder.stage.yml's extraMetadata.version) */
  version: string
  now: () => Date
  settings: () => UpdateSettings
  update: (change: (s: UpdateSettings) => void) => void
  log?: (...args: unknown[]) => void
}

export function updateCheck(deps: UpdateDeps) {
  let asking: Promise<void> | null = null
  const note = (): UpdateNote => {
    const s = deps.settings(), latest = s.latest
    return { check: s.check, newer: s.check && latest && latest.version !== s.dismissed && isNewer(latest.version, deps.version) ? { ...latest } : null }
  }
  const ask = async () => {
    try {
      const answer = await deps.fetch(LATEST_RELEASE, { headers: { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' }, signal: AbortSignal.timeout(15_000) })
      // any answer counts as today's check (404: no release yet; 403: too many asks from this address); no answer at
      // all (offline) is tried again at the next start
      const release = answer.ok ? readRelease(await answer.json()) : null
      if (!answer.ok) deps.log?.(`[updates] GitHub answered ${answer.status}`)
      deps.update((s) => { s.checked = dayOf(deps.now()); if (answer.ok) s.latest = release })
    } catch (error) {
      deps.log?.('[updates] GitHub did not answer:', error instanceof Error ? error.message : error)
    }
  }
  const get = async (): Promise<UpdateNote> => {
    const s = deps.settings()
    if (s.check && s.checked !== dayOf(deps.now())) await (asking ??= ask().finally(() => { asking = null }))
    return note()
  }
  return {
    /** the note for the editor, after today's check (asked at most once a day, while the switch is on) */
    get,
    /** the switch: on asks today's check if it hasn't been made */
    set(on: boolean) { deps.update((s) => { s.check = on }); return get() },
    /** closes the note for this version; a newer one shows again */
    dismiss(version: string) { deps.update((s) => { s.dismissed = version }); return note() },
  }
}
export type UpdateCheck = ReturnType<typeof updateCheck>
