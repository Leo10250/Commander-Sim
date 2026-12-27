import type { Basin } from './basin'
import type { Side } from './model'
import type { Structure, WorksOrder } from './content'
import { canRestore, producer, serviceBlock } from './map'

type Entry = {
  post: Structure
  slot: number
  serial: number | undefined
  raised: number
  site: number
  since: number
}

const category = (p: Structure) => (p.hp === 0 ? (producer(p.kind) ? 1 : 2) : 3)
const prior = (a: Entry, b: Entry) => a.since - b.since || a.site - b.site || a.slot - b.slot

// Pointers and ages stay on the host. A queued request never creates an
// obstacle, a producer or a second soldier. Keep at most one per plot.
export class WorkQueue {
  private entries = [new Map<number, Entry>(), new Map<number, Entry>()]
  private ages = new WeakMap<Structure, number>()
  private active: [Entry?, Entry?] = []
  constructor(private b: Basin) {}

  damaged(p: Structure) {
    if (!this.ages.has(p)) this.ages.set(p, this.b.game.tick)
  }
  private valid(s: Side, e: Entry) {
    const p = e.post,
      site = this.b.sites[e.site]
    return (
      this.b.buildings[e.slot] === p &&
      p.serial === e.serial &&
      p.owner === s &&
      p.site === e.site &&
      !p.vacant &&
      (p.site < 0 || (site?.owner === s && (site.raisedAt ?? 0) === e.raised))
    )
  }
  private put(s: Side, p: Structure, slot: number, mode: 'first' | 'pass' | 'auto') {
    const queue = this.b.teams[s].maintenance.queue
    if (p.upgrade || !canRestore(p)) return false
    const old = this.entries[s].get(slot)
    if (!old || !this.valid(s, old)) {
      this.entries[s].set(slot, {
        post: p,
        slot,
        serial: p.serial,
        site: p.site,
        raised: this.b.sites[p.site]?.raisedAt ?? 0,
        since: this.ages.get(p) ?? this.b.game.tick,
      })
    }
    if (mode === 'first') {
      for (const [i] of this.entries[s]) if (queue[i] === 'first') queue[i] = 'pass'
    }
    if (queue[slot] !== 'first') queue[slot] = mode
    return true
  }
  private drop(s: Side, slot: number) {
    this.entries[s].delete(slot)
    if (this.active[s]?.slot === slot) this.active[s] = undefined
    delete this.b.teams[s].maintenance.queue[slot]
  }
  forget(p: Structure) {
    const slot = this.b.buildings.indexOf(p)
    this.drop(p.owner, slot)
    this.ages.delete(p)
  }
  current(s: Side) {
    return this.active[s]?.post
  }
  owns(p: Structure) {
    return this.active[p.owner]?.post === p
  }
  authority(p: Structure) {
    const e = this.active[p.owner]
    return !!e && e.post === p && this.valid(p.owner, e)
  }
  // An interrupted pass stays pending, without reserving its soldier.
  release(p: Structure) {
    if (this.owns(p)) this.active[p.owner] = undefined
  }
  policy(s: Side, action: WorksOrder['action']) {
    const b = this.b,
      m = b.teams[s].maintenance
    switch (action) {
      case 'sweep': {
        let count = 0
        for (const [slot, p] of b.buildings.entries()) {
          if (p.owner !== s || !canRestore(p) || (p.site >= 0 && b.sites[p.site]?.owner !== s)) continue
          if (this.owns(p) || this.put(s, p, slot, 'pass')) count++
        }
        m.paused = false
        return b.say(s, count ? 'sweepQueued' : 'nothingToRepair')
      }
      case 'pauseWork':
      case 'resumeWork':
        m.paused = action === 'pauseWork'
        return b.say(s, m.paused ? 'workPaused' : 'workResumed')
      case 'cancelWork':
        for (const [slot, e] of this.entries[s]) {
          if (this.owns(e.post)) continue
          this.drop(s, slot)
          m.queue[slot] = 'skip'
        }
        return b.say(s, 'workRemoved')
      default:
        return b.say(s, 'changedSite')
    }
  }
  change(s: Side, slot: number, action: 'prioritize' | 'skipWork') {
    const b = this.b,
      m = b.teams[s].maintenance,
      p = b.buildings[slot]
    if (p.upgrade || !canRestore(p)) return b.say(s, 'changedSite')
    if (action === 'prioritize') {
      this.put(s, p, slot, 'first')
      m.paused = false
      return b.say(s, 'workFirst', p.kind)
    }
    this.drop(s, slot)
    m.queue[slot] = 'skip'
    b.say(s, 'workRemoved', p.kind)
  }
  claim(s: Side) {
    const m = this.b.teams[s].maintenance
    if (m.paused || this.active[s]) return
    let pick: Entry | undefined,
      best = Infinity
    for (const [slot, e] of this.entries[s]) {
      const p = e.post
      if (!this.valid(s, e) || p.upgrade || !canRestore(p)) {
        this.drop(s, slot)
        continue
      }
      if (serviceBlock(this.b, s, p, 'mend', true)) continue
      const rank = m.queue[slot] === 'first' ? 0 : category(p)
      if (!pick || rank < best || (rank === best && prior(e, pick) < 0)) {
        pick = e
        best = rank
      }
    }
    if (!pick) return
    this.active[s] = pick
    return pick.post
  }
}
