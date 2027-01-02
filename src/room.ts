import { Peer, type DataConnection, type PeerOptions } from 'peerjs'
import { FrameWindow, WorldQueue } from './game/frame-window'
import { compressWorld, WorldReader, WorldWriter } from './game/expeditionFrames'
import type { FieldReply } from './game/runner'
import { clock, validArmy, type ArmySetting, type Input } from './game/model'
import { PROTOCOL, envelope, replaceable, type Packet } from './game/delivery'
import { readPlan, type Loadout } from './game/content'
import { MAX_PACKET } from './game/validate'
import { validLook } from './game/appearance'

export type LinkState = 'opening' | 'waiting' | 'connected' | 'retrying' | 'error'
export type Reason = 'network' | 'busy' | 'missing' | 'expired' | 'left' | 'version' | 'unsupported' | 'timeout' | 'replaced'
// The guest approves the saved seats and rules on this lobby revision.
// The checkpoint, its storage key and previous room credentials stay local.
type LobbySettings = ArmySetting & { resumeTick?: number }
export type Message =
  | ({ type: 'lobby'; look: number; guestLook?: number } & LobbySettings)
  | { type: 'look'; look: number }
  | ({ type: 'ready'; value: boolean; plan: Loadout; look: number } & LobbySettings)
  | ({ type: 'again'; round: number } & ArmySetting)
  | ({ type: 'start'; round: number; countdown: number } & LobbySettings)
  | ({ type: 'input' } & Packet)
  | { type: 'adventure'; round: number; action: unknown }
  | { type: 'fieldReply'; round: number; result: FieldReply['result'] }

type Hooks = {
  link: (state: LinkState, reason?: Reason) => void
  countdown: (time: string) => void
  receive: (msg: Message | ArrayBuffer) => void
  guestSeen: (round: number, tick: number) => void
}

const VERSION = PROTOCOL
const RECONNECT_MS = 10 * 60 * 1000
function readSettings({ size, growth, coop, expedition, kingdoms, resumeTick }: LobbySettings & {coop?:unknown}) {
  if (resumeTick !== undefined && (!expedition || !Number.isSafeInteger(resumeTick) || resumeTick < 0)) return
  if (validArmy(size, growth, coop, expedition, kingdoms)) return { size, growth, expedition, kingdoms, resumeTick }
}

const encoder = new TextEncoder()
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function generate(n = 6) {
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ALPHABET[b % 32]).join('')
}

export function codeFrom(raw: string) {
  const str = raw.toUpperCase().replace(/[\s-]/g, '')
  return str.length === 6 && [...str].every((c) => ALPHABET.includes(c)) ? str : ''
}

// Only a guest who reached the host should retry on reload. A mistyped code needs
// immediate feedback, even after the player tries the same code again.
function storedSeat(code: string) {
  try {
    const key = 'alder-seat-' + code
    const value = sessionStorage.getItem(key)
    if (!value) return null
    // Connected tabs and older builds store just the token. A tab that
    // reloads during an outage must keep the original deadline.
    const match = /^([A-Z2-9]{26})(?::(\d+))?$/.exec(value)
    const until = Number(match?.[2] ?? 0)
    const now = Date.now()
    if (match && (!match[2] || (until > now && until <= now + RECONNECT_MS))) return { token: match[1], until }
    sessionStorage.removeItem(key)
    return null
  } catch {
    return null
  }
}

export function savedSeat(code: string) {
  return storedSeat(code)?.token ?? null
}

function options(): PeerOptions {
  // The LAN launcher serves the game and signaling on one private address.
  if (document.querySelector('meta[name="commander-lan"]')) {
    return {
      host: location.hostname,
      port: Number(location.port),
      path: '/rooms',
      secure: false,
      config: { iceServers: [] },
    }
  }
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
  private terminal?: { tick: number; parts: ArrayBuffer[]; at: number }
  private expedition = false
  private reader?: WorldReader
  private writer?: WorldWriter
  private worldDelta = false
  private guestKingdoms = false
  private requiresKingdoms = false
  get canSeparate() { return this.state !== 'connected' || this.guestKingdoms }
  private packing = new WorldQueue()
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
  private retryUntil: number
  private token: string
  private paired = false
  private returning: boolean
  private readonly guestId = 'alder-guest-' + generate(16)
  private readonly signalToken = generate(26)
  private guestPeer?: string
  private ended = false
  private pulse: number
  private hostId: string

  constructor(code: string | null, hooks: Hooks) {
    this.hooks = hooks
    this.host = !code
    this.code = code || generate()
    const saved = this.host ? null : storedSeat(this.code)
    this.returning = !!saved
    this.token = this.host ? '' : saved?.token || generate(26)
    this.retryUntil = saved?.until ?? 0
    if (!this.host) window.addEventListener('pagehide', this.leavingPage)
    this.hostId = 'alder-room-' + this.code
    this.pulse = window.setInterval(() => this.maintain(), 500)
    queueMicrotask(() => {
      if (this.retryUntil) this.set('retrying')
      this.open()
    })
  }

  private saveSeat(until: number) {
    try {
      sessionStorage.setItem('alder-seat-' + this.code, this.token + (until ? ':' + until : ''))
    } catch { /* storage is optional */ }
  }

  private leavingPage = () => {
    if (this.returning) this.saveSeat(this.retryUntil || Date.now() + RECONNECT_MS)
  }

  get reconnectTime() {
    return clock(Math.max(0, Math.ceil((this.retryUntil - Date.now()) / 1000))).padStart(5, '0')
  }

  private expired() {
    if (!this.retryUntil || Date.now() < this.retryUntil) return false
    this.fail('expired')
    return true
  }

  private set(next: LinkState) {
    if (this.ended || this.state === next) return
    this.state = next
    this.hooks.link(next)
  }

  private open() {
    if (this.ended || this.expired()) return
    if (!window.RTCPeerConnection) return this.fail('unsupported')
    // Reuse the signaling identity across new sockets, never the seat token.
    this.tryAt = performance.now()
    const peer = new Peer(this.host ? this.hostId : this.guestId, { ...options(), token: this.signalToken })
    this.peer = peer
    peer.on('open', () => {
      if (this.ended || peer !== this.peer || this.channel || this.expired()) return
      if (this.host && !this.paired) this.set('waiting')
      if (!this.host) this.dial()
    })
    peer.on('connection', (conn) => {
      if (!this.host || this.ended || peer !== this.peer || conn.label !== 'alder' || this.expired()) {
        conn.close()
        return
      }
      this.listen(conn)
    })
    peer.on('call', (call) => call.close())
    peer.on('error', (e) => {
      if (peer !== this.peer || this.ended) return
      if (e.type === 'peer-unavailable' && !this.host) {
        if (this.channel?.open && this.state === 'connected') return
        if (this.paired || this.returning) this.lost()
        else this.fail('missing')
      } else if (e.type === 'unavailable-id') this.fail('busy')
      else if (e.type === 'browser-incompatible') this.fail('unsupported')
      else if (peer.destroyed && !this.channel?.open) {
        if (this.paired || this.returning) this.lost()
        else this.fail('network')
      }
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
      if (this.paired || this.returning) this.lost()
      else this.fail('network')
      return
    }
    this.channel = conn
    this.listen(conn)
  }

  private listen(c: DataConnection) {
    let admitted = false
    const timeout = window.setTimeout(() => {
      if (this.channel !== c) c.close()
    }, 11000)
    c.on('open', () => {
      if (this.ended || this.expired()) {
        c.close()
        return
      }
      if (this.host || this.channel !== c) return
      // The host reserves the seat as soon as it sees hello. Preserve
      // the token across a reload even if welcome never makes it back.
      if (!this.returning) {
        this.returning = true
        this.saveSeat(0)
      }
      c.send(JSON.stringify({ type: 'hello', token: this.token, resuming: this.paired, v: VERSION, worldDelta: 1, kingdoms: 1 }))
    })
    const reject = (reason: Reason, link = c) => {
      if (link.open) link.send(JSON.stringify({ type: 'deny', reason }))
      window.setTimeout(() => link.close(), 180)
    }
    c.on('error', () => {
      if (this.channel === c) this.lost()
    })
    c.on('close', () => {
      clearTimeout(timeout)
      if (this.channel === c) this.lost()
    })
    c.on('data', (data) => {
      // Background tabs can receive hello or welcome before their next pulse.
      if (this.ended || this.expired()) return
      if (data instanceof ArrayBuffer) {
        if (!this.host && this.channel === c && this.state === 'connected' && data.byteLength < MAX_PACKET) {
          this.lastSeen = performance.now()
          const reader = this.reader
          if (reader) {
            void reader.read(data).then(frame => {
              if (frame && !this.ended && this.reader === reader && this.channel === c && this.state === 'connected')
                this.hooks.receive(frame)
            })
          } else this.hooks.receive(data)
        }
        return
      }
      const limit = this.host && this.expedition && this.channel === c ? 4096 : 1536
      if (typeof data !== 'string' || data.length > limit) return
      const bytes = encoder.encode(data).length
      if (bytes > limit) return
      let msg
      try {
        msg = JSON.parse(data)
      } catch {
        return
      }
      if (!msg || typeof msg.type !== 'string' || (bytes > 1536 && msg.type !== 'adventure')) return
      if (this.host && msg.type === 'hello') {
        if (admitted) return
        if (msg.v !== VERSION || c.metadata?.v !== VERSION || (this.requiresKingdoms && msg.kingdoms !== 1)) {
          reject('version')
          return
        }
        if (typeof msg.token !== 'string' || !/^[A-Z2-9]{26}$/.test(msg.token)) return
        if (this.token && this.token !== msg.token) {
          reject('busy')
          return
        }
        // Duplicating a tab copies its sessionStorage. A fresh page may
        // reclaim this seat, but the former page must never dial it back,
        // even if its final notice was lost when the old link closed.
        if (msg.resuming && this.guestPeer && this.guestPeer !== c.peer) {
          reject('replaced')
          return
        }
        admitted = true
        this.guestPeer = c.peer
        const previous = this.channel
        this.channel = c
        if (previous && previous !== c) {
          reject('replaced', previous)
          this.set('retrying')
        }
        this.token = msg.token
        this.worldDelta = msg.worldDelta === 1
        this.guestKingdoms = msg.kingdoms === 1
        c.send(JSON.stringify({ type: 'welcome', v: VERSION }))
        this.accept()
        return
      }
      if (this.channel !== c) return
      if (!this.host && msg.type === 'deny') {
        this.fail(msg.reason === 'version' || msg.reason === 'replaced' ? msg.reason : 'busy')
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
          if (this.host && msg.round === this.round && Number.isSafeInteger(msg.tick)) {
            // Terminal frames are self-contained and bypass the ordinary window.
            if (this.terminal?.tick === msg.tick) this.terminal = undefined
            if (this.writer && (msg.revision !== this.version || !Number.isSafeInteger(msg.world) || msg.world <= 0)) break
            if (!this.frames.seen(this.round, msg.tick)) break
            this.writer?.seen(msg.world)
            if (this.expedition) this.hooks.guestSeen(this.round, msg.tick)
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
        case 'lobby': {
          const settings = readSettings(msg)
          if (!this.host && settings && validLook(msg.look) &&
              (settings.resumeTick === undefined || validLook(msg.guestLook)) && this.nextPage(msg.revision)) {
            this.resetRound(0, false)
            this.hooks.receive({ type: 'lobby', ...settings, look: msg.look,
              guestLook: settings.resumeTick === undefined ? undefined : msg.guestLook })
          }
          break
        }
        case 'look':
          // A preview only changes the sender's seat on this lobby page.
          if (!this.round && this.version && msg.revision === this.version && validLook(msg.look))
            this.hooks.receive({ type: 'look', look: msg.look })
          break
        case 'ready': {
          const plan = readPlan(msg.plan)
          const settings = readSettings(msg)
          if (this.host && typeof msg.value === 'boolean' && settings && plan && validLook(msg.look) &&
              msg.revision === this.version && Number.isSafeInteger(msg.vote) && msg.vote > this.vote) {
            this.vote = msg.vote
            this.hooks.receive({ type: 'ready', value: msg.value, ...settings, plan, look: msg.look })
          }
          break
        }
        case 'start': {
          const settings = readSettings(msg)
          if (
            !this.host &&
            settings &&
            Number.isSafeInteger(msg.round) &&
            msg.round > 0 &&
            typeof msg.countdown === 'number' &&
            msg.countdown >= 0 &&
            msg.countdown <= 4000 &&
            this.nextPage(msg.revision)
          ) {
            if (msg.expedition && typeof DecompressionStream === 'undefined') return this.fail('unsupported')
            this.resetRound(msg.round, !!msg.expedition)
            this.hooks.receive({ type: 'start', round: msg.round, ...settings, countdown: msg.countdown })
          }
          break
        }
        case 'again': {
          const settings = readSettings(msg)
          if (settings && Number.isSafeInteger(msg.round) && msg.round > 0)
            this.hooks.receive({ type: 'again', round: msg.round, ...settings })
          break
        }
        case 'adventure':
          if (this.host && this.expedition && msg.round === this.round)
            this.hooks.receive({ type: 'adventure', round: msg.round, action: msg.action })
          break
        case 'fieldReply':
          if (!this.host && this.expedition && msg.round === this.round)
            this.hooks.receive({ type: 'fieldReply', round: msg.round, result: msg.result })
          break
        case 'input': {
          if (!this.host) break
          if (envelope(msg, this.expedition ? Number.MAX_SAFE_INTEGER : undefined)) {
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

  private resetRound(round: number, expedition: boolean) {
    this.packing.reset()
    this.terminal = undefined
    this.round = round
    this.expedition = expedition
    this.reader = expedition && !this.host ? new WorldReader() : undefined
    this.writer = expedition && this.host && this.worldDelta ? new WorldWriter() : undefined
    this.frames.reset(round)
    this.slowUntil = 0
  }

  private accept() {
    if (!this.host && this.retryUntil) this.saveSeat(0)
    this.retryUntil = 0
    this.previous = undefined
    this.lastSeen = performance.now()
    this.paired = true
    this.set('connected')
  }

  private lost() {
    if (this.ended) return
    this.packing.reset()
    const c = this.channel
    this.channel = undefined
    c?.close()
    if (!this.paired && !this.returning) {
      this.fail('timeout')
      return
    }
    if (!this.retryUntil) {
      this.retryUntil = Date.now() + RECONNECT_MS
      if (!this.host) this.saveSeat(this.retryUntil)
    }
    this.retryAt = performance.now() + 800
    this.set('retrying')
  }

  private maintain() {
    if (this.ended || this.expired()) return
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
        for (const part of this.terminal.parts) this.channel.send(part)
      }
    } else if (this.state === 'opening' && now - this.started > 16000) {
      if (this.returning) this.lost()
      else this.fail(this.peer?.open ? 'timeout' : 'network')
    } else if (this.state === 'retrying') {
      this.hooks.countdown(this.reconnectTime)
      if (this.peer?.destroyed && now > this.retryAt) {
        this.retryAt = now + 2500
        this.open()
      } else if (this.peer && !this.peer.open && !this.peer.disconnected && now - this.tryAt > 16000) {
        // A socket can stay half-open without ever acknowledging our ID.
        this.peer.disconnect()
      } else if (!this.host && now > this.retryAt) {
        if (this.channel && now - this.tryAt > 9000) {
          // A Wi-Fi change can leave the previous websocket half-open.
          // A new offer needs a live signaling socket as well as new ICE.
          this.lost()
          this.peer?.disconnect()
          this.tryAt = now - 2500
        } else if (!this.channel) this.dial()
      }
    }
  }

  seen(round: number, tick: number, data: ArrayBuffer) {
    const conn = this.channel
    if (conn?.open && !this.host && this.state === 'connected') {
      const world = this.reader?.idFor(data)
      conn.send(JSON.stringify({ type: 'seen', round, tick, world, revision: world && this.version }))
    }
  }

  private publish(conn: DataConnection, parts: ArrayBuffer[], essential: boolean, tick: number) {
    const now = performance.now()
    const bytes = parts.reduce((sum, p) => sum + p.byteLength, 0)
    if (essential) this.terminal = { tick, parts, at: now }
    if (essential || this.frames.admit(tick, bytes, conn.dataChannel.bufferedAmount, now)) {
      for (const part of parts) conn.send(part)
      return true
    }
    this.slowUntil = now + 1500
    return false
  }

  private publishWorld(conn: DataConnection, data: ArrayBuffer, essential: boolean, tick: number) {
    if (this.terminal && !essential) return
    return this.packing.send(essential, async current => {
      // Recheck credits when a waiting snapshot actually starts compression.
      const now = performance.now()
      if (!essential && this.frames.saturated(now)) {
        this.slowUntil = now + 1500
        return
      }
      const connected = () => current() && this.channel === conn && conn.open && this.state === 'connected'
      try {
        const publish = (parts: ArrayBuffer[]) => connected() && this.publish(conn, parts, essential, tick)
        if (this.writer && !essential) await this.writer.send(data, publish)
        else publish(await compressWorld(data))
      } catch {
        if (connected()) this.fail('unsupported')
      }
    })
  }

  send(msg: Message | ArrayBuffer, essential = false, tick = 0) {
    // A host can choose the rules before the guest connects. Enforce them
    // during the handshake as well as when that guest reloads mid-game.
    if (!(msg instanceof ArrayBuffer) && (msg.type === 'lobby' || msg.type === 'start'))
      this.requiresKingdoms = !!msg.kingdoms
    const conn = this.channel
    if (!conn?.open || this.state !== 'connected') return
    if (msg instanceof ArrayBuffer) {
      if (!this.host) return
      if (this.expedition) {
        void this.publishWorld(conn, msg, essential, tick)
        return
      }
      if (msg.byteLength >= MAX_PACKET) return
      this.publish(conn, [msg], essential, tick)
    } else {
      if (msg.type === 'start' || msg.type === 'lobby') {
        this.resetRound(msg.type === 'start' ? msg.round : 0, msg.type === 'start' && !!msg.expedition)
        this.nextPage(this.version + 1)
        conn.send(JSON.stringify({ ...msg, revision: this.version }))
        return
      }
      if (msg.type === 'look') {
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
    this.packing.reset()
    if (!this.host) {
      window.removeEventListener('pagehide', this.leavingPage)
      try {
        if (savedSeat(this.code) === this.token) sessionStorage.removeItem('alder-seat-' + this.code)
      } catch { /* private tab */ }
    }
    clearInterval(this.pulse)
    if (notify && this.channel?.open) this.channel.send(JSON.stringify({ type: 'bye' }))
    const peer = this.peer
    window.setTimeout(() => peer?.destroy(), notify ? 160 : 0)
  }
}
