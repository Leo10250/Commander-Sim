import type { Basin } from './basin'
import type { Side } from './model'
import type { Structure, WorksOrder } from './content'
import { canRestore, nextTier, producer, serviceBlock } from './map'

type Entry = {
  post: Structure
  action: 'mend' | 'fort' | 'castle'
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
  constructor(private b: Basin, private captain: Side = 0) {}

  private team(s: Side) {
    return !s && this.b.realms ? this.b.realms.team(this.captain) : this.b.teams[s]
  }
  private responsible(p: Structure) {
    return !!p.owner || !this.b.realms || this.b.realms.buildingOwner(p) === this.captain
  }

  damaged(p: Structure, wasWhole = false) {
    // Opting out of a healthy tier change must not disable later repairs.
    if (wasWhole && p.hp < p.max && nextTier(p)) {
      const queue = this.team(p.owner).maintenance.queue,
        key = this.b.buildings.indexOf(p)
      if (queue[key] === 'skip') delete queue[key]
    }
    if (!this.ages.has(p)) this.ages.set(p, this.b.game.tick)
  }
  private valid(s: Side, e: Entry) {
    const p = e.post,
      site = this.b.sites[e.site]
    return (
      this.b.buildings[e.slot] === p &&
      p.serial === e.serial &&
      p.owner === s &&
      this.responsible(p) &&
      p.site === e.site &&
      !p.vacant &&
      (p.site < 0 || (site?.owner === s && (site.raisedAt ?? 0) === e.raised))
    )
  }
  // Explicit orders can request repair with both switches off. An
  // improvement can enter this queue only after the round's opt-in.
  private purpose(s: Side, p: Structure): Entry['action'] | undefined {
    if (p.owner !== s || p.vacant || p.progress !== 1 || !this.responsible(p) ||
        (p.site >= 0 && this.b.sites[p.site]?.owner !== s))
      return
    if (canRestore(p)) return 'mend'
    const team = this.team(s),
      tier = nextTier(p)
    if (team.maintenance.improve && tier && team.era >= (tier === 'fort' ? 1 : 2)) return tier
  }
  private put(s: Side, p: Structure, slot: number, mode: 'first' | 'pass' | 'auto') {
    const queue = this.team(s).maintenance.queue,
      action = this.purpose(s, p)
    if (!action || p.upgrade || (mode === 'pass' && action !== 'mend')) return false
    const old = this.entries[s].get(slot)
    if (!old || !this.valid(s, old) || old.action !== action) {
      this.entries[s].set(slot, {
        post: p,
        action,
        slot,
        serial: p.serial,
        site: p.site,
        raised: this.b.sites[p.site]?.raisedAt ?? 0,
        since: action === 'mend' ? (this.ages.get(p) ?? this.b.game.tick) : this.b.game.tick,
      })
    }
    if (mode === 'first') {
      for (const [i, e] of this.entries[s])
        if (queue[i] === 'first') queue[i] = e.action === 'mend' ? 'pass' : 'auto'
    }
    if (queue[slot] !== 'first') queue[slot] = mode
    return true
  }
  private permitted(s: Side, e: Entry) {
    const m = this.team(s).maintenance
    return e.action === 'mend' ? m.auto || m.queue[e.slot] !== 'auto' : m.improve
  }
  // Reconcile disabled policies even when the queue is paused. Never
  // interrupt a live, safe job merely because its switch changed.
  private refresh(s: Side) {
    const { auto, improve, queue } = this.team(s).maintenance
    for (const [slot, e] of this.entries[s]) {
      if (e === this.active[s] && this.valid(s, e)) continue
      if (
        !this.valid(s, e) ||
        e.post.upgrade ||
        !this.permitted(s, e) ||
        this.purpose(s, e.post) !== e.action
      )
        this.drop(s, slot)
    }
    if (!auto && !improve) return
    for (const [slot, p] of this.b.buildings.entries()) {
      if (p.owner !== s || p.upgrade || queue[slot]) continue
      if (canRestore(p) ? auto : improve) this.put(s, p, slot, 'auto')
    }
  }
  private drop(s: Side, slot: number) {
    this.entries[s].delete(slot)
    if (this.active[s]?.slot === slot) this.active[s] = undefined
    delete this.team(s).maintenance.queue[slot]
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
    return (
      !!e && e.post === p && this.valid(p.owner, e) && p.upgrade === (e.action === 'mend' ? p.kind : e.action)
    )
  }
  // An interrupted pass stays pending, without reserving its soldier.
  // Switching a policy off during valid work allows that job to finish,
  // but does not give it permission to hire again on the next visit.
  release(p: Structure) {
    const s = p.owner,
      e = this.active[s]
    if (e?.post !== p) return
    this.active[s] = undefined
    if (!this.permitted(s, e) || this.purpose(s, p) !== e.action) this.drop(s, e.slot)
  }
  policy(s: Side, action: WorksOrder['action']) {
    const b = this.b,
      m = this.team(s).maintenance
    switch (action) {
      case 'repairOn':
      case 'repairOff':
      case 'upgradeOn':
      case 'upgradeOff':
        if (action === 'repairOn' || action === 'repairOff') m.auto = action === 'repairOn'
        else m.improve = action === 'upgradeOn'
        this.refresh(s)
        return b.say(s, 'policyChanged')
      case 'sweep': {
        let count = 0
        for (const [slot, p] of b.buildings.entries()) {
          if (p.owner !== s || !canRestore(p) || (p.site >= 0 && b.sites[p.site]?.owner !== s)) continue
          if (this.owns(p)) {
            if (m.queue[slot] === 'auto') m.queue[slot] = 'pass'
            count++
          } else if (this.put(s, p, slot, 'pass')) count++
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
          if (this.purpose(s, e.post) === e.action) m.queue[slot] = 'skip'
        }
        return b.say(s, 'workRemoved')
      default:
        return b.say(s, 'changedSite')
    }
  }
  change(s: Side, slot: number, action: 'prioritize' | 'skipWork', purpose: WorksOrder['purpose']) {
    const b = this.b,
      m = this.team(s).maintenance,
      p = b.buildings[slot]
    if (p.upgrade || !purpose || this.purpose(s, p) !== purpose) return b.say(s, 'changedSite')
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
    const m = this.team(s).maintenance
    this.refresh(s)
    if (m.paused || this.active[s]) return
    let pick: Entry | undefined,
      best = Infinity
    for (const [slot, e] of this.entries[s]) {
      const p = e.post
      if (serviceBlock(this.b, s, p, e.action, true)) continue
      const rank = m.queue[slot] === 'first' ? 0 : e.action === 'mend' ? category(p) : 4
      if (!pick || rank < best || (rank === best && prior(e, pick) < 0)) {
        pick = e
        best = rank
      }
    }
    if (!pick) return
    this.active[s] = pick
    return pick
  }
}
