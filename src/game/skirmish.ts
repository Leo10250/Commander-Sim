import { diagnostics } from './diagnosticHooks'
import { toStreet } from './starStreet'
import { wallBetween, fortBetween } from './starWalls'
import { serviceDefense } from './merit'
import { shellFalloff } from './troopCombat'
import { callTarget, type FocusCall } from './breach'
import type { Traveller } from './frontier'
import { giantSlam, isBlockade, scatter } from './giants'
import { enemyHeroes, enemyKingdom, enemySummons, enemyTroops, isSummon, kingdomOf, rivalBuilding, rivalInRange } from './kingdomCombat'
import { cityHostiles, hostileCreatures } from './cityWatch'
import { observeStrike } from './marshal'
import { witnessKill } from './enemyCompanies'
import { campVolley } from './perimeter'
import { releaseBlades } from './crown'
import { impact, isTraveller } from './contact'
import { dawnShield } from './legendCombat'
import { TOWER_STUN } from './combinations'
import { bodyGuide } from './aim'
import { contactPower, followThrough, patient, treat } from './specialists'
import { bodyAction } from './weapons'
import { shooter, type Shooter } from './releases'
import type { Release } from './model'
import { aggressor, techniques } from './discoveries'
import {
  splashShellHero,
  splashBuilding,
  splashHero,
  splashTroop,
  canWhirlwind,
  dashStats,
  duelPower,
  SKILLS,
  strikePower,
  hitLimit,
  structureFactor,
} from './skillRules'
import { rotateWounded } from './rotation'
import { clearContact, frontShield, ordinary, pushBack, rallyShape, rallyTarget, readyJ } from './mastery'
import { healHero } from './vitals'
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
import {
  TYPES,
  machine,
  type HazardKind,
  type Kind,
  type Mob,
  type Owner,
  type Structure,
  type Zone,
} from './content'
import { activeTechnique, airborne, armedPost, buildingRadius, fortification, hasCamp, isWater, shotRange } from './map'
import {
  strikeContact,
  contact,
  edgeOf,
  flatDistance,
  intersects,
  solid,
  MAX_HALF_SPAN,
  WALL_BODY,
  WALL_FACE,
} from './rampart'
import { attackShape, inShape, segment, shotFace } from './weapons'
import { terrainBlocked } from './landscape'

type Source = Infantry | Mob | Structure | Fighter
type Impact = {
  single?: Vec
  power: number
  captain?: Side
  rival?: Side
  arcaneTower?: boolean
  actor?: Source
  repeat: number
  caller?: { unit: Infantry; serial: number }
  player?: Shooter
  released?: number
}
export const isLane = (k: HazardKind) => k === 'charge' || k === 'beam' || k === 'bolt'
export const flight = (k: HazardKind) => k === 'shot' || k === 'arrow'
export const DIVE_FIRE = { radius: 63, duration: 3.5 } as const
export const AURA_RADIUS = 105
export const affected = (z: Zone, p: Vec, r = 0) =>
  isLane(z.kind)
    ? segment(p, z, { x: z.tx, y: z.ty }, z.radius + r) ||
      (z.kind === 'charge' && (p.x - z.tx) ** 2 + (p.y - z.ty) ** 2 <= (z.radius + r) ** 2)
    : (p.x - z.tx) ** 2 + (p.y - z.ty) ** 2 <= (z.radius + r) ** 2
const obstacle = (b: Basin, post: Structure, s: Side, from: Vec) =>
  solid(post) && fortification(post.kind) &&
  (post.owner !== s || post.kind !== 'gate' || rivalBuilding(b, post, enemyKingdom(b, from)))
const normalShot = (k: HazardKind) => k === 'towerShot' || k === 'shell' || k === 'volley'
const STEP = 1 / 30

// Dragons swoop toward a marked patch of fire. They brake early enough
// for escorts to keep up. Both clients see the fixed landing spot.
export function diveLanding(z: Zone): Vec {
  if (!z.brake) return { x: z.tx, y: z.ty }
  const d = Math.hypot(z.tx - z.x, z.ty - z.y)
  const ratio = d > 0 ? Math.min(0.78, Math.max(0.26, 1 - 60 / d), 79 / d) : 0
  return { x: z.x + (z.tx - z.x) * ratio, y: z.y + (z.ty - z.y) * ratio }
}

// The visible stream and all three scorch marks share the launch bearing,
// even if the drake changes targets while the fire is in flight.
export function breathFan(z: Zone) {
  const bearing = Math.atan2(z.ty-z.y,z.tx-z.x)
  const x = Math.cos(bearing), y = Math.sin(bearing)
  return [
    { x:z.tx, y:z.ty, radius:34 },
    { x:z.tx-14*x+52*y, y:z.ty-14*y-52*x, radius:19 },
    { x:z.tx-14*x-52*y, y:z.ty-14*y+52*x, radius:19 },
  ]
}

export class Skirmish {
  // Allocate on first contact so existing campaigns retain their seed layout.
  calls?: WeakMap<Fighter, FocusCall>
  private b: Basin
  private effects = new Map<Zone, Impact>()
  private locks = new Map<Source, Zone>()
  private volley = [340, 340, 340]
  private nextGun = new Map<Structure, number>()
  private nextCamp = [0, 0]
  private nextKeep = 0
  private guard: Pair<number> = [0, 0]
  constructor(b: Basin) {
    this.b = b
  }
  // A shot already over the battlefield can still hit the AI. Permanently
  // withdraw its right to hit the other ruler, even across another toggle.
  ceasefire() {
    for (const hit of this.effects.values()) delete hit.rival
  }
  // Moonwell's modular curtain is separate from the campaign building grid.
  // Hostile attacks use the same completed segments and gate as movement.
  starBlocked(a: Vec, p: Vec) {
    const v = this.b.starAge
    if(v?.forts)return fortBetween(v.forts,a,p)
    if (!v?.street || !v.works || !v.wallProgress) return false
    return wallBetween(toStreet(v,a), toStreet(v,p), v.wallProgress, v.works.gateHp === 0, v.works.defense?.westHp === 0)
  }
  blocked(a: Vec, p: Vec, s: Side, ignore?: Structure, towerSite?: number) {
    if (s && this.starBlocked(a, p)) return true
    if (this.b.journey && !airborne(a) && !airborne(p) && terrainBlocked(a,p)) return true
    const margin = MAX_HALF_SPAN + 5
    const left = Math.min(a.x, p.x) - margin,
      right = Math.max(a.x, p.x) + margin
    const top = Math.min(a.y, p.y) - margin,
      bottom = Math.max(a.y, p.y) + margin
    const reach = Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) + margin
    for (const w of this.b.plots.at(a, reach, this.b.buildings)) {
      if (w.x < left || w.x > right || w.y < top || w.y > bottom) continue
      if (w === ignore || w === p || w === a || !obstacle(this.b, w, s, a)) continue
      // Only a town tower shoots over its own battlements. Trees, other
      // forts and hostile walls still interrupt its shot.
      if (towerSite !== undefined && w.site === towerSite && w.owner === s &&
          !rivalBuilding(this.b, w, enemyKingdom(this.b, a))) continue
      const edge = edgeOf(w)
      if (edge ? intersects(edge, a, p, 3) : segment(w, a, p, buildingRadius(w.kind) - 3)) return true
    }
    return false
  }
  busy(s: Side) {
    return this.guard[s] > this.b.game.tick || !!this.b.game.army.chops[foe(s)]
  }
  // A charge locks its landing point when it is announced. Water, masonry
  // and braced spears all stop the ground vehicle before it passes through.
  stopLine(from: Vec, to: Vec, s: Side) {
    const b = this.b
    const rival = enemyKingdom(b, from)
    const n = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 7)
    let previous = from
    for (let i = 1; i <= n; i++) {
      const pt = { x: from.x + ((to.x - from.x) * i) / n, y: from.y + ((to.y - from.y) * i) / n }
      if (
        isWater(pt, b.freeze) ||
        (s && this.starBlocked(previous, pt)) ||
        (b.journey && terrainBlocked(previous,pt,5)) ||
        b.buildings.some(
          (p) =>
            obstacle(b, p, s, from) &&
            (p.span === undefined
              ? dist2(p, pt) < (buildingRadius(p.kind) + 7) ** 2
              : flatDistance(edgeOf(p)!, pt) < (WALL_BODY + 1) ** 2),
        )
      )
        break
      let braced = false
      b.game.army.nearby(pt, 21, (u) => {
        if ((u.side !== s || (rival !== undefined && u.captain === rival)) &&
            u.kind === 'pike' && u.stun <= 0 && Math.cos(facing(u, from) - u.dir) > 0)
          braced = true
      })
      const defender = b.game.heroes[foe(s)]
      if (
        defender.kind === 'pike' &&
        !defender.stun &&
        defender.hp &&
        dist2(pt, defender) <= 21 ** 2 &&
        Math.cos(facing(defender, from) - defender.dir) > 0
      )
        braced = true
      previous = pt
      if (braced) break
    }
    return previous
  }
  // A player may inherit an army role mid-action. Already airborne shells
  // live independently. A tank, slam or keep volley keeps its original lock.
  inherit(u: Infantry, h: Fighter) {
    const z = this.locks.get(u)
    if (!z) return
    const hit = this.effects.get(z)!
    this.locks.delete(u)
    if (z.kind === 'shell') {
      hit.actor = undefined
    } else {
      hit.actor = h
      if (z.kind === 'volley') hit.caller = { unit: u, serial: u.serial }
      this.locks.set(h, z)
    }
    if (['shell', 'charge', 'spell', 'slam'].includes(z.kind)) {
      hit.player = { side: u.side, slot: u.slot, serial: u.serial, x: z.x, y: z.y, dir: u.dir, kind: u.kind }
      z.player = true
      z.trail = u.kind
    }
  }
  locked(u: Source) {
    return this.locks.has(u)
  }
  stop(u: Source, interrupt = false) {
    const z = this.locks.get(u)
    if (!z || (interrupt && z.kind === 'charge')) return
    this.locks.delete(u)
    this.effects.delete(z)
    // Return and reassignment can run after update() on a publication tick.
    // An interrupted warning may not outlive the action in that snapshot.
    const position = this.b.zones.indexOf(z)
    if (position >= 0) this.b.zones.splice(position, 1)
    if (z.owner !== -1 && interrupt) this.b.say(z.owner, 'interrupted')
    if ('formation' in u) u.stun = Math.max(u.stun, 0.6)
    if ('back' in u && u.kind && TYPES[u.kind].major) {
      const body = this.b.units(u.side)[u.slot]
      u.stun = body.stun = Math.max(body.stun, 0.6)
      const team = this.b.realms?.teamFor(body) ?? this.b.teams[u.side]
      team.majorState.openUntil = this.b.game.tick + 36
    }
    if ('formation' in u && TYPES[u.kind].major) {
      const team = this.b.realms?.teamFor(u) ?? this.b.teams[u.side]
      team.majorState.openUntil = this.b.game.tick + 36
    }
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
    player?: Shooter,
    single=false,
  ) {
    const b = this.b
    if (this.effects.size >= 48 || (actor && this.locked(actor))) return false
    if (kind === 'charge' && owner !== -1) target = this.stopLine(from, target, owner)
    if (owner !== 0 && this.starBlocked(from, target)) return false
    if (!flight(kind) && kind !== 'ward' && kind !== 'trap' && kind !== 'fire') {
      // A simultaneous clash must not suppress the blockade warning.
      const quake=kind==='slam' && owner===-1 && isBlockade(b) && radius>=130
      if (!quake && this.effects.size >= 30) return false
      for (const s of SIDES) {
        if (quake || s === owner) continue
        const h = b.game.nearestHero(s, target)
        if (dist2(h, target) < (radius + 97) ** 2 && this.busy(s)) return false
      }
    }
    // A mass of waiting bowmen calls for a short pass. Breaching a
    // walled objective still requires and permits the full flight.
    let brake = false
    if (
      kind === 'dive' &&
      owner !== -1 &&
      actor &&
      'formation' in actor &&
      !this.blocked(from, target, owner)
    ) {
      let pressure = 0
      b.game.army.nearby(target, 179, (v) => {
        if (v.side !== owner) pressure += TYPES[v.kind].reach > 140 ? 2 : 1
      })
      brake = pressure >= 5
    }
    const zone: Zone = {
      ...(brake ? { brake } : {}),
      ...(player ? { player: true, trail: player.kind } : {}),
      ...('kind' in from && 'formation' in from ? { trail: (from as Infantry).kind } : {}),
      kind,
      owner,
      x: from.x,
      y: from.y,
      tx: target.x,
      ty: target.y,
      radius,
      left: seconds,
      total: seconds,
      source: player
        ? player.slot
        : actor && 'slot' in actor && 'formation' in actor
          ? actor.slot
          : actor && 'id' in actor
            ? -actor.id - 2
            : -1,
    }
    if (!flight(kind) && kind !== 'ward' && kind !== 'trap' && kind !== 'fire')
      for (const h of b.game.fighters) {
        if (h.side !== owner && affected(zone, h, 91)) this.guard[h.side] = b.game.tick + 38
      }
    // A missile can outlive its shooter. Keep its original target kingdom
    // even if the launcher dies or a tower changes hands before impact.
    const parent = this.effects.get(from as Zone)
    if (parent) zone.trail = (from as Zone).trail
    const captain = owner === 0 && b.realms
      ? kingdomOf(b, from) ?? parent?.captain
      : undefined
    const rival = parent ? parent.rival : captain !== undefined && b.game.kingdoms === 'war' ? foe(captain) : undefined
    if (captain !== undefined) zone.captain = captain
    else if (owner === 0 && b.game.partner && !b.realms) {
      // Shared kingdoms still show each player's colours. A communal cast
      // without a known bearer keeps a neutral outline.
      if (from === b.game.heroes[0] || from === b.game.partner) zone.captain = b.game.ownerOf(from as Fighter)
      else if ('formation' in from) zone.captain = (from as Infantry).captain
      else if (this.effects.has(from as Zone)) zone.captain = (from as Zone).captain
    }
    const arcaneTower = kind === 'towerShot' && owner !== -1 &&
      (captain !== undefined && b.realms ? b.realms.team(captain) : b.teams[owner]).primary === 'arcane'
    this.effects.set(zone, { power, actor, repeat: 0, single:single?target:undefined, player, released: player ? b.game.tick : undefined, arcaneTower, captain, rival })
    if (actor) this.locks.set(actor, zone)
    b.zones.push(zone)
    return true
  }
  tracer(kind: 'arrow' | 'shot', s: Side, from: Vec, to: Vec, trail?: Kind) {
    if (this.effects.size < 22 && this.warn(kind, s, from, to, 0, 0.2, 0) && trail)
      this.b.zones.at(-1)!.trail = trail
  }
  ward(s: Side, p: Vec) {
    const owner = kingdomOf(this.b, p)
    const team = owner !== undefined && this.b.realms ? this.b.realms.team(owner) : this.b.teams[s]
    return (
      dawnShield(this.b, s, p) ||
      (team.ward > 0 && dist2(p, owner === undefined ? this.b.game.nearestHero(s, p) : this.b.game.captain(owner)) < AURA_RADIUS ** 2) ||
      this.b.zones.some((z) => z.kind === 'ward' && z.owner === s &&
        (owner === undefined || this.b.game.kingdoms !== 'war' || this.effects.get(z)?.captain !== foe(owner)) && affected(z, p))
    )
  }
  defend(u: Infantry, power: number, from: Vec, melee = false, at: Vec & { dir: number } = u) {
    const side = u.side,
      t = this.b.realms?.teamFor(u) ?? this.b.teams[side]
    power *= serviceDefense(u) * this.b.arms.armor(side, at, t)
    if ((u.coveredUntil ?? 0) > this.b.game.tick) power *= 0.81
    if ((u.kind === 'armored' || u.kind === 'drakeGuard') && Math.cos(facing(at, from) - at.dir) > 0.1)
      power *= 0.88
    if (frontShield(u, from, at)) power *= 0.64
    if (
      u.kind === 'pike' &&
      'kind' in from &&
      from.kind === 'tank' &&
      Math.cos(facing(at, from) - at.dir) > 0
    )
      power *= 0.3
    if (u.kind === 'tank') power *= Math.cos(facing(at, from) - at.dir) < -0.45 ? 1.7 : 0.68
    if (u.kind === 'dragon' && u.retiring > 0) power *= 1.65
    if (t.secondary === 'industry' && t.phase === 3) power *= 0.85
    if (this.ward(side, at)) power *= SKILLS.wardTroop
    if (!melee && u.kind === 'pike' && u.wait < 0.5) power *= 0.92
    return Math.max(1, Math.round(power))
  }
  hurt(u: Infantry, power: number, from: Vec, player = false): boolean {
    if (!u.hp || u.away) return false
    if (!u.side && this.starBlocked(from, u)) return false
    const b = this.b
    if (b.game.kingdoms && !u.side && u.captain !== undefined && u.captain !== b.game.seatId)
      return b.game.asCaptain(u.captain, () => this.hurt(u, power, from, player))
    if(b.journey && power>0){
      if(u.captive)return false
      power=b.journey.guilds.sorties.protect(u,power)
      power=b.journey.stand.protect(u,power,from)
      if(power<=0)return false
    }
    let dmg = this.defend(u, power, from, player)
    if(!u.side && b.journey)dmg=b.journey.legion.defend(u,dmg,from)
    if(dmg<=0)return false
    if(player&&dmg>=u.hp&&b.journey?.relics.rebirth(u))return false
    if(u.side===1&&u.group===3)observeStrike(b,u,from)
    const hp = u.hp, before = hp / TYPES[u.kind].hp
    u.struckAt = b.game.tick
    if (u.recovering) b.recovery.release(u)
    if (TYPES[u.kind].major) u.defeatedBy = aggressor(from, u.side)
    if (!player) b.game.army.hitTroop(b.game, u, dmg)
    else {
      u.hp = Math.max(0, u.hp - dmg)
      u.hurt = 0.13
      if (!u.hp) {
        if (u.side && from === b.game.heroes[0]) b.deeds?.vanquish('soldier', u.serial)
        b.game.fallen(u)
      }
    }
    if(!u.hp&&!u.side&&b.journey?.enemyCompanies)witnessKill(b,u,from)
    if (u.hp && u.defeatedBy !== undefined) u.defeatedBy = undefined
    if ('kind' in from && from.kind === 'graveKnight' && 'hp' in from && typeof from.hp === 'number' && from.hp > 0) {
      from.hp = Math.min(TYPES.graveKnight.hp, from.hp + Math.max(0, Math.ceil((hp - u.hp) * 0.7)))
    }
    const after = u.hp / TYPES[u.kind].hp
    if (u.hp && ((before > 0.5 && after <= 0.5) || (before > 0.25 && after <= 0.25)))
      rotateWounded(b, u, from)
    if (before > 0.2 && after <= 0.2) b.cohesion.critical(u)
    return !u.hp
  }
  private impact(z: Zone, hit: Impact): void {
    const b = this.b,
      g = b.game,
      p = hit.power,
      k = z.kind
    if (!p || flight(k) || k === 'ward') return
    if (hit.captain !== undefined && hit.captain !== g.seatId)
      return g.asCaptain(hit.captain, () => this.impact(z, hit))
    const launch = hit.player
    const current = launch && b.units(launch.side)[launch.slot]
    // Identity is the slot *and* the immutable life serial. An infantry row
    // has zero HP while under control, even though its fighter is still alive.
    const steering = launch && g.heroes[launch.side].slot === launch.slot ? g.heroes[launch.side] : undefined
    const credit =
      current && current.serial === launch!.serial && (current.hp || steering?.hp) ? current : undefined
    const caller = hit.caller
    const actor = launch ? credit : caller && caller.unit.serial === caller.serial ? caller.unit : hit.actor
    if (k === 'slam' && z.owner === -1 && actor && 'id' in actor && actor.kind === 'guard')
      return b.wild.guardImpact(actor, z)
    const origin = launch ?? actor ?? z
    let amount = 0
    let outcome: Release['outcome'] = 'miss'
    // Recheck before both damage and movement. A worker can finish
    // rebuilding a gate while the vehicle is still winding up.
    if (k === 'charge' && z.owner !== -1) {
      const end = this.stopLine(origin, { x: z.tx, y: z.ty }, z.owner)
      z.tx = end.x
      z.ty = end.y
    }
    const cleave =
      k === 'slam' && actor && 'formation' in actor && (actor.kind === 'troll' || actor.kind === 'titan')
        ? actor
        : undefined
    const quake=giantSlam(b,z)
    const groundRaid = z.owner === -1 && actor && 'id' in actor && (k === 'slam' || k === 'spell')
    const hits = (target: Vec) =>
      (!hit.single || hit.single===target) && affected(z, target) &&
      (z.owner === 0 || !this.starBlocked(z, target)) &&
      !(quake && 'formation' in target && TYPES[(target as Infantry).kind].air) &&
      (!groundRaid || !b.wild.sheltered(origin, target)) &&
      (!cleave || !this.blocked(origin, target, cleave.side)) &&
      (k !== 'charge' || z.owner === -1 || !this.blocked(origin, target, z.owner))
    for (const h of g.fighters) {
      if (h.side === z.owner && g.ownerOf(h) !== hit.rival) continue
      if (h.hp && hits(h) && k === 'beam' && z.owner === -1 && h.kind && machine(h.kind)) {
        if (g.hitHero(h, origin, 0, 0, 'special') === 'hit') g.disableBody(h, 6, true)
      } else if (h.hp && hits(h)) {
        const damage = quake ? Math.round(p*3.65) : k === 'fire' ? 12 : normalShot(k) ? splashShellHero(p) : splashHero(p)
        const before = h.hp
        outcome = g.hitHero(
          h,
          origin,
          damage,
          k === 'fire' ? 0 : quake ? 103 : cleave ? 30 : 14,
          k === 'fire' ? undefined : 'special',
        )
        if (k === 'trap' && h.kind && outcome === 'hit') g.disableBody(h, SKILLS.trapStun)
        amount += before - h.hp
        if (!h.hp && !h.back && z.owner !== -1)
          b.gain(z.owner, actor && 'formation' in actor ? actor : undefined, !launch)
      }
    }
    for (const s of SIDES) {
      if (s === z.owner && hit.rival === undefined) continue
      for (const u of b.units(s)) {
        if (s === z.owner && u.captain !== hit.rival) continue
        if (!u.hp || u.away || !hits(u)) continue
        if (k === 'beam' && z.owner === -1 && machine(u.kind)) {
          this.stop(u)
          u.stun = 6
          continue
        }
        // A dozen overlapping siege rounds can wipe a compact melee line
        // before it swings. A shell is strongest at its marked center. It
        // retains full structural power, with a smaller fringe hit on troops.
        const falloff = quake ? 1-.44*Math.min(1,Math.hypot(u.x-z.tx,u.y-z.ty)/z.radius) :
          k === 'shell' && z.owner !== -1
            ? shellFalloff(Math.hypot(u.x-z.tx,u.y-z.ty),z.radius)
            : 1
        const before = u.hp
        const killed = this.hurt(
          u,
          quake ? p*falloff : z.owner === -1 || k === 'towerShot' ? p : splashTroop(p) * falloff,
          origin,
        )
        amount += before - u.hp
        if(quake && !killed && !b.journey?.legion.anchored(u))scatter(b,u,origin)
        if (hit.arcaneTower && !killed) {
          this.stop(u)
          u.stun = Math.max(u.stun, TOWER_STUN)
        }
        if (killed && actor && 'merit' in actor) actor.merit++
        if (k === 'trap') u.stun = Math.max(u.stun, SKILLS.trapStun)
        const ram = k === 'charge' && actor && 'formation' in actor && u.kind !== 'pike' ? actor : undefined
        if ((cleave || ram) && !killed && !TYPES[u.kind].air && !this.locked(u)) {
          const magnitude = (ram ? 51 : cleave?.kind === 'troll' ? 63 : 48) * (TYPES[u.kind].major ? 0.22 : 1)
          const angle = ram ? facing(z, { x: z.tx, y: z.ty }) : facing(origin, u),
            steps = Math.ceil(magnitude / 8)
          for (let i = 0; i < steps; i++) {
            u.x += (Math.cos(angle) * magnitude) / steps
            u.y += (Math.sin(angle) * magnitude) / steps
            b.constrain(u, u.side)
          }
        }
      }
      if (
        k === 'dive' ||
        k === 'shell' ||
        k === 'slam' ||
        k === 'spell' ||
        k === 'charge' ||
        k === 'bolt' ||
        k === 'beam'
      ) {
        for (const post of b.buildings) {
          if (s === z.owner && !rivalBuilding(b, post, hit.rival)) continue
          const end = { x: z.tx, y: z.ty }
          const point = contact(post, end)
          const radius = post.span === undefined ? buildingRadius(post.kind) : WALL_FACE
          const gateImpact =
            k === 'charge' && fortification(post.kind) && dist2(end, point) < (radius + 18) ** 2
          if (post.owner !== s || !post.hp || (!gateImpact && !affected(z, point, radius))) continue
          if (z.owner !== 0 && this.starBlocked(z, point)) continue
          if (cleave && this.blocked(origin, point, cleave.side, post)) continue
          if (
            (k === 'slam' || k === 'spell') &&
            groundRaid &&
            post.span === undefined &&
            b.buildings.some((w) => {
              const e = edgeOf(w)
              return e && solid(w) && intersects(e, z, post)
            })
          )
            continue
          if (z.owner === -1 && k === 'beam') b.land.disable(post, 8, actor)
          else {
            const before = post.hp
            b.land.hit(
              post,
              k === 'shell' ? p * 7 : k === 'charge' ? p * 5 : splashBuilding(p),
              z.owner,
              origin,
              hit.rival,
            )
            amount += Math.max(0, before - post.hp)
          }
        }
      }
    }
    if (z.owner !== -1) {
      const soldier = actor && 'formation' in actor ? actor : undefined
      if (z.owner || hit.rival !== undefined) for (const v of b.frontier?.view.folk ?? []) {
        if (!v.posted || !v.hp || !hits(v)) continue
        if (!z.owner && b.realms?.owner(b.frontier!.towns[v.home]) !== hit.rival) continue
        const damage = Math.min(v.hp, Math.round(p))
        v.hp -= damage
        amount += damage
      }
      const creatures=b.realms&&hit.captain===undefined?b.creatures:hostileCreatures(b,z.owner,hit.captain)
      for (const m of creatures)
        if (m.hp && hits(m)) {
          const before = m.hp
          if (b.wild.damage(m, p, z.owner, hit.arcaneTower, false, soldier, !launch) && soldier) soldier.merit += 2
          amount += before - m.hp
        }
      if (z.owner || hit.rival !== undefined) for (const m of enemySummons(b, z.owner, hit.captain)) {
        if (!m.hp || !hits(m)) continue
        const before = m.hp
        b.journey!.unliving.damage(m, p, origin)
        amount += before - m.hp
      }
      if (launch) {
        const s = foe(z.owner)
        // As with an army siege hit, the camp has its own budget and
        // protection check. It is never a wall in the splash loop.
        if (
          hasCamp(b, s) && affected(z, CAMPS[s], CAMP_RADIUS) &&
          (!(cleave || k === 'charge') || !this.blocked(origin, CAMPS[s], z.owner))
        ) {
          const before = g.camps[s]
          g.campHit(s, 15, origin, hit.captain)
          amount += before - g.camps[s]
          if (!amount) outcome = 'block'
        }
        g.feed.add(
          g.round,
          g.tick,
          launch,
          { x: z.tx, y: z.ty },
          { variant: 'impact', outcome: amount ? 'hit' : outcome, amount, radius: z.radius },
        )
      }
    }
    // Training keeps serial and merit. It must not turn an old airborne
    // catapult round into a drake fire patch or a new tank's recovery.
    if (actor && 'formation' in actor && (!launch || (k !== 'shell' && actor.kind === launch.kind))) {
      if (TYPES[actor.kind].major) {
        const team = b.realms?.teamFor(actor) ?? b.teams[actor.side]
        const info = team.majorState
        const settle = k === 'dive' || k === 'charge' ? 0.84 : k === 'slam' ? 0.58 : 0.42
        actor.stun = Math.max(actor.stun, settle)
        // The mixed army has several majors but only one featured unit.
        // Never put a dragon's landing debris on the tank's charge.
        if(!b.onslaught||actor.slot===team.major){
          info.impact = g.tick
          info.strike = { from: { x: z.x, y: z.y }, to: { x: z.tx, y: z.ty }, radius: z.radius }
          info.openUntil = g.tick + Math.round(settle * 60)
        }
      }
      if (k === 'charge' || k === 'dive') {
        const reach = Math.hypot(z.tx - z.x, z.ty - z.y)
        const d = Math.max(0, 1 - 19 / Math.max(1, reach))
        const stop =
          k === 'charge'
            ? this.stopLine(origin, { x: z.x + (z.tx - z.x) * d, y: z.y + (z.ty - z.y) * d }, actor.side)
            : diveLanding(z)
        actor.x = stop.x
        actor.y = stop.y
        actor.retiring = 1.25
        actor.stun = Math.max(actor.stun, 0.84)
        if (!TYPES[actor.kind].air) b.constrain(actor, actor.side)
        if (steering) {
          steering.x = actor.x
          steering.y = actor.y
        }
      }
      if (steering) steering.stun = actor.stun || undefined
      if (k === 'shell' && actor.kind === 'sunwing' && this.effects.size < 26)
        this.warn('fire', actor.side, z, { x: z.tx, y: z.ty }, 47, 1.7, 5)
      if (k === 'spell') this.warn('ward', actor.side, z, origin, 102, 4, 0)
      if (k === 'beam') actor.retiring = 1
    }
    if (k === 'shell' && z.trail === 'fireDrake' && this.effects.size < 23) {
      for (const [i, point] of breathFan(z).entries())
        this.warn('fire', z.owner, z, point, point.radius, i ? .8 : 1.48, i ? 3 : 4)
    }
    if (actor && 'id' in actor) b.wild.impact(actor, z)
    if (k === 'dive') this.warn('fire', z.owner, z, { x: z.tx, y: z.ty }, DIVE_FIRE.radius, DIVE_FIRE.duration, 7)
    if (k !== 'fire' && !launch) g.emit('siege', z.owner === -1 ? 0 : z.owner, { x: z.tx, y: z.ty })
  }

  private volleyAt(s: Side, captain?: Side) {
    const b = this.b,
      g = b.game,
      e = foe(s)
    const clock = captain === 1 ? 2 : s
    const rival = captain !== undefined && g.kingdoms === 'war' ? foe(captain) : undefined
    const m=s?b.journey?.conquest?.rival?.marshal:undefined
    const line=m?.plan==='volley'?m.line:undefined
    if ((line?line.nextVolley:this.volley[clock]) > g.tick) return
    let best = Infinity,
      caller: Infantry | undefined,
      victim: Vec | undefined
    const archers = b
      .units(s)
      .filter(
        (u) =>
          u.hp && !u.away &&
          u.kind === 'archer' &&
          (captain === undefined || u.captain === captain) &&
          (u.returnedUntil ?? 0) <= g.tick &&
          !u.recovering &&
          !u.duty &&
          (line?u.group===3:!u.group) &&
          u.stun <= 0,
      )
    // A massed line can reach the stationary defenders behind the front
    // rank. The normal warning fixes the landing point before impact.
    const reach=line?325:260
    const summons = [...enemySummons(b, s, captain),...cityHostiles(b,s,captain)]
    if (archers.length >= (line?4:2))
      for (const u of archers) {
        let hero = g.nearestHero(e, u)
        if (rival !== undefined) {
          const other = g.captain(rival)
          if (other.hp && (!hero.hp || dist2(other, u) < dist2(hero, u))) hero = other
        }
        let target: Vec | undefined
        if (hero.hp && dist2(hero, u) < (reach+19) ** 2 && !this.blocked(u, hero, s)) target = hero
        else {
          let nearest = reach ** 2
          g.army.nearby(u, reach, (v, d) => {
            if ((v.side === e || (rival !== undefined && v.captain === rival)) &&
                d < nearest && (TYPES[v.kind].air || !this.blocked(u, v, s))) {
              nearest = d
              target = v
            }
          })
          for (const m of summons) {
            if (m.hp && dist2(u,m) < nearest && !this.blocked(u,m,s)) {
              target = m
              nearest = dist2(u,m)
            }
          }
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
      if(line)line.nextVolley=g.tick+195
      else this.volley[clock] = g.tick + 451
      for (const u of archers)
        if (dist2(u, caller) < 165 ** 2) {
          u.wait = Math.max(u.wait, 1.4)
          u.actionAt = g.tick
          u.dir = facing(u, victim)
          u.swing = 0.37
        }
    } else if(line)line.nextVolley=g.tick+12
    else this.volley[clock] = g.tick + 20
  }
  // Elevated batteries and the keep fire a warned arc above the parapet,
  // like catapults. Ordinary arrows and firearms need direct line of sight.
  private guns() {
    const b = this.b,
      g = b.game
    for (const s of SIDES)
      if (g.tick >= this.nextCamp[s] && campVolley(b, s)) this.nextCamp[s] = g.tick + 96
    for (const post of b.buildings) {
      if (!armedPost(post)) continue
      if ((this.nextGun.get(post) ?? 0) > g.tick) continue
      const s = post.owner,
        e = foe(s)
      const radius = shotRange(post.kind)
      const owner = s === 0 ? b.realms?.buildingOwner(post) : undefined
      const family = (owner !== undefined && b.realms ? b.realms.team(owner) : b.teams[s]).primary
      const splash = (post.kind === 'castle' ? 84 : 61) + (family === 'industry' ? 32 : 0)
      const rapid = family === 'savage'
      const h = g.nearestHero(e, post)
      const mark =
        h.hp && dist2(h, post) < radius ** 2
          ? h
          : (g.army.closest(e, post, radius) ?? b.creatures.find((m) => m.hp && dist2(m, post) < radius ** 2) ??
            cityHostiles(b,s,owner).find(m=>dist2(m,post)<radius**2))
      const p = rivalInRange(b, post, radius, mark)
      if (
        p &&
        this.warn(
          'towerShot',
          s,
          post,
          p,
          splash,
          rapid ? 0.55 : 0.85,
          post.kind === 'castle' ? 38 : post.kind === 'bastion' ? 20 : 27,
          post,
        )
      ) {
        // Guns sample once per 12 ticks. Savage batteries can release a
        // second salvo before a normal tower starts its next windup.
        const interval = post.kind === 'bastion' ? (rapid ? 72 : 120) : rapid ? 48 : 84
        this.nextGun.set(post, g.tick + interval)
      }
    }
    const keep = b.sites[2],
      s = keep.owner
    if (g.tick >= this.nextKeep && s !== -1 && !keep.contested) {
      const caller = g.army.closest(s, keep, 146, true)
      const h = g.nearestHero(foe(s), keep)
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
        (!actor.hp || 'formation' in actor && actor.away ||
          ('down' in actor && actor.down > 0) ||
          ('formation' in actor && actor.stun > 0 && z.kind !== 'charge'))
      ) {
        this.stop(actor)
        continue
      }
      if (hit.released !== undefined) z.left = z.total - (b.game.tick - hit.released) / 60
      else z.left -= STEP
      if (z.kind === 'fire') {
        hit.repeat -= STEP
        if (hit.repeat <= 0) {
          this.impact(z, hit)
          b.journey?.unliving?.burn({x:z.tx,y:z.ty},z.radius)
          hit.repeat = 0.85
        }
      }
      if (z.kind === 'trap' && z.owner !== -1) {
        const e = foe(z.owner)
        const rival = hit.rival
        const intruder = rival !== undefined &&
          (affected(z, b.game.captain(rival)) || b.units(0).some(u => u.hp && !u.away && u.captain === rival && affected(z, u)))
        if (intruder || b.game.fighters.some(h => h.side === e && affected(z, h)) || b.game.army.closest(e, { x: z.tx, y: z.ty }, z.radius)) {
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
    if (b.realms) {
      this.volleyAt(0, 0)
      this.volleyAt(0, 1)
    } else this.volleyAt(0)
    this.volleyAt(1)
  }

  primary(h: Fighter, auto: boolean, point?: Vec): Fighter['failure'] {
    const b = this.b,
      g = b.game,
      s = h.side,
      u = b.units(s)[h.slot]
    if (!u || u.kind !== h.kind || u.wait > 0 || u.stun > 0 || this.locked(h)) return 'blocked'
    const spec = bodyAction(u.kind, b.teams[s], !!activeTechnique(b, s), h.hp)
    const { attack, power, radius, period, delay } = spec
    const from = shooter(h, u.serial)
    if (attack === 'heal') {
      const to = patient(b, u, h, h.dir)
      if (!to) return 'patient'
      from.dir = h.dir = facing(h, to)
      const amount = treat(b, u, to)
      g.feed.add(g.round, g.tick, from, to, { variant: 'heal', outcome: 'heal', amount })
    } else {
      const guide = bodyGuide(b, h, h.dir, point, auto)
      if ((auto && !guide?.target) || (attack === 'spell' && !guide)) return 'blocked'
      if (guide && attack !== 'charge') from.dir = h.dir = facing(h, guide)
      if (attack === 'shell' || attack === 'charge' || attack === 'slam' || attack === 'spell') {
        if (
          !guide ||
          !this.warn(attack, s, h, guide, radius, delay, Math.round(power * b.arms.attack(u, h)), attack === 'shell' ? undefined : h, from)
        )
          return 'capacity'
        const z = b.zones.at(-1)!
        g.feed.add(
          g.round,
          g.tick,
          from,
          { x: z.tx, y: z.ty },
          { variant: attack, outcome: 'launch', amount: 0, radius },
        )
      } else this.strike(h, 'light', power)
      const fast = (u.inspiredUntil ?? 0) > g.tick ? 0.85 : 1
      u.wait =
        attack === 'melee' ? period - spec.wind : period * fast
    }
    u.actionAt = g.tick
    h.reload = u.wait
  }

  // Weapon selection changes the actual arc/line used for both rendering and
  // collision. A narrow arrow stops at its first victim. A heavy arrow pierces.
  // Resolve once at the actual landing point, after both players have moved.
  dashSlash(h: Fighter) {
    const b = this.b, g = b.game, s = h.side
    const team = b.teams[s]
    if (!team.mastery || !h.hp || h.back || h.slot !== -1) return
    const whirlwind = canWhirlwind(team)
    const { reach, power } = dashStats(h, whirlwind)
    g.emit('cleave', s, h, h.dir, reach)
    const inside = (v: Vec) => dist2(h, v) <= reach ** 2 && !this.blocked(h, v, s)
    let contact = false, earned = 0
    for (const u of enemyTroops(b, h)) {
      if (!u.hp || u.away || (TYPES[u.kind].air && !u.retiring) || !inside(u)) continue
      contact = true
      if (this.hurt(u, power, h, true)) {
        h.kills++
        earned++
      }
    }
    for (const m of hostileCreatures(b,s,g.ownerOf(h))) {
      if (!m.hp || m.kind === 'drake' || m.kind === 'saucer' || !inside(m)) continue
      contact = true
      if (b.wild.damage(m, power, s, false, true)) {
        h.kills++
        if (m.kind !== 'zombie') earned++
      }
    }
    for (const m of enemySummons(b, s, kingdomOf(b,h))) {
      if (!m.hp || m.kind === 'drake' || !inside(m)) continue
      contact = true
      if (b.journey!.unliving.damage(m, power, h)) h.kills++
    }
    for (const enemy of enemyHeroes(b, h)) if (enemy.hp && inside(enemy)) {
      contact = g.hitHero(enemy, h, Math.round(power * 0.65), 5, 'special') === 'hit' || contact
      if (!enemy.back && !enemy.hp) b.gain(s)
    }
    if (contact) b.earn(h, 1 + earned)
  }

  strike(h: Fighter, move: Strike, power: number, automatic = false) {
    const b = this.b,
      g = b.game,
      s = h.side,
      t = b.teams[s],
      other = foe(s)
    const spec = attackShape(h, move, t.bashStyle),
      shot = spec.lane && move !== 'rush'
    // A technique changes who gets caught, never siege reach or arc.
    const structureSpec = move === 'bash' ? attackShape(h, move) : spec
    const whole = !h.back
    if (whole) t.styleAt = g.tick + SKILLS.styleRest * 60
    const skill = whole ? t.plan.specialty : undefined
    const body = h.kind && h.slot >= 0 ? b.units(s)[h.slot] : undefined
    const role =
      body && move === 'light' ? bodyAction(body.kind, t, !!activeTechnique(b, s), h.hp) : undefined
    const ram = role?.attack === 'ram'
    const shove = move === 'bash' && !!body && TYPES[body.kind].attack !== 'melee'
    const dx = Math.cos(h.dir),
      dy = Math.sin(h.dir)
    const beyond = { x: h.x + dx * spec.reach, y: h.y + dy * spec.reach }
    const depth = (v: Vec) => dx * (v.x - h.x) + dy * (v.y - h.y)
    const front = (v: Vec, r: number) => shotFace(h, dx, dy, spec, v, r)
    const campPoint = !hasCamp(b, other) ? undefined : shot ? front(CAMPS[other], CAMP_RADIUS) : CAMPS[other]
    // A closed camp still stops a shaft. An exposed one accepts damage
    // only as the first contact, never as a free piercing siege hit.
    const barrier = shot && campPoint ? depth(campPoint) : Infinity
    const inRange = (p: Vec, r = 0) =>
      inShape(h, h.dir, p, spec, r) && (!shot || depth(p) < barrier) && !this.blocked(h, p, s)
    power = role && body ? Math.round(role.power * b.arms.attack(body,h)) : strikePower(h, move, t, g.tick, !!b.journey?.opening)
    if (whole && move === 'heavy') {
      for (const l of b.loot)
        if (l.kind === 'salvage' && l.owner === other && inRange(l, 15)) b.land.wreck(s, l)
      b.loot = b.loot.filter((l) => l.expires > 0)
    }
    const hits: (Infantry | Mob | Structure | Fighter | Traveller)[] = []
    const rival = enemyKingdom(b, h)
    if(s||rival!==undefined)for(const v of b.frontier?.view.folk??[]){
      if(v.posted&&v.hp&&(s||b.realms?.owner(b.frontier!.towns[v.home])===rival)&&inRange(v,4))
        hits.push(v)
    }
    for (const u of enemyTroops(b, h))
      if (u.hp && !u.away && inRange(u, 4) && (!TYPES[u.kind].air || shot || u.retiring > 0 || move === 'rush'))
        hits.push(u)
    for (const m of b.creatures) if (m.hp && inRange(m, 7)) hits.push(m)
    for (const m of cityHostiles(b,s,g.ownerOf(h))) if (inRange(m,7)) hits.push(m)
    for (const m of enemySummons(b, s, kingdomOf(b,h))) if (m.hp && inRange(m, 7)) hits.push(m)
    for (const enemy of enemyHeroes(b, h)) if (enemy.hp && inRange(enemy, 3)) hits.push(enemy)
    const contactPoint = (post: Structure) => {
      const aim = strikeContact(post, h, h.dir, structureSpec.reach)
      if (shot && !edgeOf(post)) {
        // The front surface of a round building can be a great deal nearer
        // than its centre. Sort the actual contact ahead of protected troops.
        return front(post, buildingRadius(post.kind))
      }
      return inShape(h, h.dir, aim, structureSpec, WALL_FACE) ? aim : contact(post, h)
    }
    let stop: Vec | undefined
    for (const post of b.buildings) {
      if (!post.hp) continue
      if (post.owner !== other && !rivalBuilding(b, post, rival)) {
        if (shot && obstacle(b, post, s, h)) {
          const wall = edgeOf(post)
          const at = wall
            ? intersects(wall, h, beyond, 3)
              ? contactPoint(post)
              : undefined
            : front(post, buildingRadius(post.kind))
          if (at && depth(at) <= spec.reach && (!stop || depth(at) < depth(stop))) stop = at
        }
        continue
      }
      const at = contactPoint(post)
      const radius = post.span === undefined ? buildingRadius(post.kind) : WALL_FACE
      if (
        at &&
        (!shot || depth(at) < barrier) &&
        ((shot && !edgeOf(post)) || inShape(h, h.dir, at, structureSpec, radius)) &&
        !this.blocked(h, at, s, post)
      )
        hits.push(post)
    }
    const point = (t: (typeof hits)[number]) => ('site' in t ? contactPoint(t)! : t)
    const order = (v: (typeof hits)[number]) => (shot ? depth(point(v)) : dist2(h, point(v)))
    hits.sort((a, c) => (ram && 'site' in a !== 'site' in c ? ('site' in a ? -1 : 1) : order(a) - order(c)))
    const target = hits.length ? point(hits[0]) : beyond
    const camp = shot
      ? !!campPoint && (!stop || depth(campPoint) < depth(stop)) && !this.blocked(h, campPoint, s)
      : !!campPoint && inShape(h, h.dir, campPoint, structureSpec, CAMP_RADIUS) && !this.blocked(h, campPoint, s)
    if (shot && camp && hits.length) stop = campPoint
    const technique = move === 'light' ? readyJ(h, t, g.tick) : 0
    if (technique & 1) t.riposte = undefined
    if (technique & 2) t.rallyStrike = undefined
    const marked = !!technique || shove || ((move === 'light' || move === 'heavy') && (shot || !whole))
    const from = marked ? shooter(h, whole ? h.life : b.units(s)[h.slot].serial) : undefined
    const pierces = shot && move === 'heavy'
    let end = stop ?? beyond
    let outcome: Release['outcome'] = stop ? 'wall' : 'miss',
      amount = 0
    const through: Vec[] = []
    let kills = 0,
      validHits = 0,
      earnedKills = 0
    const limit = hitLimit(h, move)
    // A targeted bash can reach a caller even if troops crowd around it.
    if (move === 'bash') hits.sort((a, b) => Number(!isTraveller(b)&&this.locked(b)) - Number(!isTraveller(a)&&this.locked(a)))
    const direct = hits.slice(0, limit)
    let secondary: Vec | undefined
    let extraKill = 0
    let riposte: Vec | undefined
    // Decide openings against the pre-impact formation. Do not allow the
    // first push (or a falling shield) to clear a second lane on this J.
    const lead = technique ? direct.find((v) => !('id' in v)) : undefined
    const opening =
      lead && 'formation' in lead && ordinary(lead, h) && clearContact(b, h, lead) ? lead : undefined
    const rally = technique & 2 ? rallyShape(h) : undefined
    const follow =
      shot &&
      hits[1] &&
      'formation' in hits[1] &&
      (!stop || depth(hits[1]) < depth(stop)) &&
      (!campPoint || depth(hits[1]) < depth(campPoint))
        ? hits[1]
        : undefined
    const bonus = rally && opening ? rallyTarget(b, h, rally, direct, follow) : undefined
    let opened = false
    let firstDistance:number|undefined
    let contacted=0
    for (const victim of direct) {
      if (shot && stop && depth(point(victim)) >= depth(stop)) break
      if (!('kind' in victim) || victim.kind !== 'zombie') validHits++
      const before = kills
      const health = victim.hp
      const at = point(victim)
      const contactX = at.x,
        contactY = at.y
      if(!s){
        firstDistance??=Math.sqrt(dist2(h,at))
        contacted++
      }
      if (from) {
        const x = contactX,
          y = contactY
        if (!pierces || 'site' in victim) end = { x, y }
        outcome = 'site' in victim ? 'wall' : 'hit'
      }
      if ('formation' in victim) {
        const push = (technique & 1) && victim === opening
        if (victim === opening) opened = true
        const hurt = body && role ? power * contactPower(body, victim) : power
        if (this.hurt(victim, hurt, h, true)) kills++
        else {
          if (body && role && !ram && !secondary) {
            body.x = h.x
            body.y = h.y
            const extra = followThrough(b, body, victim, hurt, { hp: h.hp, direct })
            if (extra) {
              secondary = extra.point
              amount += extra.amount
              extraKill = Number(extra.killed)
            }
          }
          const angle = facing(h, victim)
          const knock = spec.push * (TYPES[victim.kind].major ? 0.1 : 0.52)
          const steps = Math.max(1, Math.ceil(knock / 10))
          for (let i = 0; i < steps; i++) {
            victim.x += (Math.cos(angle) * knock) / steps
            victim.y += (Math.sin(angle) * knock) / steps
            if (!TYPES[victim.kind].air) b.constrain(victim, victim.side)
          }
          if (push && pushBack(b, victim, h.dir)) riposte = { x: contactX, y: contactY }
          if (move === 'bash' || move === 'heavy') this.stop(victim, true)
          if (!this.locked(victim))
            victim.stun = Math.max(victim.stun, move === 'bash' ? SKILLS.bashStun : 0.14)
        }
      } else if (isTraveller(victim)) {
        victim.hp=Math.max(0,victim.hp-power)
        if(!victim.hp)kills++
      } else if ('id' in victim) {
        if (isSummon(victim) ? b.journey!.unliving.damage(victim, power, h) :
          b.wild.damage(
            victim,
            power,
            s,
            move === 'bash' || move === 'heavy',
            true,
            h.slot >= 0 ? b.units(s)[h.slot] : undefined,
            true,
            !!shot,
          )
        )
          kills++
      } else if ('site' in victim) {
        const structural = structureFactor(h, !!shot)
        b.land.hit(victim, role?.breach ?? power * structural, s, h)
        if (move === 'bash') this.stop(victim, true)
      } else {
        const impact = move === 'light' && whole && !victim.back ? duelPower(power) : power
        outcome = g.hitHero(victim, h, impact, spec.push, shot ? 'projectile' : move)
        if (outcome === 'hit' && move === 'heavy' && victim.back) this.stop(victim, true)
        if (!victim.back && victim.hp === 0) b.gain(s, h.slot >= 0 ? b.units(s)[h.slot] : undefined)
      }
      // A wide swing can clip the next section as the first one falls.
      // Call only its first contact, never splash or an automatic swing.
      if (!automatic && victim === direct[0] && health > victim.hp) callTarget(b, h, victim)
      if (!('site' in victim)&&!isTraveller(victim)) impact(b,h,victim,health,
        shot ? 'arrow' : move==='bash' ? 'shield' : move==='light' ? 'light' : 'heavy',
        { x:contactX, y:contactY })
      amount += Math.max(0, health - victim.hp)
      if (kills > before && (!('kind' in victim) || victim.kind !== 'zombie') &&
          !('undead' in victim && victim.undead?.ally)) earnedKills++
      if (
        shot &&
        (move === 'light' ||
          'site' in victim ||
          outcome === 'parry' ||
          outcome === 'block' ||
          through.length + 1 >= limit)
      ) {
        end = { x: contactX, y: contactY }
        break
      }
      if (pierces && health > victim.hp) through.push({ x: contactX, y: contactY })
    }
    if (bonus && opened && bonus.hp > 0) {
      // Credit a casualty, but no secondary stagger, knockback, renown or
      // R income. Use the normal armor and wound path exactly once.
      const hp = bonus.hp
      secondary = { x: bonus.x, y: bonus.y }
      extraKill = Number(this.hurt(bonus, power * SKILLS.rallyPower, h, true))
      amount += hp - bonus.hp
    }
    if (camp && (!(shot || ram) || !hits.length)) {
      const before = g.camps[other]
      g.campHit(other, ram ? 25 : Math.round(power * (shot ? 0.5 : 1)), h)
      if (!hits.length) {
        end = campPoint!
        outcome = before > g.camps[other] ? 'hit' : 'block'
        amount += before - g.camps[other]
      }
    }
    if(!s)diagnostics.get(g)?.strike(h,move,spec.reach,firstDistance,contacted,amount,direct[0])
    if (from) {
      const variant = shove
        ? 'shove'
        : ram
          ? 'ram'
          : h.kind === 'pike'
            ? 'thrust'
            : shot
              ? pierces
                ? 'pierce'
                : role?.attack === 'shot'
                  ? 'shot'
                  : 'arrow'
              : 'slash'
      if (pierces && end === stop) outcome = stop === campPoint ? 'block' : 'wall'
      if (pierces && end === beyond && !(camp && !hits.length)) outcome = 'miss'
      g.feed.add(g.round, g.tick, from, end, {
        variant,
        outcome,
        amount,
        ...(technique ? { technique } : {}),
        ...(riposte ? { riposte } : {}),
        ...(secondary ? { secondary } : {}),
        ...(through.length ? { through } : {}),
        ...(!shot ? { radius: (rally ?? spec).reach, arc: (rally ?? spec).arc } : {}),
      })
    }
    if (h.slot >= 0 && validHits) b.units(s)[h.slot].actionAt = b.game.tick
    // A soldier follow-through already granted its merit. A commander's
    // additional contact only contributes to the kill tally.
    h.kills += kills + extraKill
    if (h.slot >= 0) b.units(s)[h.slot].merit += kills
    if (whole && (validHits || (camp && g.exposed[other]))) {
      b.earn(h, earnedKills + (move === 'heavy' || move === 'rush' ? 2 : 1))
      // Simultaneous releases may trade. A defeated commander cannot use
      // the later resolution of their own strike to cancel a fatal hit.
      if (skill === 'berserker' && move === 'heavy' && h.hp > 0) {
        healHero(h, SKILLS.rageHeal)
        t.rageUntil = g.tick + SKILLS.rageTime * 60
      }
    }
    if (move === 'light' || move === 'heavy') releaseBlades(b, h, move === 'heavy')
    if (!s && whole) b.journey?.treasures.strike(move)
    if (move === 'rush' && skill === 'ranger')
      this.warn('trap', s, h, h, SKILLS.trapRadius, SKILLS.trapTime, SKILLS.trapPower)
    if (move === 'bash' && skill === 'guardian')
      this.warn('ward', s, h, h, SKILLS.wardRadius, SKILLS.wardTime, 0)
    if (move === 'bash' && skill === 'assassin') h.invuln = Math.max(SKILLS.evade, h.invuln)
    const carried = t.spoils?.[0]
    const prize = carried ?? (t.assetSlot===-1 ? t.asset : null)
    if (move === 'rush' && whole && prize) {
      let used = false
      if (!carried && t.research.loaded === 'arsenal') {
        const p = techniques.arsenal
        used = this.warn(
          'beam',
          s,
          h,
          { x: h.x + Math.cos(h.dir) * p.length, y: h.y + Math.sin(h.dir) * p.length },
          p.radius,
          p.wind,
          p.power,
        )
      } else if (!carried && t.research.loaded === 'earthbreak') {
        const p = techniques.earthbreak
        used = this.warn('slam', s, h, target, p.radius, p.wind, p.power)
      } else if (prize === 'device')
        used = this.warn('ward', s, h, h, SKILLS.deviceRadius, SKILLS.deviceTime, 0)
      else {
        const end = {
          x: h.x + Math.cos(h.dir) * SKILLS.emitterReach,
          y: h.y + Math.sin(h.dir) * SKILLS.emitterReach,
        }
        used = this.warn(
          prize === 'emitter' ? 'bolt' : 'spell',
          s,
          h,
          prize === 'emitter' ? end : target,
          prize === 'emitter' ? SKILLS.emitterWidth : SKILLS.relicRadius,
          SKILLS.stolenWind,
          SKILLS.stolenPower,
        )
      }
      if (used && carried) t.spoils!.shift()
      else if (used) {
        t.asset = null
        t.research.loaded = null
      }
    }
  }
}
