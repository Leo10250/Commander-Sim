import { ARMY_DURATION, NOTICES, PLAN_TICKS, type Notice } from './content'
import { Button, FIELD, neutral, type Input } from './model'

// A data channel owns exactly one seat. No field in a packet selects a player.
// A sample carries current controls. Only a discrete decision also gets an id.
// Retries must never rewind movement or replay an attack.
// Garrison steps run on the host. Older hosts only accept absolute counts.
// Also require the integrated expedition, trade and resident quote rules.
export const PROTOCOL = 40
export const WINDOW = 8
const MAX_ID = 0x7fffffff
export type Decision = Notice | 'ok' | 'expiredOrder' | 'badOrder'
export type Receipt = [id: number, tick: number, result: Decision]
export type Acknowledgement = {
  sample: number
  /** Host simulation tick at which the guest's current movement began. */
  sampleTick?: number
  last: number
  recent: Receipt[]
  request?: 'gap' | 'busy'
  rejectedPress?: number
  expiredPress?: number
}
export type Packet = {
  round: number
  tick: number
  life: number
  id: number
  sample: number
  cmd: Input
  retry?: true
  clear?: true
}
export type Queued = Input & { ticket?: number; rejection?: Decision }

// Congestion can coalesce analog refreshes but never a release. Losing J-up
// could otherwise turn a tap into an involuntary charged attack.
export function replaceable(p: Packet, previous?: Input) {
  if (p.id || p.clear || p.cmd.press || !previous) return false
  const { held, dx, dy, auto } = p.cmd
  return (
    held === previous.held &&
    auto === previous.auto &&
    Math.sign(dx) === Math.sign(previous.dx) &&
    Math.sign(dy) === Math.sign(previous.dy)
  )
}

const integer = (v: number, max = MAX_ID) => Number.isInteger(v) && v >= 0 && v <= max
export const mutation = (cmd: Input) =>
  !!(
    cmd.order ||
    cmd.style ||
    cmd.discover ||
    cmd.awaken ||
    cmd.invoke ||
    cmd.works ||
    cmd.lineage ||
    cmd.edit !== undefined ||
    cmd.interact ||
    cmd.pin ||
    cmd.dispatch
  )

export function validAck(a: Acknowledgement, tick: number) {
  return (
    !!a &&
    integer(a.sample) &&
    (a.sampleTick === undefined || integer(a.sampleTick, tick)) &&
    (a.rejectedPress === undefined || (a.rejectedPress > 0 && integer(a.rejectedPress, a.sample))) &&
    (a.expiredPress === undefined || (a.expiredPress > 0 && integer(a.expiredPress, a.sample))) &&
    integer(a.last) &&
    (a.request === undefined || a.request === 'gap' || a.request === 'busy') &&
    Array.isArray(a.recent) &&
    a.recent.length === Math.min(WINDOW, a.last) &&
    a.recent.every(
      (row, i) =>
        Array.isArray(row) &&
        row.length === 3 &&
        row[0] === a.last - a.recent.length + i + 1 &&
        integer(row[1], tick) &&
        (!i || a.recent[i - 1][1] <= row[1]) &&
        (row[2] === 'ok' || row[2] === 'expiredOrder' || row[2] === 'badOrder' || NOTICES.includes(row[2])),
    )
  )
}

export function envelope(p: Packet, maxTick = ARMY_DURATION * 60) {
  return (
    !!p &&
    integer(p.round) &&
    p.round > 0 &&
    integer(p.life, maxTick) &&
    integer(p.tick, maxTick) &&
    integer(p.sample) &&
    p.sample > 0 &&
    integer(p.id) &&
    (p.clear === undefined || (p.clear === true && !p.id)) &&
    (p.retry === undefined || (p.retry === true && p.id > 0))
  )
}

// cleanInput still supports older in-process callers that clamp pointer bounds.
// A network mutation must be complete and describe the actual chosen target.
export function legalPayload(raw: Input, clean: Input | null, id: number): clean is Input {
  if (!clean || mutation(clean) !== !!id) return false
  // Ignore neither an invented target list nor an extra transaction inside a
  // valid order. Compare the submitted keys to the whitelisted reconstruction.
  if (raw.aim === undefined || raw.held === undefined || raw.press === undefined || raw.auto === undefined)
    return false
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue
    if (!Object.hasOwn(clean, key)) return false
    const accepted = clean[key as keyof Input]
    if (value && typeof value === 'object') {
      if (!accepted || typeof accepted !== 'object' || Array.isArray(value)) return false
      for (const [part, field] of Object.entries(value)) {
        if (field === undefined) continue
        if (!Object.hasOwn(accepted, part)) return false
        const chosen = accepted[part as keyof typeof accepted]
        if (key === 'dispatch' && (part === 'review' || part === 'plan')) {
          if (!field || typeof field !== 'object' || Array.isArray(field) || !chosen) return false
          for (const [term, rawValue] of Object.entries(field))
            if (!Object.hasOwn(chosen, term) || chosen[term as keyof typeof chosen] !== rawValue) return false
        } else if (chosen !== field) return false
      }
    } else if (accepted !== value) return false
  }
  if (raw.interact && (clean.expect?.raised === undefined || clean.expect.serial === undefined)) return false
  if (raw.edit!==undefined && raw.edit>=0 && clean.editSerial===undefined)return false
  if (raw.project !== undefined) return false
  const p = raw.dispatch
  if (p === true) return false
  if (
    p &&
    (!(p.x >= 34 && p.x <= FIELD.width - 34 && p.y >= 34 && p.y <= FIELD.height - 34) ||
      !p.op ||
      !p.slot ||
      (p.op !== 'recall' && !p.scout && !p.review) ||
      (p.op !== 'create' && p.stamp === undefined))
  )
    return false
  return true
}

export class Inbox {
  readonly ack: Acknowledgement = { sample: 0, last: 0, recent: [] }
  readonly queue: Queued[] = []
  private presses: number[] = []
  // Preserve the actual click across a quick mouse-up and the heartbeat
  // that follows it, even when both arrive in the same worker step.
  click?: Pick<Input, 'aim'|'ground'>
  private missingThrough = 0

  // Resolve buttons sampled during one worker tick as a chord. Combat gives
  // defense priority and keeps its existing short recovery buffer. Never
  // turn a network burst into a sequence of future attacks.
  buttons() {
    let mask = 0
    for (const edge of this.presses) mask |= edge
    this.presses.length = 0
    this.click = undefined
    return mask
  }

  release() {
    this.queue.length = 0
    this.click = undefined
    this.presses.length = 0
    this.ack.request = undefined
    this.missingThrough = 0
  }

  receive(
    packet: Packet,
    cmd: Input | null,
    round: number,
    tick: number,
    life: number,
  ): (Input & { late?: true }) | undefined {
    if (!envelope(packet, Math.max(ARMY_DURATION * 60, tick)) || packet.round !== round || packet.tick > tick) return
    const { sample, id } = packet
    const valid = legalPayload(packet.cmd, cmd, id)
    const plan = cmd?.dispatch && cmd.dispatch !== true ? cmd.dispatch.plan : undefined
    const fresh = packet.life === life && tick - packet.tick <= 300 &&
      (!plan || (plan.at <= packet.tick && tick - plan.at <= PLAN_TICKS))
    if (id) {
      const next = this.ack.last + this.queue.length + 1
      // Duplicate retries are answered by the receipt retained in each following snapshot.
      if (id < next) return
      if (id > next) {
        this.missingThrough = Math.max(this.missingThrough, Math.min(id, this.ack.last + WINDOW))
        this.ack.request = 'gap'
      } else if (id === next) {
        if (this.queue.length === WINDOW) this.ack.request = 'busy'
        else {
          if (id >= this.missingThrough) this.ack.request = undefined
          const rejection = !valid ? 'badOrder' : !fresh ? 'expiredOrder' : undefined
          this.queue.push({ ...(!rejection && cmd ? cmd : neutral()), ticket: id, rejection })
        }
      }
    }
    if (!cmd || !valid || packet.life !== life || packet.retry || sample <= this.ack.sample) return
    this.ack.sample = sample
    const { dx, dy, aim, ground, auto, press, held } = cmd
    // A stalled downstream picture must not swallow the corresponding
    // key-up. Late controls may only release held input on this life.
    if (tick - packet.tick > 45) {
      if (press) this.ack.expiredPress = sample
      return { ...neutral(), dx, dy, auto, held, late: true }
    }
    if (press) {
      if (this.presses.length === WINDOW) this.ack.rejectedPress = sample
      else {
        this.presses.push(press)
        if (press & Button.attack) this.click = { aim, ground }
      }
    }
    return { dx, dy, aim, ...(ground ? {ground}: {}), auto, press: 0, held }
  }

  confirm(id: number, tick: number, result: Decision) {
    const a = this.ack
    if (id !== a.last + 1) throw Error('Non-contiguous command receipt')
    a.last = id
    if (a.recent.length === WINDOW) a.recent.shift()
    a.recent.push([id, tick, result])
  }
}

export class Outbox {
  private round = 0
  private sample = 0
  private issued = 0
  private accepted = 0
  private pending: Packet[] = []
  private lastAttempt = 0
  private ready = false

  reset(round = 0) {
    if (!round || round !== this.round) {
      this.round = round
      this.sample = this.issued = this.accepted = 0
      this.pending.length = 0
    }
    this.ready = false
    this.lastAttempt = 0
  }

  // Reconcile before sending anything on a new channel. A reload has no pending
  // intent, and continues from the worker's own counters. Retries preserve aim.
  reconcile(ack: Acknowledgement, now: number, send: (p: Packet) => void) {
    if (ack.last < this.accepted) return
    this.sample = Math.max(this.sample, ack.sample)
    this.issued = Math.max(this.issued, ack.last)
    const receipts = ack.recent.filter((r) => r[0] > this.accepted)
    this.accepted = ack.last
    while (this.pending.length && this.pending[0].id <= ack.last) this.pending.shift()
    if (this.pending.length && (!this.ready || now - this.lastAttempt >= (ack.request ? 75 : 275))) {
      this.lastAttempt = now
      for (const p of this.pending) send({ ...p, retry: true })
    }
    const report = this.ready
    this.ready = true
    return report ? receipts : []
  }

  issue(cmd: Input, tick: number, life: number, now: number, send: (p: Packet) => void, clear = false) {
    if (!this.ready) return false
    const discrete = mutation(cmd)
    const busy = discrete && this.pending.length === WINDOW
    if (busy) {
      const { dx, dy, aim, ground, press, held, auto } = cmd
      cmd = { dx, dy, aim, ...(ground ? {ground}: {}), press, held, auto }
    }
    const id = discrete && !busy ? ++this.issued : 0
    const p = {
      round: this.round,
      sample: ++this.sample,
      id,
      tick,
      life,
      cmd,
      ...(clear ? { clear: true as const } : {}),
    }
    if (id) {
      if (!this.pending.length) this.lastAttempt = now
      this.pending.push(p)
    }
    send(p)
    return !busy
  }
}
