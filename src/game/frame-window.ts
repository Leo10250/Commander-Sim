// Full snapshots are replaceable until the final frame. DataChannel.bufferedAmount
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
    if (round !== this.round) return
    const i = this.active.findIndex((p) => p.tick === tick)
    if (i < 0) return
    for (let j = 0; j <= i; j++) this.bytes -= this.active[j].bytes
    this.active.splice(0, i + 1)
  }
  admit(tick: number, bytes: number, buffered: number, now: number) {
    if (buffered > Math.max(4096, bytes * 2)) return false
    if (this.active.length >= 4 || this.bytes + bytes > 144 * 1024) {
      // App-level omissions can include all four credits. Probe with the
      // current frame at most twice a second until fresh feedback arrives.
      if (now - this.active.at(-1)!.at < 500) return false
      while (this.active.length && (this.active.length >= 4 || this.bytes + bytes > 144 * 1024)) {
        this.bytes -= this.active.shift()!.bytes
      }
    }
    this.active.push({ tick, at: now, bytes })
    this.bytes += bytes
    return true
  }
}
