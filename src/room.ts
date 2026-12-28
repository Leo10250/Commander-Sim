import { Peer, type DataConnection, type PeerOptions } from 'peerjs'
import { FrameWindow } from './game/frame-window'
import { validArmy, type ArmySetting, type Input } from './game/model'
import { PROTOCOL, envelope, replaceable, type Packet } from './game/delivery'
import { readPlan, type Loadout } from './game/content'
import { MAX_PACKET } from './game/validate'

export type LinkState = 'opening' | 'waiting' | 'connected' | 'retrying' | 'error'
export type Reason = 'network' | 'busy' | 'missing' | 'expired' | 'left' | 'version' | 'unsupported' | 'timeout'
export type Message =
  | ({ type: 'lobby' } & ArmySetting)
  | ({ type: 'ready'; value: boolean; plan: Loadout } & ArmySetting)
  | ({ type: 'again'; round: number } & ArmySetting)
  | ({ type: 'start'; round: number; countdown: number } & ArmySetting)
  | ({ type: 'input' } & Packet)

type Hooks = {
  link: (state: LinkState, reason?: Reason) => void
  receive: (msg: Message | ArrayBuffer) => void
}

const VERSION = PROTOCOL
const encoder = new TextEncoder()
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function generate(n = 6) {
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ALPHABET[b % 32]).join('')
}

export function codeFrom(raw: string) {
  const str = raw.toUpperCase().replace(/[\s-]/g, '')
  return str.length === 6 && [...str].every((c) => ALPHABET.includes(c)) ? str : ''
}

function sessionToken(code: string) {
  const key = 'alder-seat-' + code
  try {
    const token = sessionStorage.getItem(key) || generate(26)
    sessionStorage.setItem(key, token)
    return token
  } catch {
    return generate(26)
  }
}

function options(): PeerOptions {
  // Optional self-hosted signaling for development and LAN tests. Only the
  // handshake needs a rendezvous service. Simulation traffic uses WebRTC.
  const path = import.meta.env.VITE_SIGNAL_URL as string | undefined
  // PeerJS retired its free TURN service. Its distributed defaults still point
  // at those servers. Use active STUN endpoints for direct connections.
  const config: RTCConfiguration = {
    iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:stun.l.google.com:19302' }],
  }
  if (!path) return { secure: true, config }
  const url = new URL(path)
  const secure = url.protocol === 'https:'
  return {
    host: url.hostname,
    path: url.pathname,
    port: Number(url.port) || (secure ? 443 : 80),
    secure,
    config: url.hostname === '127.0.0.1' ? { iceServers: [] } : config,
  }
}

export class Room {
  readonly code: string
  readonly host: boolean
  state: LinkState = 'opening'
  ping = 0
  slowUntil = 0
  private frames = new FrameWindow()
  private previous?: Input
  private round = 0
  private terminal?: { tick: number; data: ArrayBuffer; at: number }
  // Each settings page, start and full resume supersedes older lobby votes.
  private version = 0
  private vote = 0
  get revision() { return this.version }
  private hooks: Hooks
  private peer?: Peer
  private channel?: DataConnection
  private started = performance.now()
  private lastSeen = this.started
  private lastPing = 0
  private tryAt = 0
  private retryAt = 0
  private token: string
  private paired = false
  private ended = false
  private pulse: number
  private hostId: string

  constructor(code: string | null, hooks: Hooks) {
    this.hooks = hooks
    this.host = !code
    this.code = code || generate()
    this.token = this.host ? '' : sessionToken(this.code)
    this.hostId = 'alder-room-' + this.code
    this.pulse = window.setInterval(() => this.maintain(), 500)
    queueMicrotask(() => this.open())
  }

  private set(next: LinkState) {
    if (this.ended || this.state === next) return
    this.state = next
    this.hooks.link(next)
  }

  private open() {
    if (this.ended) return
    if (!window.RTCPeerConnection) return this.fail('unsupported')
    const peer = new Peer(this.host ? this.hostId : 'alder-guest-' + generate(16), options())
    this.peer = peer
    peer.on('open', () => {
      if (this.ended || peer !== this.peer || this.channel) return
      if (this.host && !this.paired) this.set('waiting')
      if (!this.host) this.dial()
    })
    peer.on('connection', (conn) => {
      if (!this.host || this.ended || conn.label !== 'alder') {
        conn.close()
        return
      }
      this.listen(conn)
    })
    peer.on('call', (call) => call.close())
    peer.on('error', (e) => {
      if (peer !== this.peer || this.ended) return
      if (e.type === 'peer-unavailable' && !this.host) {
        if (this.paired) this.lost()
        else this.fail('missing')
      } else if (e.type === 'unavailable-id') this.fail('busy')
      else if (e.type === 'browser-incompatible') this.fail('unsupported')
      else if (peer.destroyed && !this.channel?.open) this.fail('network')
    })
  }

  private dial() {
    if (!this.peer?.open || this.host || this.ended || this.channel) return
    this.tryAt = performance.now()
    const conn = this.peer.connect(this.hostId, {
      label: 'alder',
      serialization: 'raw',
      reliable: true,
      metadata: { v: VERSION },
    })
    if (!conn) {
      this.fail('network')
      return
    }
    this.channel = conn
    this.listen(conn)
  }

  private listen(c: DataConnection) {
    const timeout = window.setTimeout(() => {
      if (this.channel !== c) c.close()
    }, 11000)
    c.on('open', () => {
      if (this.ended) {
        c.close()
        return
      }
      if (!this.host) c.send(JSON.stringify({ type: 'hello', token: this.token, v: VERSION }))
    })
    const reject = (reason: Reason) => {
      if (c.open) c.send(JSON.stringify({ type: 'deny', reason }))
      window.setTimeout(() => c.close(), 180)
    }
    c.on('error', () => {
      if (this.channel === c) this.lost()
    })
    c.on('close', () => {
      clearTimeout(timeout)
      if (this.channel === c) this.lost()
    })
    c.on('data', (data) => {
      if (this.ended) return
      if (data instanceof ArrayBuffer) {
        if (!this.host && this.channel === c && this.state === 'connected' && data.byteLength < MAX_PACKET) {
          this.lastSeen = performance.now()
          this.hooks.receive(data)
        }
        return
      }
      if (typeof data !== 'string' || data.length > 1536 || encoder.encode(data).length > 1536) return
      let msg
      try {
        msg = JSON.parse(data)
      } catch {
        return
      }
      if (!msg || typeof msg.type !== 'string') return
      if (this.host && msg.type === 'hello') {
        if (msg.v !== VERSION || c.metadata?.v !== VERSION) {
          reject('version')
          return
        }
        if (typeof msg.token !== 'string' || !/^[A-Z2-9]{26}$/.test(msg.token)) return
        if (this.token && this.token !== msg.token) {
          reject('busy')
          return
        }
        const previous = this.channel
        this.channel = c
        if (previous && previous !== c) {
          previous.close()
          this.set('retrying')
        }
        this.token = msg.token
        c.send(JSON.stringify({ type: 'welcome', v: VERSION }))
        this.accept()
        return
      }
      if (this.channel !== c) return
      if (!this.host && msg.type === 'deny') {
        this.fail(msg.reason === 'version' ? 'version' : 'busy')
        return
      }
      if (!this.host && msg.type === 'welcome') {
        if (msg.v !== VERSION) return this.fail('version')
        this.accept()
        return
      }
      if (this.state !== 'connected') return
      this.lastSeen = performance.now()
      switch (msg.type) {
        case 'seen':
          if (this.host && msg.round === this.round && Number.isInteger(msg.tick)) {
            this.frames.seen(msg.round, msg.tick)
            if (this.terminal?.tick === msg.tick) this.terminal = undefined
          }
          break
        case 'bye':
          this.fail('left')
          break
        case 'ping':
          if (typeof msg.at === 'number') c.send(JSON.stringify({ type: 'pong', at: msg.at }))
          break
        case 'pong':
          if (msg.at === this.lastPing) this.ping = Math.max(1, Math.round(performance.now() - msg.at))
          break
        case 'lobby':
          if (!this.host && validArmy(msg.size, msg.growth) && this.nextPage(msg.revision))
            this.hooks.receive({ type: 'lobby', size: msg.size, growth: msg.growth })
          break
        case 'ready': {
          const plan = readPlan(msg.plan)
          if (this.host && typeof msg.value === 'boolean' && validArmy(msg.size, msg.growth) && plan &&
              msg.revision === this.version && Number.isSafeInteger(msg.vote) && msg.vote > this.vote) {
            this.vote = msg.vote
            this.hooks.receive({ type: 'ready', value: msg.value, size: msg.size, growth: msg.growth, plan })
          }
          break
        }
        case 'start':
          if (
            !this.host &&
            validArmy(msg.size, msg.growth) &&
            Number.isSafeInteger(msg.round) &&
            msg.round > 0 &&
            typeof msg.countdown === 'number' &&
            msg.countdown >= 0 &&
            msg.countdown <= 4000 &&
            this.nextPage(msg.revision)
          )
            this.hooks.receive({ type: 'start', round: msg.round, size: msg.size, growth: msg.growth, countdown: msg.countdown })
          break
        case 'again':
          if (validArmy(msg.size, msg.growth) && Number.isSafeInteger(msg.round) && msg.round > 0)
            this.hooks.receive({ type: 'again', round: msg.round, size: msg.size, growth: msg.growth })
          break
        case 'input': {
          if (!this.host) break
          if (envelope(msg)) {
            // Never forward an untrusted seat, message type or transport option.
            const { round, tick, life, sample, id, retry, clear, cmd } = msg
            this.hooks.receive({ type: 'input', round, tick, life, sample, id, retry, clear, cmd })
          }
          break
        }
      }
    })
  }

  private nextPage(n: number) {
    if (!Number.isSafeInteger(n) || n <= this.version) return false
    this.version = n
    this.vote = 0
    return true
  }

  private accept() {
    this.previous = undefined
    this.lastSeen = performance.now()
    this.paired = true
    this.set('connected')
  }

  private lost() {
    if (this.ended) return
    const c = this.channel
    this.channel = undefined
    c?.close()
    if (!this.paired) {
      this.fail('timeout')
      return
    }
    if (this.state !== 'retrying') this.started = performance.now()
    this.retryAt = performance.now() + 800
    this.set('retrying')
  }

  private maintain() {
    if (this.ended) return
    const now = performance.now()
    if (this.peer?.disconnected && !this.peer.destroyed && now > this.tryAt + 2500) {
      this.tryAt = now
      try {
        this.peer.reconnect()
      } catch {
        /* next heartbeat */
      }
    }
    if (this.state === 'connected') {
      if (now - this.lastSeen > 8500 || !this.channel?.open) {
        this.lost()
        return
      }
      if (now - this.lastPing > 1250) {
        this.lastPing = now
        this.channel.send(JSON.stringify({ type: 'ping', at: now }))
      }
      // The worker stops on the last tick. Unlike ordinary frames a missed
      // result cannot heal itself on the following publication.
      if (this.terminal && now - this.terminal.at >= 450 && this.channel.dataChannel.bufferedAmount < 4096) {
        this.terminal.at = now
        this.channel.send(this.terminal.data)
      }
    } else if (this.state === 'opening' && now - this.started > 16000) {
      this.fail(this.peer?.open ? 'timeout' : 'network')
    } else if (this.state === 'retrying') {
      if (now - this.started > 45000) {
        this.fail('expired')
        return
      }
      if (!this.host && now > this.retryAt) {
        if (this.channel && now - this.tryAt > 9000) this.lost()
        if (!this.channel) this.dial()
      }
    }
  }

  seen(round: number, tick: number) {
    const conn = this.channel
    if (conn?.open && !this.host && this.state === 'connected')
      conn.send(JSON.stringify({ type: 'seen', round, tick }))
  }

  send(msg: Message | ArrayBuffer, essential = false, tick = 0) {
    const conn = this.channel
    if (!conn?.open || this.state !== 'connected') return
    if (msg instanceof ArrayBuffer) {
      if (msg.byteLength >= MAX_PACKET) return
      // Drop superseded frames under backpressure, never a round's last one.
      const now = performance.now()
      if (essential) this.terminal = { tick, data: msg, at: now }
      if (essential || this.frames.admit(tick, msg.byteLength, conn.dataChannel.bufferedAmount, now)) conn.send(msg)
      else this.slowUntil = now + 1500
    } else {
      if (msg.type === 'start' || msg.type === 'lobby') {
        this.terminal = undefined
        this.round = msg.type === 'start' ? msg.round : 0
        this.frames.reset(this.round)
        this.slowUntil = 0
        this.nextPage(this.version + 1)
        conn.send(JSON.stringify({ ...msg, revision: this.version }))
        return
      }
      if (msg.type === 'ready') {
        conn.send(JSON.stringify({ ...msg, revision: this.version, vote: ++this.vote }))
        return
      }
      if (msg.type === 'input' && !msg.retry) {
        if (conn.dataChannel.bufferedAmount > 4096 && replaceable(msg, this.previous)) return
        this.previous = msg.cmd
      }
      conn.send(JSON.stringify(msg))
    }
  }

  private fail(reason: Reason) {
    if (this.ended) return
    this.state = 'error'
    this.close(false)
    this.hooks.link('error', reason)
  }

  close(notify = true) {
    if (this.ended) return
    this.ended = true
    clearInterval(this.pulse)
    if (notify && this.channel?.open) this.channel.send(JSON.stringify({ type: 'bye' }))
    const peer = this.peer
    window.setTimeout(() => peer?.destroy(), notify ? 160 : 0)
  }
}
