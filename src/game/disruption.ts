import type { Basin } from './basin'
import {
  BEASTS,
  BUILDINGS,
  type BasinView,
  type Building,
  type Creature,
  type Owner,
  type Structure,
} from './content'
import { FULL_RECRUIT, income, rate, waveMax } from './economy'
import { online, producer, techLevel, townRecruitment, workingTech } from './map'
import { foe, reserveSize, WAVE_PERIOD, type Pair, type Side, type Vec } from './model'
import { rosterLimit, FIRST_BATCH, FIRST_PERIOD, campLevy, paidSlot } from './muster'

/** Each kingdom sees the latest interruptions of its working producers.
 * source is the side that opened the outage (-1 for world damage). More hits
 * may prolong it. An extension never starts a second meter or awards credit. */
export type RaidReceipt = {
  post: number
  serial: number
  site: number
  kind: Building
  source: Owner
  creature?: Creature
  /** An enemy destroyed an already disabled producer. One shared interval. */
  razedAt?: number
  /** In a war both human kingdoms use side zero. Distinguish the rival from the AI. */
  razedBy?: 0
  at: number
  squad?: number
  ended?: number
  displaced?: true
  /** Held back on real beats with stock, a mature vacancy and a safe pad. */
  paid?: number
  first?: number
  /** Difference in recruit progress under identical capped withdrawals. */
  missed?: number
}

/** Private readiness clocks stay on the host. The UI receives aggregate
 * next-beat ceilings before price and routing, with no individual life data.
 * Training and yard losses are separate, one-variable comparisons. */
export type Outlook = {
  paidAt?: number
  ready?: number
  noTraining?: number
  noYard?: number
  income?: number
  slower?: number
  firstAt?: number
  first?: number
}

type Change = [before: number, after: number]
export type Impact = {
  kind: Building
  owner: Side
  score: number
  paidAt?: number
  paid?: Change
  firstAt?: number
  first?: Change
  rate?: Change
  cap?: Change
  backup?: true
}

const shown = 4
const isCurrent = (p: Structure | undefined, r: RaidReceipt, owner: number) =>
  !!p &&
  !p.vacant &&
  p.owner === owner &&
  p.site === r.site &&
  p.kind === r.kind &&
  (p.serial ?? 0) === r.serial

/** Re-evaluate with one producer offline. Assume current safety, income,
 * roster and era persist. Every comparison uses the same host assessment. */
export function producerImpact(
  v: BasinView,
  size: number,
  reserves: number,
  post: number,
): Impact | undefined {
  const p = v.buildings[post]
  if (!p || p.vacant || !online(p) || !producer(p.kind)) return
  const { owner, kind } = p,
    t = v.teams[owner],
    a = t.outlook
  const impact: Impact = { owner, kind, score: 0 }
  if (
    v.buildings.some(
      (q) =>
        q !== p &&
        q.owner === owner &&
        q.kind === kind &&
        !q.vacant &&
        online(q) &&
        (!['training','barracks','smith'].includes(kind) || q.site === p.site),
    )
  ) {
    impact.backup = true
    return impact
  }
  if (kind === 'training') {
    const now = t.supply.active
    if (!now || (p.site >= 0 && v.sites[p.site]?.owner !== owner)) return impact
    if (reserves < reserveSize(size)) impact.score = now === 1 ? 3 : 1
    // Independent captains recruit in towns against personal limits.
    // Keep the AI's raid priority, but don't forecast the unused camp pool.
    if (townRecruitment(v, owner)) return impact
    impact.rate = [rate(size, now), rate(size, now - 1)]
    if (now === 1) impact.cap = [t.cap, t.muster ? rosterLimit(t.era, t.muster) : size]
  } else if (kind !== 'yard') {
    const level = techLevel(kind)
    impact.score = level ? (workingTech(v, owner) >= level ? 4 : 0) : 2
    return impact
  }
  const rear = t.supply.rear !== 'blocked'
  if (kind === 'yard' && a?.firstAt) {
    const n = rear ? a.first! : 0
    const { reduced } = campLevy(!!v.journey?.memory)
    impact.firstAt = a.firstAt
    impact.first = [n, Math.min(n, reduced)]
    if (n > reduced) impact.score = 4
  }
  if (a?.paidAt) {
    const yard =
      kind === 'yard' || v.buildings.some((q) => q.owner === owner && q.kind === 'yard' && online(q))
    const cap = (enabled: boolean) => {
      const max = waveMax(size, enabled)
      return rear ? max : t.waveSite >= 0 ? Math.ceil(max / 2) : 0
    }
    const due = Math.min(a.ready!, reserves + a.income!, cap(yard))
    const after = Math.min(
      kind === 'training' && t.supply.active === 1 ? a.noTraining! : kind === 'yard' ? a.noYard! : a.ready!,
      reserves + (kind === 'training' ? a.slower! : a.income!),
      cap(kind !== 'yard' && yard),
    )
    impact.paidAt = a.paidAt
    impact.paid = [due, after]
    if (due > after) impact.score = 5
  }
  return impact
}

type Readiness = {
  at: number
  losses: number
  entered: number
  cap: number
  slot: number
  live: number
  recent: number
  baseRecent: number
  baseReady: number
  bonusReady: number
}

/** A vacancy's status at an absolute deadline stays fixed as it ages.
 * Recount only across roster changes, cap changes and a new due date. */
function census(b: Basin, s: Side, base: number, span: number, cache: Pair<Readiness | undefined>) {
  const { tick, heroes } = b.game
  const t = b.teams[s],
    m = t.muster
  // Fixed waves step every other tick. On an odd boundary their remaining
  // time still describes the preceding even tick, unlike G's 60 Hz clock.
  const at = span ? tick + span - (m ? 0 : tick % 2) : 0
  const losses = b.record[s].losses,
    entered = m?.entered ?? base,
    cap = t.cap,
    slot = heroes[s].slot
  const last = cache[s]
  if (
    last &&
    last.at === at &&
    last.losses === losses &&
    last.entered === entered &&
    last.cap === cap &&
    last.slot === slot
  )
    return last
  let live = Number(slot >= 0 && heroes[s].hp > 0)
  let recent = 0,
    baseRecent = 0,
    baseReady = 0,
    bonusReady = 0
  for (const u of b.units(s)) {
    if (u.hp) {
      live++
      continue
    }
    if (!span || u.slot === slot) continue
    const eligible = m ? paidSlot(u.slot, m.entered, t.cap - base, m) : u.slot < t.cap
    if ((u.vacantUntil ?? 0) > at) {
      if (!m || eligible || u.serial) recent++
      // Unissued training slots age only as long as those positions are
      // accessible. A genuine death remains protected across an outage.
      if (!m || u.slot < base || u.serial) baseRecent++
    } else if (eligible && (m ? u.vacantUntil !== undefined : u.rest <= span / 60 + 1e-6)) {
      if (u.slot < base) baseReady++
      else bonusReady++
    }
  }
  return (cache[s] = { at, losses, entered, cap, slot, live, recent, baseRecent, baseReady, bonusReady })
}

function forecast(b: Basin, s: Side, cache: Pair<Readiness | undefined>): Outlook | undefined {
  const { tick, army, size } = b.game
  const t = b.teams[s],
    m = t.muster
  const base = m ? rosterLimit(t.era, t.muster) : size
  const advance = m && m.opened && m.entered < base
  const span = Math.round(army.wave[s] * 60)
  if (!span && !advance) {
    cache[s] = undefined
    return
  }
  const a: Outlook = {}
  const { at, live, recent, baseRecent, baseReady, bonusReady } = census(b, s, base, span, cache)
  let newAtBeat = 0,
    newLimited = 0
  if (advance && m) {
    const elapsed = tick - m.opened
    const { batch, reduced, prepare, period } = campLevy(!!b.journey?.memory)
    const next = period - (elapsed % period)
    const prepared =
      m.staged + Math.floor((elapsed + next) / prepare) - Math.floor(elapsed / prepare)
    const space = Math.max(0, Math.min(base - m.entered, t.cap - live))
    a.firstAt = tick + next
    a.first = Math.min(space, batch, prepared)
    if (next <= span && t.supply.rear !== 'blocked') {
      // Up to two new batches may land by the paid beat. Firsts go first
      // on ties, just like MusterOffice.settle. Compare one outage at a time.
      const again = next + period <= span
      newAtBeat = Math.min(space, a.first + (again ? batch : 0))
      newLimited = Math.min(space, Math.min(a.first, reduced) + (again ? reduced : 0))
    }
  }
  if (span) {
    const yard = !newAtBeat || b.has(s, 'yard')
    const staged = yard ? newAtBeat : newLimited
    const supply = t.supply
    const steps = Math.floor(at / 2) - Math.floor(tick / 2)
    const produced = (n: number) => Math.floor((supply.progress + steps * income(size, n)) / FULL_RECRUIT)
    const room = t.cap - live - recent
    a.paidAt = at
    a.ready = Math.max(0, Math.min(baseReady + bonusReady, room - staged))
    a.noTraining = Math.max(0, Math.min(baseReady, base - live - baseRecent - staged))
    a.noYard = Math.max(0, Math.min(baseReady + bonusReady, room - newLimited))
    a.income = produced(supply.active)
    a.slower = produced(Math.max(0, supply.active - 1))
  }
  return a
}

// A town can change ruler without changing sides or replacing its buildings.
// Keep the original recipient private, including when a receipt falls off screen.
const recipients = new WeakMap<RaidReceipt, Side>()

export class DisruptionOffice {
  private cache: Pair<Readiness | undefined> = [undefined, undefined]
  private active: Pair<RaidReceipt[]> = [[], []]
  private gap = [0, 0]
  constructor(private b: Basin) {}

  private publish(s: Side, r: RaidReceipt) {
    const recipient = recipients.get(r)
    const t = recipient === undefined ? this.b.teams[s] : this.b.realms!.team(recipient)
    t.raids = [r, ...(t.raids ?? []).filter((v) => v !== r)].slice(0, shown)
  }

  private current(s: Side, r: RaidReceipt) {
    const p = this.b.buildings[r.post]
    return isCurrent(p, r, s) &&
      (s === 1 || !this.b.realms || this.b.realms.buildingOwner(p) === recipients.get(r))
  }

  open(p: Structure, source: Owner, from?: Vec, squad?: number) {
    const post = this.b.buildings.indexOf(p)
    if (post < 0 || !producer(p.kind)) return
    // A temporary disable can expire just before a fatal hit in the same
    // step. We only enter here if the producer was online at the hit.
    const active = this.active[p.owner]
    const previous = active.findIndex((r) => r.post === post)
    if (previous >= 0) this.end(p.owner, previous, !this.current(p.owner, active[previous]))
    const r: RaidReceipt = {
      post,
      serial: p.serial ?? 0,
      kind: p.kind,
      site: p.site,
      source,
      at: this.b.game.tick,
      ...(squad && { squad }),
    }
    if (p.owner === 0 && this.b.realms) {
      const recipient = this.b.realms.buildingOwner(p)
      if (recipient === undefined) return
      recipients.set(r, recipient)
    }
    // A lingering actor may strike after a new warning has appeared.
    // Record only a known source. The current calendar is not evidence.
    if (source === -1 && from && 'id' in from && 'kind' in from) {
      const creature = BEASTS.find((k) => k === from.kind)
      if (creature) r.creature = creature
    }
    active.push(r)
    if (source === -1) this.b.wild.interruption(p.owner)
    this.publish(p.owner, r)
  }

  razed(p: Structure, attacker: Side) {
    const r = this.active[p.owner].find(
      (x) => x.source === -1 && this.b.buildings[x.post] === p && this.current(p.owner, x),
    )
    if (r && r.razedAt === undefined) {
      r.razedAt = this.b.game.tick
      if (attacker === 0 && p.owner === 0) r.razedBy = attacker
      this.publish(p.owner, r)
    }
  }

  /** A single capped shadow store for concurrent training camp outages. It starts
   * with the same stock and fractional progress, spends exactly what the
   * real team spends, and never changes recruitment or dispatch. At the cap
   * the actual store can catch up. Attribute diminishing returns once, in
   * outage order. Retire each record with its balance at recovery. */
  recruit(s: Side, mask: number) {
    const list = this.active[s]
    // Independent rulers don't spend the shared camp reserve on recruits.
    if (!list.length || (s === 0 && this.b.realms)) return
    const { army, size } = this.b.game
    const q = this.b.teams[s].supply
    const free = (reserveSize(size) - army.reserves[s]) * FULL_RECRUIT - q.progress
    const real = Math.min(free, income(size, q.active))
    const room = Math.max(0, free - this.gap[s])
    let count = q.active
    let diff = Math.min(room, income(size, count)) - real
    for (const r of list) {
      if (
        r.kind !== 'training' ||
        !isCurrent(this.b.buildings[r.post], r, s) ||
        online(this.b.buildings[r.post]) ||
        (r.site >= 0 && this.b.sites[r.site]?.owner !== s)
      )
        continue
      const bit = 1 << (r.site + 1)
      if (mask & bit) continue
      mask |= bit
      const add = Math.min(room, income(size, count + 1)) - Math.min(room, income(size, count))
      if (add) r.missed = (r.missed ?? 0) + add
      diff += add
      count++
    }
    if (diff < 0) {
      let back = -diff
      for (let i = list.length - 1; i >= 0 && back; i--) {
        const r = list[i]
        if (!r.missed) continue
        const credit = Math.min(r.missed, back)
        r.missed -= credit
        back -= credit
      }
    }
    this.gap[s] = Math.max(0, this.gap[s] + diff)
  }

  /** Compare the actual placement with a full-yard placement on this beat.
   * Count slots deferred at the deadline, not permanent casualties. */
  held(s: Side, key: 'paid' | 'first', n: number) {
    if (n <= 0) return
    const r = this.active[s].find((r) => r.kind === 'yard' && isCurrent(this.b.buildings[r.post], r, s))
    if (r) r[key] = (r[key] ?? 0) + n
  }

  private end(s: Side, index: number, displaced: boolean) {
    const list = this.active[s]
    const [r] = list.splice(index, 1)
    if (displaced) r.displaced = true
    r.ended = this.b.game.tick
    this.publish(s, r)
    if (this.gap[s] && !list.some((r) => r.kind === 'training')) this.gap[s] = 0
  }

  settle(s: Side) {
    const { game, teams, buildings } = this.b
    const list = this.active[s]
    for (let i = list.length - 1; i >= 0; i--) {
      const r = list[i],
        p = buildings[r.post]
      const displaced = !this.current(s, r)
      if (displaced || online(p)) this.end(s, i, displaced)
    }
    teams[s].outlook = game.outcome === null ? forecast(this.b, s, this.cache) : undefined
  }
}

const integer = (n: number | undefined, low: number, high: number) =>
  n !== undefined && Number.isSafeInteger(n) && n >= low && n <= high

export function validDisruption(v: BasinView, s: number, size: number, tick: number) {
  const t = v.teams[s]
  const a = t.outlook
  if (a !== undefined) {
    if (!a || Array.isArray(a) || (!a.paidAt && !a.firstAt)) return false
    // validBasin's legacy structure-only callers omit the snapshot tick
    // and pass the maximum round length as the validation horizon.
    const earliest = tick === 72000 ? 1 : tick + 1
    if (a.paidAt !== undefined) {
      const latest = tick + WAVE_PERIOD * 60
      const produced = Math.ceil((WAVE_PERIOD * 30 * income(size, 5)) / FULL_RECRUIT)
      if (
        !integer(a.paidAt, earliest, latest) ||
        !integer(a.ready, 0, t.cap) ||
        !integer(a.noTraining, 0, a.ready!) ||
        !integer(a.noYard, a.ready!, t.cap) ||
        !integer(a.income, 0, produced) ||
        !integer(a.slower, 0, a.income!)
      )
        return false
    } else if ([a.ready, a.noTraining, a.noYard, a.income, a.slower].some((x) => x !== undefined))
      return false
    if (a.firstAt !== undefined) {
      if (
        !t.muster?.opened ||
        !integer(a.firstAt, earliest, tick + FIRST_PERIOD) ||
        (a.firstAt - t.muster.opened) % FIRST_PERIOD ||
        !integer(a.first, 0, FIRST_BATCH)
      )
        return false
    } else if (a.first !== undefined) return false
  }
  if (t.raids === undefined) return true
  if (!Array.isArray(t.raids) || t.raids.length > shown) return false
  const live = v as Basin
  const mode = typeof live.snapshot === 'function' ? live.game?.kingdoms : v.journey?.realms?.mode
  const war = s === 0 && !!v.journey && mode === 'war'
  for (const [i, r] of t.raids.entries()) {
    if (
      !r ||
      !integer(r.post, 0, v.buildings.length - 1) ||
      !integer(r.serial, 0, 1_000_000) ||
      !integer(r.site, -1, 9) ||
      !BUILDINGS.includes(r.kind) ||
      !producer(r.kind) ||
      (r.source !== -1 && r.source !== foe(s as Side) && !(war && r.source === 0)) ||
      !integer(r.at, 0, tick) ||
      (r.creature !== undefined && (r.source !== -1 || !BEASTS.includes(r.creature))) ||
      (r.razedAt !== undefined && (r.source !== -1 || !integer(r.razedAt, r.at, r.ended ?? tick))) ||
      (r.razedBy !== undefined && (!war || r.razedBy !== 0 || r.razedAt === undefined)) ||
      (r.squad !== undefined && (r.source === -1 || !integer(r.squad, 1, 3))) ||
      (r.ended !== undefined
        ? !integer(r.ended, r.at, tick)
        : !isCurrent(v.buildings[r.post], r, s) || online(v.buildings[r.post])) ||
      (r.displaced !== undefined && (r.displaced !== true || r.ended === undefined)) ||
      (r.missed !== undefined &&
        (r.kind !== 'training' || !integer(r.missed, 0, reserveSize(size) * FULL_RECRUIT))) ||
      (r.paid !== undefined && (r.kind !== 'yard' || !integer(r.paid, 0, waveMax(size, true) * 61))) ||
      (r.first !== undefined && (!t.muster || r.kind !== 'yard' || !integer(r.first, 0, FIRST_BATCH * 121)))
    )
      return false
    if (r.ended === undefined)
      for (let j = 0; j < i; j++)
        if (t.raids[j].post === r.post && t.raids[j].ended === undefined) return false
  }
  return true
}
