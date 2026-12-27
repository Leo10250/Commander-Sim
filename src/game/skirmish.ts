import type { Basin } from './basin'
import type { Infantry } from './army'
import {
  CAMPS,
  CAMP_RADIUS,
  SIDES,
  dist2,
  facing,
  foe,
  type Fighter,
  type Pair,
  type Side,
  type Strike,
  type Vec,
} from './model'
import { TYPES, machine, type HazardKind, type Mob, type Owner, type Structure, type Zone } from './content'
import { buildingRadius, fortification, online, isWater } from './map'
import { attackShape, inShape, segment } from './weapons'

type Source = Infantry | Mob | Structure | Fighter
type Impact = { power: number; actor?: Source; repeat: number }
export const isLane = (k: HazardKind) => k === 'charge' || k === 'beam' || k === 'bolt'
export const flight = (k: HazardKind) => k === 'shot' || k === 'arrow'
export const affected = (z: Zone, p: Vec, r = 0) =>
  isLane(z.kind)
    ? segment(p, z, { x: z.tx, y: z.ty }, z.radius + r)
    : (p.x - z.tx) ** 2 + (p.y - z.ty) ** 2 <= (z.radius + r) ** 2
const obstacle = (b: Structure, s: Side) => b.hp && fortification(b.kind) && (b.owner !== s || b.kind !== 'gate')
const normalShot = (k: HazardKind) => k === 'towerShot' || k === 'shell' || k === 'volley'
const STEP = 1 / 30

export class Skirmish {
  private b: Basin
  private effects = new Map<Zone, Impact>()
  private locks = new Map<Source, Zone>()
  private volley = [340, 340]
  private nextGun = new Map<Structure, number>()
  private nextKeep = 0
  private guard: Pair<number> = [0, 0]
  private chant: Pair<number> = [0, 0]
  constructor(b: Basin) {
    this.b = b
  }
  blocked(a: Vec, p: Vec, s: Side) {
    return this.b.buildings.some((b) => obstacle(b, s) && b !== p && segment(b, a, p, buildingRadius(b.kind) - 3))
  }
  busy(s: Side) {
    return this.guard[s] > this.b.game.tick || !!this.b.game.army.chops[foe(s)]
  }
  // A charge locks its landing point when it is announced. Water, masonry
  // and braced spears all stop the ground vehicle before it passes through.
  private stopLine(from: Vec, to: Vec, s: Side) {
    const b = this.b
    const n = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 7)
    let previous = from
    for (let i = 1; i <= n; i++) {
      const pt = { x: from.x + ((to.x - from.x) * i) / n, y: from.y + ((to.y - from.y) * i) / n }
      if (
        isWater(pt, b.freeze) ||
        b.buildings.some((p) => obstacle(p, s) && dist2(p, pt) < (buildingRadius(p.kind) + 7) ** 2)
      )
        break
      let braced = false
      b.game.army.nearby(pt, 21, (u) => {
        if (u.side !== s && u.kind === 'pike' && u.stun <= 0 && Math.cos(facing(u, from) - u.dir) > 0)
          braced = true
      })
      previous = pt
      if (braced) break
    }
    return previous
  }
  locked(u: Source) {
    return this.locks.has(u)
  }
  stop(u: Source, interrupt = false) {
    const z = this.locks.get(u)
    if (!z || (interrupt && z.kind === 'charge')) return
    this.locks.delete(u)
    this.effects.delete(z)
    if (z.owner !== -1 && interrupt) this.b.say(z.owner, 'interrupted')
    if ('stun' in u) u.stun = Math.max(u.stun, 0.6)
  }
  // A marker stores a fixed origin and landing point. Only the worker resolves
  // damage. Creating a second visual for the same attack cannot duplicate it.
  warn(
    kind: HazardKind,
    owner: Owner,
    from: Vec,
    target: Vec,
    radius: number,
    seconds: number,
    power: number,
    actor?: Source,
  ) {
    const b = this.b
    if (this.effects.size >= 48 || (actor && this.locked(actor))) return false
    if (kind === 'charge' && owner !== -1) target = this.stopLine(from, target, owner)
    if (!flight(kind) && kind !== 'ward' && kind !== 'trap' && kind !== 'fire') {
      if (this.effects.size >= 30) return false
      for (const s of SIDES) {
        if (s === owner) continue
        const h = b.game.heroes[s]
        if (dist2(h, target) < (radius + 97) ** 2 && this.busy(s)) return false
      }
    }
    const zone: Zone = {
      kind,
      owner,
      x: from.x,
      y: from.y,
      tx: target.x,
      ty: target.y,
      radius,
      left: seconds,
      total: seconds,
      source:
        actor && 'slot' in actor && 'formation' in actor
          ? actor.slot
          : actor && 'id' in actor
            ? -actor.id - 2
            : -1,
    }
    if (!flight(kind) && kind !== 'ward' && kind !== 'trap' && kind !== 'fire')
      for (const s of SIDES) {
        if (s !== owner && affected(zone, b.game.heroes[s], 91)) this.guard[s] = b.game.tick + 38
      }
    this.effects.set(zone, { power, actor, repeat: 0 })
    if (actor) this.locks.set(actor, zone)
    b.zones.push(zone)
    return true
  }
  tracer(kind: 'arrow' | 'shot', s: Side, from: Vec, to: Vec) {
    if (this.effects.size < 22) this.warn(kind, s, from, to, 0, 0.2, 0)
  }
  ward(s: Side, p: Vec) {
    return (
      (this.b.teams[s].ward > 0 && dist2(p, this.b.game.heroes[s]) < 105 ** 2) ||
      this.b.zones.some((z) => z.kind === 'ward' && z.owner === s && affected(z, p))
    )
  }
  defend(u: Infantry, power: number, from: Vec, melee = false) {
    const side = u.side,
      t = this.b.teams[side]
    if (u.kind === 'shield' && Math.cos(facing(u, from) - u.dir) > 0.05) power *= 0.64
    if (u.kind === 'pike' && 'kind' in from && from.kind === 'tank' && Math.cos(facing(u, from) - u.dir) > 0)
      power *= 0.3
    if (u.kind === 'tank') power *= Math.cos(facing(u, from) - u.dir) < -0.45 ? 1.7 : 0.68
    if (u.kind === 'dragon' && u.retiring > 0) power *= 1.65
    if (t.phase === 3 && t.plan.secondary === 'industry') power *= 0.85
    if (this.ward(side, u)) power *= 0.67
    if (!melee && u.kind === 'pike' && u.wait < 0.5) power *= 0.92
    return Math.max(1, Math.round(power))
  }
  hurt(u: Infantry, power: number, from: Vec, player = false) {
    if (!u.hp) return false
    const b = this.b
    const dmg = this.defend(u, power, from, player)
    const wasStable = u.hp > TYPES[u.kind].hp * 0.4
    if (!player) b.game.army.hitTroop(b.game, u, dmg)
    else {
      u.hp = Math.max(0, u.hp - dmg)
      u.hurt = 0.13
      if (!u.hp) b.game.fallen(u)
    }
    if (
      wasStable &&
      u.hp &&
      u.hp <= TYPES[u.kind].hp * 0.4 &&
      TYPES[u.kind].job === 'line' &&
      !TYPES[u.kind].major &&
      b.game.heroes[u.side].order !== 'hold'
    )
      u.pass = 1.25
    return !u.hp
  }
  private impact(z: Zone, hit: Impact) {
    const b = this.b,
      g = b.game,
      p = hit.power,
      k = z.kind
    if (!p || flight(k) || k === 'ward') return
    const actor = hit.actor
    const origin = actor ?? z
    for (const s of SIDES) {
      if (s === z.owner) continue
      const h = g.heroes[s]
      if (h.hp && affected(z, h)) {
        const damage = k === 'fire' ? 12 : Math.round(p * (normalShot(k) ? 2.4 : 1.77))
        g.hitHero(h, origin, damage, k === 'fire' ? 0 : 14, k === 'fire' ? undefined : 'special')
        if (!h.hp && !h.back && z.owner !== -1) b.gain(z.owner, actor && 'formation' in actor ? actor : undefined)
      }
      for (const u of b.units(s)) {
        if (!u.hp || !affected(z, u)) continue
        if (k === 'beam' && z.owner === -1 && machine(u.kind)) {
          this.stop(u)
          u.stun = 6
          continue
        }
        const killed = this.hurt(u, z.owner === -1 || k === 'towerShot' ? p : p * 0.74, origin)
        if (killed && actor && 'merit' in actor) actor.merit++
        if (k === 'trap') u.stun = 1.6
      }
      if (k === 'shell' || k === 'slam' || k === 'spell' || k === 'charge' || k === 'bolt' || k === 'beam') {
        for (const post of b.buildings) {
          if (post.owner !== s || !post.hp || !affected(z, post, buildingRadius(post.kind))) continue
          if (z.owner === -1 && k === 'beam') b.land.disable(post, 8)
          else b.land.hit(post, p * (k === 'shell' ? 7 : 2), z.owner)
        }
      }
    }
    if (z.owner !== -1) {
      for (const m of b.creatures) if (m.hp && affected(z, m)) b.wild.damage(m, p, z.owner, false)
    }
    if (actor && 'formation' in actor) {
      if (k === 'charge' || k === 'dive') {
        const stop = k === 'charge' ? this.stopLine(actor, { x: z.tx, y: z.ty }, actor.side) : { x: z.tx, y: z.ty }
        actor.x = stop.x
        actor.y = stop.y
        actor.retiring = 1.25
        actor.stun = 0.84
        b.constrain(actor, actor.side)
      }
      if (k === 'spell') this.warn('ward', actor.side, actor, actor, 102, 4, 0)
      if (k === 'beam') actor.retiring = 1
    }
    if (actor && 'id' in actor) b.wild.impact(actor, z)
    if (k === 'dive') this.warn('fire', z.owner, origin, { x: z.tx, y: z.ty }, 63, 3.5, 7)
    if (k !== 'fire') g.emit('siege', z.owner === -1 ? 0 : z.owner, { x: z.tx, y: z.ty })
  }

  private volleyAt(s: Side) {
    const b = this.b,
      g = b.game,
      e = foe(s)
    if (this.volley[s] > g.tick) return
    const hero = g.heroes[e]
    let best = Infinity,
      caller: Infantry | undefined,
      victim: Vec | undefined
    const archers = b.units(s).filter((u) => u.hp && u.kind === 'archer' && !u.duty && !u.detached && u.stun <= 0)
    if (archers.length >= 2)
      for (const u of archers) {
        let target: Vec | undefined
        if (hero.hp && dist2(hero, u) < 279 ** 2) target = hero
        else {
          let nearest = 260 ** 2
          g.army.nearby(u, 260, (v, d) => {
            if (v.side === e && d < nearest) {
              nearest = d
              target = v
            }
          })
        }
        if (!target) continue
        const d = dist2(target, u) + (target === hero ? 0 : 220 ** 2)
        if (d < best) {
          best = d
          caller = u
          victim = target
        }
      }
    if (caller && victim && this.warn('volley', s, caller, victim, 73, 1.12, 24, caller)) {
      this.volley[s] = g.tick + 451
      for (const u of archers)
        if (dist2(u, caller) < 165 ** 2) {
          u.wait = 1.4
          u.dir = facing(u, victim)
          u.swing = 0.37
        }
    } else this.volley[s] = g.tick + 20
  }
  private guns() {
    const b = this.b,
      g = b.game
    for (const post of b.buildings) {
      if (!online(post) || !['bastion', 'tower', 'fort', 'castle'].includes(post.kind)) continue
      if ((this.nextGun.get(post) ?? 0) > g.tick) continue
      const s = post.owner,
        e = foe(s)
      const radius = post.kind === 'castle' ? 300 : post.kind === 'bastion' ? 193 : 245
      const h = g.heroes[e]
      const p =
        h.hp && dist2(h, post) < radius ** 2
          ? h
          : (g.army.closest(e, post, radius) ?? b.creatures.find((m) => m.hp && dist2(m, post) < radius ** 2))
      if (
        p &&
        this.warn(
          'towerShot',
          s,
          post,
          p,
          post.kind === 'castle' ? 84 : 53,
          1.05,
          post.kind === 'castle' ? 30 : 19,
          post,
        )
      ) {
        this.nextGun.set(post, g.tick + (post.kind === 'bastion' ? 275 : 193))
      }
    }
    const keep = b.sites[2],
      s = keep.owner
    if (g.tick >= this.nextKeep && s !== -1 && !keep.contested) {
      const caller = g.army.closest(s, keep, 146, true)
      const h = g.heroes[foe(s)]
      const mark = h.hp && dist2(h, keep) < 340 ** 2 ? h : g.army.closest(foe(s), keep, 355)
      if (caller && mark && this.warn('volley', s, caller, mark, 84, 1.1, 26, caller)) {
        this.nextKeep = g.tick + 319
      }
    }
  }
  update() {
    const b = this.b
    for (const [z, hit] of this.effects) {
      const actor = hit.actor
      if (
        actor &&
        (!actor.hp ||
          ('down' in actor && actor.down > 0) ||
          ('stun' in actor && actor.stun > 0 && z.kind !== 'charge'))
      ) {
        this.stop(actor)
        continue
      }
      z.left -= STEP
      if (z.kind === 'fire') {
        hit.repeat -= STEP
        if (hit.repeat <= 0) {
          this.impact(z, hit)
          hit.repeat = 0.85
        }
      }
      if (z.kind === 'trap' && z.owner !== -1) {
        const e = foe(z.owner)
        if (affected(z, b.game.heroes[e]) || b.game.army.closest(e, { x: z.tx, y: z.ty }, z.radius)) {
          this.impact(z, hit)
          z.left = 0
        }
      }
      if (z.left > 1e-6) continue
      if (actor) this.locks.delete(actor)
      if (z.kind !== 'trap' && z.kind !== 'fire') this.impact(z, hit)
      this.effects.delete(z)
    }
    b.zones = b.zones.filter((z) => this.effects.has(z))
    if (b.game.tick % 12 === 0) this.guns()
    for (const s of SIDES) this.volleyAt(s)
  }

  // Weapon selection changes the actual arc/line used for both rendering and
  // collision. A narrow arrow stops at its first victim. A heavy arrow pierces.
  strike(h: Fighter, move: Strike, power: number) {
    const b = this.b,
      g = b.game,
      s = h.side,
      t = b.teams[s],
      other = foe(s)
    const spec = attackShape(h, move),
      shot = spec.lane && move !== 'rush'
    const whole = !h.back
    const skill = whole ? t.plan.specialty : undefined
    const inRange = (p: Vec, r = 0) => inShape(h, h.dir, p, spec, r) && !this.blocked(h, p, s)
    if (whole) {
      power = spec.damage * (t.mastery >= 1 ? 1.1 : 1)
      if (move === 'bash' && skill === 'guardian') power *= t.mastery === 3 ? 2.25 : 1.6
      if (move === 'heavy' && this.chant[s] > g.tick) power *= 1.2
    } else power = spec.damage
    power = Math.round(power)
    if (whole && move === 'heavy') {
      for (const l of b.loot) if (l.kind === 'salvage' && l.owner === other && inRange(l, 15)) b.land.wreck(s, l)
      b.loot = b.loot.filter((l) => l.expires > 0)
    }
    const enemy = g.heroes[other]
    const hits: (Infantry | Mob | Structure | Fighter)[] = []
    for (const u of b.units(other))
      if (u.hp && inRange(u, 4) && (!TYPES[u.kind].air || shot || u.retiring > 0 || move === 'rush')) hits.push(u)
    for (const m of b.creatures) if (m.hp && inRange(m, 7)) hits.push(m)
    if (enemy.hp && inRange(enemy, 3)) hits.push(enemy)
    for (const post of b.buildings)
      if (post.hp && post.owner === other && inRange(post, buildingRadius(post.kind))) hits.push(post)
    hits.sort((a, c) => dist2(h, a) - dist2(h, c))
    const camp = inRange(CAMPS[other], CAMP_RADIUS)
    const target = hits[0] ?? { x: h.x + Math.cos(h.dir) * spec.reach, y: h.y + Math.sin(h.dir) * spec.reach }
    if (shot) this.tracer('arrow', s, h, target)
    let kills = 0,
      validHits = 0,
      earnedKills = 0
    const limit = move === 'light' ? (shot ? 1 : h.weapon === 'greatsword' ? 4 : 2) : move === 'heavy' ? 9 : 6
    // A targeted bash can reach a caller even if troops crowd around it.
    if (move === 'bash') hits.sort((a, b) => Number(this.locked(b)) - Number(this.locked(a)))
    for (const victim of hits.slice(0, limit)) {
      if (!('id' in victim) || victim.kind !== 'zombie') validHits++
      const before = kills
      if ('formation' in victim) {
        if (this.hurt(victim, power, h, true)) kills++
        else {
          const angle = facing(h, victim)
          const knock = spec.push * (TYPES[victim.kind].major ? 0.1 : 0.52)
          victim.x += Math.cos(angle) * knock
          victim.y += Math.sin(angle) * knock
          if (move === 'bash' || move === 'heavy') this.stop(victim, true)
          if (!this.locked(victim)) victim.stun = Math.max(victim.stun, move === 'bash' ? 0.65 : 0.14)
        }
      } else if ('id' in victim) {
        if (b.wild.damage(victim, power, s, move === 'bash' || move === 'heavy', true)) kills++
      } else if ('site' in victim) {
        const structural = whole && h.weapon === 'hammer' ? 1.65 : shot ? 0.46 : 1
        b.land.hit(victim, power * structural, s)
        if (move === 'bash') this.stop(victim, true)
      } else {
        const impact = move === 'light' && whole && !enemy.back ? Math.round(power * 0.56) : power
        g.hitHero(enemy, h, impact, spec.push, move)
        if (!enemy.back && enemy.hp === 0) b.gain(s, h.slot >= 0 ? b.units(s)[h.slot] : undefined)
      }
      if (kills > before && (!('id' in victim) || victim.kind !== 'zombie')) earnedKills++
      if (shot && move === 'light') break
    }
    if (camp && (!shot || !hits.length)) g.campHit(other, Math.round(power * (shot ? 0.5 : 1)), h)
    h.kills += kills
    if (h.slot >= 0) b.units(s)[h.slot].merit += kills
    if (whole && (validHits || (camp && g.exposed[other]))) {
      b.earn(h, earnedKills + (move === 'heavy' || move === 'rush' ? 2 : 1))
      if (skill === 'berserker' && move === 'heavy') {
        h.hp = Math.min(600, h.hp + 38)
        this.chant[s] = g.tick + 180
      }
    }
    if (move === 'rush' && skill === 'ranger') this.warn('trap', s, h, h, 58, 12, 35)
    if (move === 'bash' && skill === 'guardian') this.warn('ward', s, h, h, 85, 1.9, 0)
    if (move === 'bash' && skill === 'assassin') h.invuln = Math.max(0.22, h.invuln)
    if (move === 'rush' && whole && t.asset && t.assetSlot === -1) {
      let used = false
      if (t.asset === 'device') used = this.warn('ward', s, h, h, 143, 8, 0)
      else {
        const end = { x: h.x + Math.cos(h.dir) * 270, y: h.y + Math.sin(h.dir) * 270 }
        used = this.warn(
          t.asset === 'emitter' ? 'bolt' : 'spell',
          s,
          h,
          t.asset === 'emitter' ? end : target,
          t.asset === 'emitter' ? 32 : 114,
          0.78,
          78,
        )
      }
      if (used) t.asset = null
    }
  }
}
