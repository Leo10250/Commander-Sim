// Updates are replaceable until the final frame. DataChannel.bufferedAmount
// covers only the local queue. A small window measured at the guest also bounds
// the packets already copied to SCTP or awaiting a suspended event loop.
export class FrameWindow {
  private round = 0
  private active: { tick: number; at: number; bytes: number }[] = []
  private bytes = 0
  reset(round: number) {
    this.round = round
    this.active.length = 0
    this.bytes = 0
  }
  seen(round: number, tick: number) {
    if (round !== this.round) return false
    const i = this.active.findIndex((p) => p.tick === tick)
    if (i < 0) return false
    for (let j = 0; j <= i; j++) this.bytes -= this.active[j].bytes
    this.active.splice(0, i + 1)
    return true
  }
  // Avoid even diffing and compressing an update if all credits are in use.
  // Allow probes after 500 ms in case the application missed every update.
  saturated(now: number, bytes = 0) {
    return (this.active.length >= 4 || this.bytes + bytes > 144 * 1024) &&
      this.active.length > 0 && now - this.active.at(-1)!.at < 500
  }
  admit(tick: number, bytes: number, buffered: number, now: number) {
    if (buffered > Math.max(4096, bytes * 2) || this.saturated(now, bytes)) return false
    while (this.active.length && (this.active.length >= 4 || this.bytes + bytes > 144 * 1024)) {
      this.bytes -= this.active.shift()!.bytes
    }
    this.active.push({ tick, at: now, bytes })
    this.bytes += bytes
    return true
  }
}

type PackWorld = (current: () => boolean) => Promise<void>

// Keep only the newest waiting snapshot. A terminal result starts immediately
// and invalidates an older compression even if its promise resolves last.
export class WorldQueue {
  private active?: { terminal: boolean }
  private waiting?: PackWorld

  reset() {
    this.active = this.waiting = undefined
  }

  async send(terminal: boolean, pack: PackWorld) {
    if (this.active && !terminal) {
      if (!this.active.terminal) this.waiting = pack
      return
    }
    this.waiting = undefined
    const batch = this.active = { terminal }
    const current = () => this.active === batch
    try {
      for (;;) {
        await pack(current)
        if (!current() || !this.waiting) return
        pack = this.waiting
        this.waiting = undefined
      }
    } finally {
      if (current()) this.active = undefined
    }
  }
}

// A seen receipt measures compression, transport and guest decoding directly.
// Input heartbeats can echo the same tick later. Count only the first return.
export class GuestCadence {
  private sent = new Map<number, number>()
  private returned = -1
  private last = -Infinity
  private quick = 0
  private retryAt = 0
  private fast = false

  published(tick: number, now: number) {
    this.sent.set(tick, now)
    if (this.sent.size > 6) this.sent.delete(this.sent.keys().next().value!)
  }

  received(tick: number, now: number) {
    const sent = this.sent.get(tick)
    if (sent === undefined || tick <= this.returned) return
    this.returned = tick
    this.last = now
    const age = now - sent
    if (this.fast) {
      // Leave a spare credit in the four-frame transport window.
      if (age > 100) this.slow(now)
    } else if (now >= this.retryAt) {
      // Require repeated evidence that a world fits into a 30 Hz interval.
      if (age > 60) this.quick = 0
      else if (age <= 1000 / 30 && ++this.quick >= 6) this.fast = true
    }
  }

  private slow(now: number) {
    if (this.fast) this.retryAt = now + 5000
    this.fast = false
    this.quick = 0
  }

  interval(now: number) {
    if (now - this.last > 160) this.slow(now)
    return this.fast ? 2 : 4
  }
}
