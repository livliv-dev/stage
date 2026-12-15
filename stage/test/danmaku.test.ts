import assert from 'node:assert/strict'
import { test } from 'node:test'
const kept = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) } })
class Socket {
  static all: Socket[] = []
  onopen?: () => void; onclose?: () => void; onerror?: () => void; onmessage?: (event: { data: string }) => void
  sent: string[] = []
  url: string
  constructor(url: string) { this.url = url; Socket.all.push(this) }
  send(text: string) { this.sent.push(text) }
  close() { this.onclose?.() }
  message(text: string) { this.onmessage?.({ data: text }) }
}
Object.defineProperty(globalThis, 'WebSocket', { configurable: true, value: Socket })
const { clean, connectTwitch, disconnect, chatState, blockUser, simulate, simulateEvent, onAudienceMessage, onAudienceEvent, onChat } = await import('../src/danmaku')
const { tr } = await import('../src/i18n')
test('links, bot commands and empty text are ignored; text truncates by Unicode characters', () => {
  for (const text of ['', ' !command', ' ！ＣＯＭＭＡＮＤ', 'https://example.org', 'www.example.org', 'example.com']) assert.equal(clean(text), null)
  assert.equal(clean(' hello\n  world '), 'hello world')
  assert.equal([...clean('😀'.repeat(100))!].length, 80)
})
test('failed Twitch connections retry after 2, 4, 8 … seconds, at most a minute apart, and never give up; manual disconnect cancels a pending retry', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  connectTwitch('https://twitch.tv/test_channel')
  assert.equal(chatState().channel, 'test_channel')
  for (const delay of [2000, 4000, 8000, 16000, 32000, 60000, 60000, 60000]) {
    Socket.all.at(-1)!.close()
    assert.deepEqual([chatState().status, chatState().error], ['connecting', tr('连接中断，') + delay / 1000 + tr(' 秒后重试')])
    const count = Socket.all.length
    t.mock.timers.tick(delay - 1); assert.equal(Socket.all.length, count)
    t.mock.timers.tick(1); assert.equal(Socket.all.length, count + 1)
  }
  connectTwitch('another'); Socket.all.at(-1)!.close(); disconnect()
  const count = Socket.all.length; t.mock.timers.tick(30_000)
  assert.equal(Socket.all.length, count); assert.equal(chatState().status, 'off')
})
test('a stale socket cannot change the new connection, and the IRC id deduplicates messages', () => {
  connectTwitch('first'); const old = Socket.all.at(-1)!
  connectTwitch('second'); const current = Socket.all.at(-1)!
  old.message(':old!old JOIN #first'); assert.equal(chatState().status, 'connecting')
  current.onopen?.(); assert.ok(current.sent.includes('JOIN #second'))
  current.message(':ok!ok JOIN #second'); assert.equal(chatState().status, 'on')
  const line = '@display-name=Viewer;id=unique-id :viewer!viewer PRIVMSG #second :Hello stage'
  const count = chatState().recent.length
  current.message(line); current.message(line)
  assert.equal(chatState().recent.length, count + 1)
  blockUser('Viewer'); assert.ok(chatState().blocked.includes('viewer'))
  simulate('VIEWER', 'hidden'); assert.ok(!chatState().recent.some((m) => m.text === 'hidden'))
  blockUser('Viewer'); disconnect()
})

test('commands reach actions once per IRC id, while AI keeps its text and command filters', () => {
  disconnect()
  const actions: string[] = [], ai: string[] = []
  const off = onAudienceMessage((c) => actions.push(c.text)), offAi = onChat((c) => ai.push(c.text))
  connectTwitch('actions')
  const socket = Socket.all.at(-1)!
  const command = '@display-name=Viewer;id=command-1 :viewer!viewer PRIVMSG #actions :!hi'
  socket.message(command); socket.message(command)
  socket.message(command.replace('command-1', 'command-2'))
  assert.deepEqual(actions, ['!hi', '!hi']); assert.deepEqual(ai, [])
  socket.message('@id=normal-1 :viewer!viewer PRIVMSG #actions :hello')
  socket.message('@id=normal-2 :viewer!viewer PRIVMSG #actions :hello')
  assert.deepEqual(actions, ['!hi', '!hi', 'hello', 'hello']); assert.deepEqual(ai, ['hello'])
  blockUser('Viewer'); simulate('Viewer', '!hi'); assert.equal(actions.length, 4)
  blockUser('Viewer'); simulate('Viewer', 'https://example.org'); assert.equal(actions.length, 4)
  off(); offAi(); disconnect()
})

test('a network drop of 15–20 s: Twitch keeps trying until the network is back, then joins again', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const seconds of [15, 20]) {
    connectTwitch('blip'); Socket.all.at(-1)!.message(':me!me JOIN #blip'); assert.equal(chatState().status, 'on')
    // the drop: the connection closes, and every one tried while the network is down fails at once
    let seen = Socket.all.length
    Socket.all.at(-1)!.close()
    for (let s = 1; s <= 120; s++) {
      t.mock.timers.tick(1000)
      for (const socket of Socket.all.slice(seen)) { if (s < seconds) socket.close(); else socket.message(':me!me JOIN #blip') }
      seen = Socket.all.length
    }
    assert.equal(chatState().status, 'on', `back on after a ${seconds} s drop`)
    disconnect()
  }
})

// the lines as Twitch sends them (dev.twitch.tv/docs/chat/irc tags): a cheer, a renewal with Prime, a bundle of three
const ROOM = 'room-id=12345678'
const cheer = (id: string, bits: number, text = 'Cheer' + bits, extra = '') => `@badge-info=;bits=${bits};display-name=Ronni;id=${id};${ROOM};user-id=1${extra} :ronni!ronni@ronni.tmi.twitch.tv PRIVMSG #ronni :${text}`
const notice = (id: string, tags: string, text = '') => `@display-name=Gifter;id=${id};login=gifter;${ROOM};${tags} :tmi.twitch.tv USERNOTICE #ronni${text ? ' :' + text : ''}`

test('cheers, subscriptions and gifts arrive as events, apart from chat: no text filter drops one, a bundle counts once', () => {
  disconnect()
  const events: string[] = []
  const off = onAudienceEvent((e) => events.push(e.kind === 'cheer' ? `cheer ${e.bits} ${e.user}` : e.kind === 'gift' ? `gift ${e.count} ${e.user}` : `sub ${e.user}`))
  connectTwitch('ronni')
  const socket = Socket.all.at(-1)!
  socket.onopen?.()
  assert.ok(socket.sent.includes('CAP REQ :twitch.tv/tags twitch.tv/commands'), 'subscriptions need twitch.tv/commands')
  socket.message(cheer('c-1', 100)); socket.message(cheer('c-1', 100))
  socket.message(cheer('c-2', 50, 'Cheer50 see https://example.org'))
  socket.message(cheer('c-3', 0, 'just chat'))
  socket.message(notice('s-1', 'msg-id=resub;msg-param-cumulative-months=6;msg-param-sub-plan=Prime;system-msg=ronni\\shas\\ssubscribed'))
  socket.message(notice('s-2', 'msg-id=sub;msg-param-sub-plan=1000', 'hi'))
  socket.message(notice('g-1', 'msg-id=submysterygift;msg-param-mass-gift-count=3;msg-param-community-gift-id=777'))
  for (const n of [1, 2, 3]) socket.message(notice('g-1-' + n, 'msg-id=subgift;msg-param-community-gift-id=777;msg-param-recipient-display-name=R' + n))
  socket.message(notice('g-2', 'msg-id=subgift;msg-param-recipient-display-name=Solo'))
  socket.message(notice('r-1', 'msg-id=raid;msg-param-viewerCount=20'))
  assert.deepEqual(events, ['cheer 100 Ronni', 'cheer 50 Ronni', 'sub Gifter', 'sub Gifter', 'gift 3 Gifter', 'gift 1 Gifter'])
  off(); disconnect()
})

test('Shared Chat: a cheer or gift given in another channel is not counted here, nor one from a blocked viewer; a pretend one is', () => {
  disconnect()
  const events: string[] = []
  const off = onAudienceEvent((e) => events.push(e.kind + ' ' + e.from))
  connectTwitch('ronni')
  const socket = Socket.all.at(-1)!
  socket.message(cheer('x-1', 100, 'Cheer100', ';source-room-id=999'))
  socket.message(notice('x-2', 'msg-id=sub;source-room-id=999'))
  socket.message(cheer('x-3', 100, 'Cheer100', ';source-room-id=12345678'))
  blockUser('Ronni'); socket.message(cheer('x-4', 100)); blockUser('Ronni')
  simulateEvent({ kind: 'gift', count: 5 })
  assert.deepEqual(events, ['cheer twitch', 'gift test'])
  off(); disconnect()
})

test('Twitch asking to reconnect (with twitch.tv/commands its line has a prefix) reconnects', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  disconnect(); connectTwitch('ronni')
  const count = Socket.all.length
  Socket.all.at(-1)!.message(':tmi.twitch.tv RECONNECT')
  t.mock.timers.tick(2000)
  assert.equal(Socket.all.length, count + 1)
  disconnect()
})
