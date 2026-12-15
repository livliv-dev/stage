import { tr } from './i18n'
import { useSyncExternalStore } from 'react'
import { AudienceInbox } from './audience'
export type Chat = { id: string; user: string; text: string; from: 'twitch' | 'test'; at: number }
export type ChatStatus = 'off' | 'connecting' | 'on' | 'error'
type State = { status: ChatStatus; channel: string; error: string; recent: Chat[]; blocked: string[] }
const KEY = 'livliv-stage:twitch', BLOCKED = 'livliv-stage:blocked-viewers'
const kept = (key: string) => { try { return localStorage.getItem(key) || '' } catch { return '' } }
function blockedNames(): string[] { try { const names: unknown = JSON.parse(kept(BLOCKED) || '[]'); return Array.isArray(names) ? names.filter((x): x is string => typeof x === 'string') : [] } catch { return [] } }
let state: State = { status: 'off', channel: kept(KEY), error: '', recent: [], blocked: blockedNames() }
const subs = new Set<() => void>()
const set = (change: Partial<State>) => { state = { ...state, ...change }; subs.forEach((f) => f()) }
export const useChat = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => state)
export const chatState = () => state
/** told each time the Twitch connection or its viewers change */
export const onChatState = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
const audienceListeners = new Set<(c: Chat) => void>()
export const onAudienceMessage = (f: (c: Chat) => void) => { audienceListeners.add(f); return () => { audienceListeners.delete(f) } }
/** what a viewer gave rather than said (throws.ts counts them): Bits cheered in chat, a subscription (new, renewed or
 *  with Prime), or subscriptions given to others, a bundle counted once. They come apart from the chat lines: no text
 *  filter drops one (a renewal without a message, a cheer with a link), and the blocked viewers' still don't count */
export type AudienceEvent = { id: string; user: string; from: Chat['from'] } & ({ kind: 'cheer'; bits: number } | { kind: 'sub' } | { kind: 'gift'; count: number })
type EventBody = { kind: 'cheer'; bits: number } | { kind: 'sub' } | { kind: 'gift'; count: number }
const eventListeners = new Set<(e: AudienceEvent) => void>()
export const onAudienceEvent = (f: (e: AudienceEvent) => void) => { eventListeners.add(f); return () => { eventListeners.delete(f) } }
const seenMessages = new Map<string, number>()
const listeners = new Set<(c: Chat) => void>()
export const onChat = (f: (c: Chat) => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export const isBlocked = (user: string) => state.blocked.includes(user.toLowerCase())
export function blockUser(user: string) {
  const key = user.toLowerCase(), blocked = state.blocked.includes(key) ? state.blocked.filter((x) => x !== key) : [...state.blocked, key]
  try { localStorage.setItem(BLOCKED, JSON.stringify(blocked)) } catch { /* the current session still applies it */ }
  set({ blocked, recent: state.recent.filter((c) => !blocked.includes(c.user.toLowerCase())) })
}
export function clean(text: string): string | null {
  const value = text.replace(/\s+/g, ' ').trim()
  if (!value || value.normalize('NFKC').startsWith('!') || /https?:\/\/|www\.|\.(com|cn|tv|gg)\b/i.test(value)) return null
  return [...value].slice(0, 80).join('')
}
const incoming = new AudienceInbox<Chat>()
function arrive(user: string, text: string, from: Chat['from'], id = Math.random().toString(36).slice(2, 10)) {
  const name = user.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 24) || tr("观众")
  const raw = text.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500), now = Date.now()
  if (!raw || isBlocked(name) || /https?:\/\/|www\.|\.(com|cn|tv|gg)\b/i.test(raw)) return
  for (const [key, at] of seenMessages) if (now - at >= 60_000) seenMessages.delete(key)
  if (seenMessages.has(id)) return
  seenMessages.set(id, now)
  if (seenMessages.size > 1000) seenMessages.delete(seenMessages.keys().next().value!)
  const message: Chat = { id, user: name, text: raw, from, at: now }
  audienceListeners.forEach((f) => f(message))
  set({ recent: [...state.recent, { ...message, text: [...raw].slice(0, 80).join('') }].slice(-40) })
  const value = clean(raw)
  if (!value) return
  const aiMessage = { ...message, text: value }
  if (incoming.push(aiMessage)) listeners.forEach((f) => f(aiMessage))
}
export const simulate = (user: string, text: string) => arrive(user || tr("测试观众"), text, 'test')
function given(user: string, body: EventBody, from: Chat['from'], id = Math.random().toString(36).slice(2, 10)) {
  const name = user.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 24) || tr("观众"), now = Date.now(), key = 'event:' + id
  if (isBlocked(name) || seenMessages.has(key)) return
  for (const [k, at] of seenMessages) if (now - at >= 60_000) seenMessages.delete(k)
  seenMessages.set(key, now)
  const event = { id, user: name, from, ...body } as AudienceEvent
  eventListeners.forEach((f) => f(event))
}
/** a pretend cheer, subscription or gift (the settings' 试一下), counted as a real one */
export const simulateEvent = (body: EventBody) => given(tr("测试观众"), body, 'test')

// IRC tags (twitch.tv/tags): key=value;…, with \s \: \\ \r \n standing for what they replace
const tagsOf = (raw: string | undefined) => new Map((raw ?? '').split(';').filter(Boolean).map((kv) => {
  const at = kv.indexOf('='), key = at < 0 ? kv : kv.slice(0, at), value = at < 0 ? '' : kv.slice(at + 1)
  return [key, value.replace(/\\(.)/g, (_, c: string) => ({ s: ' ', ':': ';', '\\': '\\', r: '\r', n: '\n' } as Record<string, string>)[c] ?? c)]
}))
/** a cheer or subscription from another channel of a Shared Chat session: seen here, given there */
const elsewhere = (tags: Map<string, string>) => !!tags.get('source-room-id') && !!tags.get('room-id') && tags.get('source-room-id') !== tags.get('room-id')
// a bundle of gifts (submysterygift, N) is followed by N notices of one gift each (subgift): counted once, as the bundle.
// Known by the bundle's id when they carry it, else by the giver, for two minutes
const bundles = new Map<string, { left: number; at: number }>()
function partOfBundle(tags: Map<string, string>, now: number) {
  for (const [key, b] of bundles) if (now - b.at > 120_000 || b.left <= 0) bundles.delete(key)
  const bundle = tags.get('msg-param-community-gift-id'), giver = tags.get('login')
  const b = (bundle && bundles.get('id:' + bundle)) || (giver && bundles.get('by:' + giver))
  if (!b) return false
  b.left--
  return true
}
function notice(tags: Map<string, string>) {
  if (elsewhere(tags)) return
  const kind = tags.get('msg-id'), user = tags.get('display-name') || tags.get('login') || '', id = tags.get('id'), now = Date.now()
  if (kind === 'sub' || kind === 'resub') given(user, { kind: 'sub' }, 'twitch', id)
  else if (kind === 'submysterygift') {
    const count = Math.max(1, Math.min(100, Number(tags.get('msg-param-mass-gift-count')) || 1)), entry = { left: count, at: now }
    const bundle = tags.get('msg-param-community-gift-id'), giver = tags.get('login')
    if (bundle) bundles.set('id:' + bundle, entry)
    if (giver) bundles.set('by:' + giver, entry)
    given(user, { kind: 'gift', count }, 'twitch', id)
  } else if (kind === 'subgift' && !partOfBundle(tags, now)) given(user, { kind: 'gift', count: 1 }, 'twitch', id)
}
let ws: WebSocket | null = null, epoch = 0
let retryTimer: ReturnType<typeof setTimeout> | undefined
function openTwitch(channel: string, generation: number, attempt: number) {
  if (generation !== epoch) return
  const socket = new WebSocket('wss://irc-ws.chat.twitch.tv:443')
  ws = socket
  socket.onopen = () => {
    if (ws !== socket) return
    // commands: subscriptions and gifts (USERNOTICE); tags: who, the message's id, the Bits of a cheer
    socket.send('CAP REQ :twitch.tv/tags twitch.tv/commands'); socket.send('PASS SCHMOOPIIE')
    socket.send('NICK justinfan' + (10000 + Math.floor(Math.random() * 80000)))
    socket.send('JOIN #' + channel)
  }
  socket.onmessage = (event) => {
    if (ws !== socket || generation !== epoch) return
    for (const line of String(event.data).split('\r\n')) {
      if (line.startsWith('PING')) { socket.send(line.replace('PING', 'PONG')); continue }
      if (/^(?:@\S+ )?(?::\S+ )?RECONNECT\b/.test(line)) { socket.close(); continue }
      if (/ 366 /.test(line) || / JOIN #/.test(line)) { attempt = 0; set({ status: 'on', error: '' }) }
      const match = line.match(/^(?:@(\S+) )?:([^!\s]+)!\S+ PRIVMSG #\S+ :(.*)$/)
      if (match) {
        const name = match[1]?.match(/(?:^|;)display-name=([^;]*)/)?.[1] || match[2]
        const id = match[1]?.match(/(?:^|;)id=([^;]*)/)?.[1]
        const tags = tagsOf(match[1]), bits = Number(tags.get('bits'))
        if (bits > 0 && !elsewhere(tags)) given(name, { kind: 'cheer', bits: Math.min(bits, 1_000_000) }, 'twitch', id)
        arrive(name, match[3], 'twitch', id)
        continue
      }
      const user = line.match(/^(?:@(\S+) )?:\S+ USERNOTICE #\S+/)
      if (user) notice(tagsOf(user[1]))
    }
  }
  socket.onerror = () => { if (ws === socket) set({ error: tr("连接中断，正在重试") }) }
  socket.onclose = () => {
    if (ws !== socket || generation !== epoch) return
    ws = null
    // tried again until it is back or you disconnect (a network drop ends nothing): 2, 4, 8 … s, at most a minute apart
    const delay = Math.min(60_000, 2000 * 2 ** attempt)
    set({ status: 'connecting', error: tr("连接中断，") + delay / 1000 + tr(" 秒后重试") })
    retryTimer = setTimeout(() => openTwitch(channel, generation, attempt + 1), delay)
  }
}
export function connectTwitch(channel: string) {
  disconnect()
  const name = channel.trim().toLowerCase().replace(/^#|^https?:\/\/(www\.)?twitch\.tv\//, '').replace(/\/.*$/, '')
  if (!/^[a-z0-9_]{3,25}$/.test(name)) { set({ status: 'error', error: tr("频道名不对：请输入 twitch.tv/ 后面的频道名") }); return }
  try { localStorage.setItem(KEY, name) } catch { /* this connection still works */ }
  set({ status: 'connecting', channel: name, error: '' })
  openTwitch(name, epoch, 0)
}
export function disconnect() {
  epoch++; clearTimeout(retryTimer)
  const socket = ws; ws = null; socket?.close()
  incoming.clear(); seenMessages.clear(); bundles.clear()
  set({ status: 'off', error: '' })
}
