import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES, type Structure, type TeamView } from './content'
import { producer } from './map'
import { dist2, type Side, type Vec } from './model'

type Casualty = Vec & { at: number; group: number }
type Rally = Vec & { until: number; available: number }
const seconds = 60
const empty = (): Rally => ({ x: 0, y: 0, until: 0, available: 0 })
export const signals = () => ({ recent: 0, losses: 0, warned: -1, critical: -1, risk: -1, attack: -1 })

/** Warnings measure actual deaths, including a possessed soldier. Neither a
 * delayed wave nor a change to the cap or current formation affects them.
 * Only a few timestamps and the endangered building go over the wire. */
export class Cohesion {
  // Co-rulers share a casualty alarm and main army, but their numbered
  // squads must rally independently even when they fight side by side.
  private readonly formations = new WeakMap<TeamView, {dead: Casualty[]; local: Rally[]}>()
  constructor(private b: Basin) {}
  private formation(team: TeamView) {
    let state = this.formations.get(team)
    if (!state) {
      state = { dead: [], local: Array.from({ length: 4 }, empty) }
      this.formations.set(team, state)
    }
    if(this.b.game.partner&&!this.b.realms)while(state.local.length<7)state.local.push(empty())
    return state
  }
  private orderId(u:Infantry){
    return !u.side&&u.captain===1&&u.group&&this.b.game.partner&&!this.b.realms?u.group+3:u.group
  }
  private order(s:Side,i:number){
    if(!i)return
    if(!s&&this.b.game.partner&&!this.b.realms)
      return this.b.squadsFor({side:0,captain:i>3?1:0})[(i-1)%3]
    return this.b.teams[s].squads[i-1]
  }
  lost(u: Infantry) {
    const at = this.b.game.tick
    this.b.record[u.side].losses++
    // Expedition losses are reconciled together at the gate. They belong to
    // the campaign totals, but shouldn't trigger a local rout or a raid alert.
    const pass=this.b.journey?.pass
    if (!u.side&&pass?.expedition&&pass.lineup?.some(r=>r.slot===u.slot&&r.serial===u.serial)) return
    const team = this.b.realms?.teamFor(u) ?? this.b.teams[u.side]
    this.formation(team).dead.push({ at, x: u.x, y: u.y, group: this.orderId(u) })
  }
  attacked(p: Structure) {
    if (!p.hp || !producer(p.kind)) return
    const realms = this.b.realms
    const owner = realms && !p.owner ? realms.buildingOwner(p) : undefined
    const a = (realms && owner !== undefined ? realms.team(owner) : this.b.teams[p.owner]).signals
    const tick = this.b.game.tick
    const prior = this.b.buildings[a.risk]
    if (
      prior === p ||
      !prior?.hp ||
      prior.owner !== p.owner ||
      tick - a.attack > 4 * seconds ||
      p.hp / p.max < prior.hp / prior.max - 0.14
    ) {
      a.risk = this.b.buildings.indexOf(p)
      a.attack = tick
    }
  }
  critical(u: Infantry) {
    if (!u.hp || !TYPES[u.kind].major || u.hp > TYPES[u.kind].hp * 0.2) return
    const a = (this.b.realms?.teamFor(u) ?? this.b.teams[u.side]).signals,
      tick = this.b.game.tick
    if (a.critical < 0 || tick - a.critical > 25 * seconds) a.critical = tick
  }
  private unitOrder(s: Side, i: number) {
    const q = this.order(s,i)
    return i
      ? q && ['capture', 'attack', 'siege'].includes(q.mission)
        ? q.ordered
        : -1
      : this.b.game.heroes[s].order === 'charge'
        ? this.b.game.heroes[s].orderTick
        : -1
  }
  update(s: Side) {
    this.updateTeam(s)
    if (s === 0 && this.b.realms) this.b.game.withPartner(() => this.updateTeam(0))
  }
  private updateTeam(s: Side) {
    const { tick } = this.b.game,
      t = this.b.teams[s],
      a = t.signals
    const {dead: recent, local} = this.formation(t)
    while (recent.length && recent[0].at <= tick - 15 * seconds) recent.shift()
    a.recent = recent.length
    // Count issued troops in the same kingdom as the losses. Separate kingdoms
    // share a roster, so defer scanning it until a warning or rally is possible.
    const canWarn = a.recent >= 6 && (a.warned < 0 || tick - a.warned >= 23 * seconds)
    const cohort = canWarn ? this.b.cohort(s) : undefined
    if (cohort !== undefined && a.recent >= Math.ceil(cohort * 0.2)) {
      a.warned = tick
      a.losses = a.recent
    }
    if (a.warned >= 0 && tick - a.warned <= 4 * seconds) a.losses = Math.max(a.losses, a.recent)
    if (a.risk >= 0) {
      const building = this.b.buildings[a.risk]
      if (!building?.hp || building.owner !== s || building.vacant || tick - a.attack > 6 * seconds) a.risk = -1
    }
    const last=!s&&this.b.game.partner&&!this.b.realms?6:3
    for (let i = 0; i <= last; i++) {
      const r = local[i]
      const ordered = this.unitOrder(s, i)
      if (ordered < 0 || tick - ordered < 90 || (!i && this.b.game.heroes[s].buff > 0)) {
        r.until = 0
        continue
      }
      const minimum = i ? 2 : 4
      if (tick < r.available || tick % 12 || a.recent < minimum) continue
      // A hot spot in the last 5 seconds. Orders issued since those casualties
      // take precedence, including a renewed Charge during the same engagement.
      const share = i ? this.order(s,i)!.start * 0.29 : (cohort ?? this.b.cohort(s)) * 0.115
      const required = Math.max(minimum, Math.ceil(share))
      if (a.recent < required) continue
      let n = 0,
        x = 0,
        y = 0
      for (let j = recent.length - 1; j >= 0; j--) {
        const loss = recent[j]
        if (loss.at <= ordered || loss.at < tick - 5 * seconds) break
        if (loss.group !== i) continue
        if (n && (loss.x - x / n) ** 2 + (loss.y - y / n) ** 2 > 250 ** 2) continue
        n++
        x += loss.x
        y += loss.y
      }
      if (n < required) continue
      r.x = x / n
      r.y = y / n
      r.until = tick + 144
      r.available = tick + 20 * seconds
    }
    t.regrouping =
      local[0].until > tick && this.b.units(s).some((u) => u.hp && !u.group && !u.duty &&
        (s || !this.b.realms || this.b.realms.mine(u)) && this.shock(u))
  }
  shock(u: Infantry) {
    const team = this.b.realms?.teamFor(u) ?? this.b.teams[u.side]
    const r = this.formation(team).local[this.orderId(u)]
    return r && r.until > this.b.game.tick && dist2(r, u) <= 211 ** 2 ? r : undefined
  }
}
