// The editor's page going away by itself (its renderer crashed, ran out of memory or was killed; the OBS output window,
// opened from it, shares that process and goes with it) leaves a blank window whose only way back is View → Reload,
// which Windows hides behind Alt. mainWindow.ts reloads the editor instead, once: a page that goes again within a minute
// (one that crashes as it loads) is left as it is, so it never reloads in a loop. Plain logic, without Electron.

export const RELOAD_GAP_MS = 60_000

/** decides, for each time the page's renderer went (Electron's render-process-gone reason), whether to reload it now:
 *  never after a normal exit, and not again within `gapMs` of the last reload */
export function crashReload(gapMs = RELOAD_GAP_MS) {
  let last: number | null = null
  return (reason: string, now: number): boolean => {
    if (reason === 'clean-exit') return false
    if (last !== null && now - last < gapMs) return false
    last = now
    return true
  }
}
