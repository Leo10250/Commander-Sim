import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { createRequire } from 'node:module'
import test, { type TestContext } from 'node:test'
import { PROTOCOL } from '../src/game/delivery'

// PeerJS ships its Node entry as CommonJS with getters for the named exports.
const require = createRequire(import.meta.url)
const { Room, savedSeat } = require('../src/room.ts') as typeof import('../src/room')

class Channel extends EventEmitter {
  open = true
  label = 'alder'
  metadata = { v: PROTOCOL }
  sent: string[] = []
  constructor(readonly peer: string) { super() }
  send(data: string) { this.sent.push(data) }
  close() {
    if (!this.open) return
    this.open = false
    this.emit('close')
  }
}

function network(t: TestContext) {
  let now = 100_000
  t.mock.method(Date, 'now', () => now)
  t.mock.method(performance, 'now', () => now)
  const store = new Map<string, string>()
  const pulses: (() => void)[] = []
  const page = Object.assign(new EventTarget(), {
    RTCPeerConnection: {},
    setInterval(fn: () => void) { return -pulses.push(fn) },
    setTimeout(fn: () => void, delay: number) { if (delay < 200) fn() },
  })
  const globals = {
    window: page,
    document: { querySelector: () => true },
    location: { hostname: '127.0.0.1', port: '4212' },
    sessionStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
  }
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  const peers: Peer[] = []
  class Peer extends EventEmitter {
    open = true
    destroyed = false
    disconnected = false
    channel!: Channel
    constructor(readonly id: string) { super(); peers.push(this) }
    connect(id: string) { return this.channel = new Channel(id) }
    destroy() { this.destroyed = true }
    disconnect() { this.open = false; this.disconnected = true }
    reconnect() { this.open = true; this.disconnected = false; this.emit('open') }
  }
  t.mock.getter(require('peerjs'), 'Peer', () => Peer)

  async function start(code: string | null) {
    const events: string[] = []
    const times: string[] = []
    const room = new Room(code, {
      link: (state, reason) => events.push(reason ?? state),
      countdown: time => times.push(time),
      receive() {},
      guestSeen() {},
    })
    await Promise.resolve()
    const peer = peers.at(-1)!
    peer.emit('open')
    return { room, events, times, peer, pulse: pulses.at(-1)! }
  }
  return { start, page, advance(ms: number) { now += ms } }
}

async function pair(t: TestContext) {
  const net = network(t)
  const host = await net.start(null)
  const guest = await net.start(host.room.code)
  function handshake(visitor = guest) {
    const inbound = new Channel(visitor.peer.id)
    const outbound = visitor.peer.channel
    host.peer.emit('connection', inbound)
    outbound.emit('open')
    inbound.emit('data', outbound.sent[0])
    outbound.emit('data', inbound.sent[0])
    assert.equal(host.room.state, 'connected')
    assert.equal(visitor.room.state, 'connected')
    return { inbound, outbound }
  }
  const { inbound, outbound } = handshake()
  return {
    ...net, host, guest, inbound, outbound, handshake,
    drop() { inbound.close(); outbound.close() },
  }
}

test('a wrong code still fails immediately, and only an established link receives the grace period', async t => {
  const { start, advance } = network(t)
  const missing = await start('ABCDEF')
  missing.peer.emit('error', { type: 'peer-unavailable' })
  assert.deepEqual(missing.events, ['missing'])
  const opening = await start('ABCDEF')
  advance(16_001)
  opening.pulse()
  assert.deepEqual(opening.events, ['timeout'])
  assert.equal(savedSeat('ABCDEF'), null)
})

test('silent channels still time out promptly and a stalled signaling socket can reconnect', async t => {
  const { host, guest, handshake, advance } = await pair(t)
  advance(8501)
  for (const player of [host, guest]) {
    player.pulse()
    assert.equal(player.room.state, 'retrying')
    assert.equal(player.room.reconnectTime, '10:00')
    player.peer.open = false
  }
  advance(46_000)
  for (const player of [host, guest]) {
    player.pulse()
    assert.equal(player.peer.disconnected, true)
    player.pulse()
    assert.equal(player.peer.open, true)
  }
  handshake()
})

test('both seats retry past 45 seconds, count down in mm:ss, and get a fresh window after recovery', async t => {
  const { host, guest, drop, handshake, advance } = await pair(t)
  drop()
  for (const player of [host, guest]) assert.equal(player.room.reconnectTime, '10:00')
  advance(46_000)
  for (const player of [host, guest]) {
    player.pulse()
    assert.equal(player.room.state, 'retrying')
    assert.deepEqual(player.times, ['09:14'])
  }
  guest.peer.emit('error', { type: 'peer-unavailable' })
  advance(553_999)
  for (const player of [host, guest]) {
    player.pulse()
    assert.equal(player.room.reconnectTime, '00:01')
  }
  const { inbound, outbound } = handshake()
  advance(1)
  host.pulse()
  guest.pulse()
  inbound.close()
  outbound.close()
  for (const player of [host, guest]) assert.equal(player.room.reconnectTime, '10:00')
})

test('a reload inherits the remaining time and the ten-minute boundary releases both seats', async t => {
  const { host, guest, start, advance, drop, page } = await pair(t)
  drop()
  advance(540_000)
  page.dispatchEvent(new Event('pagehide'))
  const reloaded = await start(guest.room.code)
  assert.equal(reloaded.room.reconnectTime, '01:00')
  advance(60_000)
  for (const player of [host, reloaded]) {
    player.pulse()
    assert.equal(player.room.reconnectTime, '00:00')
    assert.equal(player.events.at(-1), 'expired')
    assert.ok(player.peer.destroyed)
  }
  assert.equal(savedSeat(guest.room.code), null)
})

test('a guest tab away from the page can resume before expiry and stops autojoining after expiry', async t => {
  const { host, guest, start, advance, page, inbound, handshake } = await pair(t)
  const code = guest.room.code
  const token = savedSeat(code)
  assert.ok(token)
  page.dispatchEvent(new Event('pagehide'))
  inbound.close()
  advance(120_000)
  const reloaded = await start(code)
  assert.equal(reloaded.room.reconnectTime, '08:00')
  const restored = handshake(reloaded)
  assert.equal(savedSeat(code), token)
  advance(600_000)
  assert.equal(savedSeat(code), token)
  page.dispatchEvent(new Event('pagehide'))
  restored.inbound.close()
  advance(600_000)
  assert.equal(savedSeat(code), null)
  host.pulse()
  assert.equal(host.events.at(-1), 'expired')
})

test('a delayed heartbeat cannot admit a late hello or welcome at expiry', async t => {
  const { host, guest, drop, advance, outbound } = await pair(t)
  drop()
  advance(599_000)
  guest.pulse()
  const pending = new Channel(guest.peer.id)
  host.peer.emit('connection', pending)
  advance(1000)
  pending.emit('data', outbound.sent[0])
  guest.peer.channel.emit('data', JSON.stringify({ type: 'welcome', v: PROTOCOL }))
  assert.deepEqual(pending.sent, [])
  for (const player of [host, guest]) assert.equal(player.events.at(-1), 'expired')
})

test('leaving a connected room ends play immediately and cancels guest recovery', async t => {
  const { host, guest, inbound, outbound, advance } = await pair(t)
  guest.room.close()
  inbound.emit('data', outbound.sent.at(-1))
  assert.equal(host.events.at(-1), 'left')
  assert.equal(savedSeat(guest.room.code), null)
  advance(600_000)
  guest.pulse()
  host.pulse()
  for (const player of [host, guest]) {
    assert.ok(player.peer.destroyed)
    assert.ok(!player.events.includes('retrying'))
  }
})

test('leaving the countdown cancels retries and removes the saved seat', async t => {
  const { guest, drop, advance, page } = await pair(t)
  drop()
  const last = guest.peer.channel
  assert.ok(savedSeat(guest.room.code))
  guest.room.close()
  page.dispatchEvent(new Event('pagehide'))
  advance(600_000)
  guest.pulse()
  assert.equal(savedSeat(guest.room.code), null)
  assert.equal(guest.peer.channel, last)
  assert.ok(guest.peer.destroyed)
  assert.deepEqual(guest.events, ['connected', 'retrying'])
})
