import { servicePower } from './merit'
import type { Basin } from './basin'
import { kingdomOf } from './kingdomCombat'
import { activity } from './activity'
import { atlas, type Trail } from './atlas'
import { type BasinView, type Site, type Structure, type TeamView, TYPES, WORKSHOPS } from './content'
import type { Infantry } from './army'
import { online, town } from './map'
import { CAMPS, SIDES, dist2, foe, homeSign, type Side, type Vec } from './model'
import { layout, segmentHP } from './rampart'

export const BANNER_RADIUS = 460
export const SETTLEMENTS = [0, 50, 135, 270, 460] as const
export const settlementRank = (p: Site) =>
  SETTLEMENTS.reduce<number>((n, at, i) => (p.prosperity ?? 0) >= at ? i : n, 0)
export const hasAlarm = (t: TeamView, tick: number) => (t.alarmUntil ?? 0) > tick
export const RECALL_CHANNEL = 3
export const RECALL_REST = 90

// Atlas endpoints are shared between trails. Use them to join the replicated
// settlement state to the roads without relying on rounded world coordinates.
export function tradeLinks(v: BasinView, s: Side, tick: number): Trail[] {
  const open = new Set<Vec>(), t = v.teams[s]
  if (!hasAlarm(t, tick) && activity(t.evacuation, tick) === 'productive') open.add(CAMPS[s])
  for (const [i, site] of v.sites.entries()) {
    if (site.owner === s && town(site) && !site.contested && activity(site.evacuation, tick) === 'productive')
      open.add(atlas.sites[i])
  }
  return atlas.trails.filter(({ points }) => open.has(points[0]) && open.has(points[points.length - 1]))
}

export const trading = (v: BasinView, s: Side, tick: number, i: number) =>
  tradeLinks(v, s, tick).some(({ points }) => points[0] === atlas.sites[i] || points[points.length - 1] === atlas.sites[i])

// A barracks protects a place. Overlapping banners never stack. Forges
// instead equip the whole army, including soldiers already on expedition.
export class Kingdom {
  private posts = new Map<TeamView, Structure[]>()
  constructor(private b: Basin) {}

  refresh() {
    const { teams, realms } = this.b
    for (const s of SIDES) teams[s].gear = 0
    if (realms) realms.team(foe(this.b.game.seatId)).gear = 0
    for (const list of this.posts.values()) list.length = 0
    for (const p of this.b.buildings) {
      if (p.vacant || !online(p) || (p.kind !== 'smith' && p.kind !== 'barracks')) continue
      const id = realms?.buildingOwner(p)
      if (realms && !p.owner && id === undefined) continue
      const t = id === undefined ? teams[p.owner] : realms!.team(id)
      if (p.kind === 'smith') t.gear = Math.min(2, t.gear! + 1)
      else {
        const list = this.posts.get(t)
        if (list) list.push(p)
        else this.posts.set(t, [p])
      }
    }
  }
  private team(side: Side, at: Vec) {
    const captain = kingdomOf(this.b, at)
    return captain === undefined ? this.b.teams[side] : this.b.realms!.team(captain)
  }
  sheltered(side: Side, at: Vec, t = this.team(side, at)) {
    return this.posts.get(t)?.some(p => online(p) && dist2(at, p) <= BANNER_RADIUS ** 2) ?? false
  }
  attack(u: Infantry, at: Vec = u) {
    const t = this.b.realms?.teamFor(u) ?? this.b.teams[u.side]
    const weapons = [1, 1.22, 1.48][t.gear ?? 0]
    return servicePower(u) * weapons * (this.sheltered(u.side, at, t) ? (t.primary === 'savage' ? 1.8 : 1.45) : 1)
  }
  armor(s: Side, at: Vec, t = this.team(s, at)) {
    const armor = [1, .85, .73][t.gear ?? 0]
    return armor * (this.sheltered(s, at, t) ? (t.primary === 'industry' ? .48 : .66) : 1)
  }

  private danger(s: Side, p: Vec, radius: number) {
    const enemy = foe(s), g = this.b.game, h = g.nearestHero(enemy, p), r = radius ** 2
    if (!s && g.kingdoms === 'war') {
      const rival = foe(g.seatId), other = g.captain(rival)
      if ((other.hp && dist2(other,p) < r) ||
          this.b.units(0).some(u => u.hp && u.captain === rival && dist2(u,p) < r)) return true
    }
    // A passing road scout or a friendly patrol outside the fort isn't a
    // camp siege. Keep the longer warning for a rival army on approach.
    const home=s===0 && this.b.journey?.conquest && p===CAMPS[0]
    return (h.hp && dist2(h, p) < r) ||
      this.b.units(enemy).some(u => u.hp && dist2(u, p) < r) ||
      this.b.creatures.some(m => m.hp && (!home ? dist2(m,p)<r :
        !m.militia?.friendly&&!m.undead?.ally&&dist2(m,p)<300**2))
  }

  recall(s: Side) {
    const b = this.b, t = b.teams[s], { tick, heroes } = b.game, h = heroes[s]
    const home = !s && b.realms ? b.journey!.home : CAMPS[s]
    if (!hasAlarm(t, tick) || (t.returnReady ?? 0) > tick || t.returningAt ||
        !h.hp || h.back || h.slot !== -1 || dist2(h, home) < 550 ** 2) return
    t.returningAt = tick + RECALL_CHANNEL * 60
  }
  private defend(s: Side) {
    const b = this.b, t = b.teams[s], { tick, heroes } = b.game, h = heroes[s]
    const home = !s && b.realms ? b.journey!.home : CAMPS[s]
    if (tick % 12 === 0 && (this.danger(s, home, 630) || activity(t.evacuation, tick) === 'evacuating'))
      t.alarmUntil = tick + 480
    if (!t.returningAt) return
    if (h.moving || h.hurt || !h.hp || h.back || h.slot !== -1 || h.act !== 'idle') {
      t.returningAt = undefined
      b.say(s, 'interrupted')
      return
    }
    if (tick < t.returningAt) return
    t.returningAt = undefined
    t.returnReady = tick + RECALL_REST * 60
    b.game.emit('return', s, h)
    h.x = home.x - homeSign(s) * 82
    h.y = home.y
    b.constrain(h, s)
    b.game.emit('return', s, h)
  }

  // Towns mature independently. An improved circuit retains its damage
  // fraction. A breach stays open until a real repair crew closes it.
  private enclose(s: Side, site: number, tier: number) {
    const b = this.b, ring = layout(site, s)
    if (!ring) return
    const walls = b.buildings.filter(p => p.owner === s && p.site === site && !p.vacant && p.span !== undefined)
    if (!walls.length) {
      // A surrendered circuit retains its safety clock even after occupation.
      if (!b.land.safety.place(s, site, 'gate')) return
      b.land.add(s, site, 'gate', ring.edges[0], true)
      b.teams[s].completion = { kind:'gate', site, span:0, at:b.game.tick, repair:false }
      return
    }
    const m = b.teams[s].maintenance
    if (m.paused || !m.improve) return
    for (const p of walls) if ((p.tier ?? 0) < tier && !p.clear && !p.down && !p.upgrade && p.hp) {
      const max = segmentHP(p.kind === 'gate', tier)
      p.hp = Math.ceil(p.hp * max / p.max)
      p.max = max
      p.tier = tier
    }
  }
  private grow(s: Side, p: Site, i: number) {
    const b = this.b, t = b.teams[s]
    if (p.contested || activity(p.evacuation, b.game.tick) !== 'productive' || this.danger(s, p, 345)) return
    // In the frontier the inhabitants grow their town under any flag.
    // Other matches keep the original workshop investment requirement.
    // A bot can take over after map creation. Only an actual Frontier
    // simulates population growth in place of this workshop calculation.
    if (!b.frontier) {
      const works = b.buildings.some(q => q.site === i && q.owner === s && online(q) && WORKSHOPS.some(k => q.kind === k))
      const escorted = b.units(s).some(u => u.hp && !u.duty && dist2(u,p) < 240 ** 2)
      const before = settlementRank(p)
      const cap = works ? SETTLEMENTS[4] : SETTLEMENTS[2] - 1
      const gain = 1 + Number(works) + Number(escorted) + Number(!!t.household) + Number(trading(b, s, b.game.tick, i))
      p.prosperity = Math.max(p.prosperity ?? 0, Math.min(cap, (p.prosperity ?? 0) + gain))
      const next = settlementRank(p)
      if (next > before) b.award(s, 'develop', i * 5 + next)
    }
    // A lord's villages keep growing, but only the royal building
    // office can commission the circuit of walls around a square.
    if (b.wandering(s)) return
    const rank = settlementRank(p)
    if (rank >= 2) this.enclose(s, i, Math.max(t.era, rank-1))
    const district=b.starAge?.network?.towns.some(t=>t.role!=='seat'&&b.frontier?.towns[t.id].site===i)
    if (rank >= 3 && !district && !b.buildings.some(q => q.site === i && ['bastion','fort','castle'].includes(q.kind))) {
      b.land.add(s, i, 'bastion', { x:p.x, y:p.y - 118 }, true)
    }
    if (rank >= 4 && b.game.tick % 180 === 0) {
      for (const u of b.units(s)) if (u.hp && (s || !b.realms || b.realms.mine(u)) && dist2(p,u) <= 320 ** 2)
        u.hp = Math.min(TYPES[u.kind].hp, u.hp + 5)
    }
  }
  private stepTeam(s: Side) {
    const b = this.b, { tick } = b.game
    if (b.wandering(s)) return
    this.defend(s)
    if (tick % 60) return
    const t = b.teams[s]
    // Each human capital is a real town. Do not fortify a shared camp.
    if ((s || !b.realms) && t.era >= 1 && !hasAlarm(t,tick) && activity(t.evacuation,tick) === 'productive' &&
      b.buildings.some(p => p.owner === s && p.site < 0 && online(p) && WORKSHOPS.some(k => p.kind === k)))
      this.enclose(s, -1, t.era)
    if (t.primary === 'arcane' && tick % 120 === 0)
      for (const u of b.units(s)) if (u.hp && (s || !b.realms || b.realms.mine(u)) && this.sheltered(s, u, t))
        u.hp = Math.min(TYPES[u.kind].hp, u.hp + 4)
  }
  step() {
    const b = this.b, { tick } = b.game
    for (const s of SIDES) this.stepTeam(s)
    if (b.realms && (!(tick % 12) || b.realms.team(1).returningAt))
      b.game.asCaptain(1, () => this.stepTeam(0))
    if (tick % 60) return
    for (const [i, p] of b.sites.entries()) {
      if (p.owner === -1 || !town(p) || p.name === 'keep') continue
      if (p.owner === 0 && b.realms) {
        const place = b.frontier!.towns.find(t => t.site === i)
        const owner = place && b.realms.owner(place)
        if (owner !== undefined) b.game.asCaptain(owner, () => this.grow(0, p, i))
      } else this.grow(p.owner, p, i)
    }
  }
}
