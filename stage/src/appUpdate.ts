// A newer LivLiv Stage, as the desktop app finds it on GitHub at most once a day (desktop/src/updates.ts): the editor
// shows a small note with a link to its release page (shell/UpdateNote.tsx), and Settings → General has the switch.
// Only a link: nothing downloads or installs. The desktop app only (its bridge's `updates`); a web page, an older app
// and a development run have none.
import { useSyncExternalStore } from 'react'
import { desktop } from './desktopBridge'
import type { UpdateNote } from '../../protocol/src/bridge'

let state: UpdateNote | null = null
const subs = new Set<() => void>()
const set = (next: UpdateNote | null) => { state = next; subs.forEach((f) => f()) }
/** what the app found: null until it answers, and in a development run */
export const useAppUpdate = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => state)

const HOUR = 3_600_000
/** asks the app now and every hour while the editor is open (the app itself asks GitHub once a day) -> stops */
export function watchAppUpdate() {
  const updates = desktop?.updates
  if (!updates) return () => {}
  const ask = () => { void updates.get().then(set, () => {}) }
  ask()
  const timer = setInterval(ask, HOUR)
  return () => clearInterval(timer)
}

export const appUpdate = {
  /** the switch in Settings → General */
  check(on: boolean) { void desktop?.updates?.set(on).then(set, () => {}) },
  /** closes the note for this version */
  dismiss(version: string) { void desktop?.updates?.dismiss(version).then(set, () => {}) },
}
