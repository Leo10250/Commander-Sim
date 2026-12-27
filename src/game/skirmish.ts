import {aggressor,techniques} from './discoveries'
import { splashBuilding,splashHero,splashTroop,duelPower,SKILLS, strikePower, hitLimit, structureFactor } from './skillRules'
import { rotateWounded } from './rotation'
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
import { TYPES, machine, type HazardKind, type Kind, type Mob, type Owner, type Structure, type Zone } from './content'
import { activeTechnique, armedPost, buildingRadius, fortification, isWater, shotRange } from './map'
import { strikeContact, contact, edgeOf, flatDistance, intersects, solid, MAX_HALF_SPAN, WALL_BODY, WALL_FACE } from './rampart'
import { attackShape, inShape, segment } from './weapons'

type Source = Infantry | Mob | Structure | Fighter
type Impact = { power: number; actor?: Source; repeat: number }
export const isLane = (k: HazardKind) => k === 'charge' || k === 'beam' || k === 'bolt'
export const flight = (k: HazardKind) => k === 'shot' || k === 'arrow'
export const affected = (z: Zone, p: Vec, r = 0) =>
  isLane(z.kind)
    ? segment(p, z, { x: z.tx, y: z.ty }, z.radius + r) ||
      (z.kind==='charge' && (p.x-z.tx)**2+(p.y-z.ty)**2<=(z.radius+r)**2)
    : (p.x - z.tx) ** 2 + (p.y - z.ty) ** 2 <= (z.radius + r) ** 2
const obstacle = (b: Structure, s: Side) => solid(b) && fortification(b.kind) && (b.owner !== s || b.kind !== 'gate')
const normalShot = (k: HazardKind) => k === 'towerShot' || k === 'shell' || k === 'volley'
const STEP = 1 / 30

// Dragons swoop toward a marked patch of fire. They brake early enough
// for escorts to keep up. Both clients see the fixed landing spot.
export function diveLanding(z:Zone):Vec{
  if(!z.brake)return {x:z.tx,y:z.ty}
  const d=Math.hypot(z.tx-z.x,z.ty-z.y)
  const ratio=d>0?Math.min(.78, Math.max(.26,1-60/d),79/d):0
  return {x:z.x+(z.tx-z.x)*ratio,y:z.y+(z.ty-z.y)*ratio}
}

export class Skirmish {
  private b: Basin
  private effects = new Map<Zone, Impact>()
  private locks = new Map<Source, Zone>()
  private volley = [340, 340]
  private nextGun = new Map<Structure, number>()
  private nextKeep = 0
  private guard: Pair<number> = [0, 0]
  constructor(b: Basin) {
    this.b = b
  }
  blocked(a: Vec, p: Vec, s: Side, ignore?:Structure) {
    const margin = MAX_HALF_SPAN + 5
    const left = Math.min(a.x, p.x) - margin, right = Math.max(a.x, p.x) + margin
    const top = Math.min(a.y, p.y) - margin, bottom = Math.max(a.y, p.y) + margin
    const reach = Math.max(Math.abs(a.x-p.x),Math.abs(a.y-p.y)) + margin
    for(const w of this.b.plots.at(a,reach,this.b.buildings)){
      if (w.x < left || w.x > right || w.y < top || w.y > bottom) continue
      if(w===ignore||w===p||w===a||!obstacle(w,s))continue
      const edge=edgeOf(w)
      if(edge?intersects(edge,a,p,3):segment(w,a,p,buildingRadius(w.kind)-3))return true
    }
    return false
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
        b.buildings.some((p) => obstacle(p, s) && (p.span===undefined?dist2(p, pt)<(buildingRadius(p.kind)+7)**2:flatDistance(edgeOf(p)!,pt)<(WALL_BODY+1)**2))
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
    if('formation' in u && TYPES[u.kind].major)this.b.teams[u.side].majorState.openUntil=this.b.game.tick+36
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
    // A mass of waiting bowmen calls for a short pass. Breaching a
    // walled objective still requires and permits the full flight.
    let brake=false
    if(kind==='dive'&&owner!==-1&&actor&&'formation' in actor&&!this.blocked(from,target,owner)){
      let pressure=0
      b.game.army.nearby(target,179,(v)=>{if(v.side!==owner)pressure+=TYPES[v.kind].reach>140?2:1})
      brake=pressure>=5
    }
    const zone: Zone = {
      ...(brake?{brake}:{}),
      ...('kind' in from && 'formation' in from ? {trail:(from as Infantry).kind}:{}),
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
  tracer(kind: 'arrow' | 'shot', s: Side, from: Vec, to: Vec, trail?:Kind) {
    if (this.effects.size < 22 && this.warn(kind, s, from, to, 0, 0.2, 0)&&trail) this.b.zones.at(-1)!.trail=trail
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
    if((u.coveredUntil??0)>this.b.game.tick)power*=.81
    if ((u.kind==='armored'||u.kind==='drakeGuard')&& Math.cos(facing(u,from)-u.dir)>.1)power*=.88
    if (u.kind === 'shield' && Math.cos(facing(u, from) - u.dir) > 0.05) power *= 0.64
    if (u.kind === 'pike' && 'kind' in from && from.kind === 'tank' && Math.cos(facing(u, from) - u.dir) > 0)
      power *= 0.3
    if (u.kind === 'tank') power *= Math.cos(facing(u, from) - u.dir) < -0.45 ? 1.7 : 0.68
    if (u.kind === 'dragon' && u.retiring > 0) power *= 1.65
    if (t.secondary === 'industry' && activeTechnique(this.b,side)) power *= 0.85
    if (this.ward(side, u)) power *= SKILLS.wardTroop
    if (!melee && u.kind === 'pike' && u.wait < 0.5) power *= 0.92
    return Math.max(1, Math.round(power))
  }
  hurt(u: Infantry, power: number, from: Vec, player = false) {
    if (!u.hp) return false
    const b = this.b
    const dmg = this.defend(u, power, from, player)
    const before = u.hp / TYPES[u.kind].hp
    u.struckAt=b.game.tick
    if(u.recovering)b.recovery.release(u)
    if (TYPES[u.kind].major) u.defeatedBy=aggressor(from,u.side)
    if (!player) b.game.army.hitTroop(b.game, u, dmg)
    else {
      u.hp = Math.max(0, u.hp - dmg)
      u.hurt = 0.13
      if (!u.hp) b.game.fallen(u)
    }
    if(u.hp && u.defeatedBy!==undefined)u.defeatedBy=undefined
    const after = u.hp / TYPES[u.kind].hp
    if (u.hp && ((before > .5 && after <= .5) || (before > .25 && after <= .25))) rotateWounded(b,u,from)
    if (before>.2&&after<=.2)b.cohesion.critical(u)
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
    // Recheck before both damage and movement. A worker can finish
    // rebuilding a gate while the vehicle is still winding up.
    if(k==='charge' && z.owner!==-1){
      const end=this.stopLine(origin,{x:z.tx,y:z.ty},z.owner)
      z.tx=end.x
      z.ty=end.y
    }
    const cleave=k==='slam' && actor && 'formation' in actor && (actor.kind==='troll'||actor.kind==='titan') ? actor : undefined
    const groundRaid=z.owner===-1&&actor&&'id' in actor&&(k==='slam'||k==='spell')
    const hits=(target:Vec)=> affected(z,target) &&
      (!groundRaid||!b.wild.sheltered(origin,target)) &&
      (!cleave || !this.blocked(origin,target,cleave.side)) &&
      (k!=='charge'||z.owner===-1||!this.blocked(origin,target,z.owner))
    for (const s of SIDES) {
      if (s === z.owner) continue
      const h = g.heroes[s]
      if (h.hp && hits(h)) {
        const damage = k === 'fire' ? 12 : normalShot(k)?Math.round(p*2.4):splashHero(p)
        g.hitHero(h, origin, damage, k === 'fire' ? 0 : cleave ? 30 : 14, k === 'fire' ? undefined : 'special')
        if (!h.hp && !h.back && z.owner !== -1) b.gain(z.owner, actor && 'formation' in actor ? actor : undefined)
      }
      for (const u of b.units(s)) {
        if (!u.hp || !hits(u)) continue
        if (k === 'beam' && z.owner === -1 && machine(u.kind)) {
          this.stop(u)
          u.stun = 6
          continue
        }
        // A dozen overlapping siege rounds can wipe a compact melee line
        // before it swings. A shell is strongest at its marked center. It
        // retains full structural power, with a smaller fringe hit on troops.
        const falloff=k==='shell'&&z.owner!==-1?Math.max(.19,1-.8*Math.hypot(u.x-z.tx,u.y-z.ty)/Math.max(1,z.radius)):1
        const killed = this.hurt(u, z.owner === -1 || k === 'towerShot' ? p : splashTroop(p)*falloff, origin)
        if (killed && actor && 'merit' in actor) actor.merit++
        if (k === 'trap') u.stun = SKILLS.trapStun
        const ram=k==='charge' && actor && 'formation' in actor && u.kind!=='pike'?actor:undefined
        if((cleave||ram)&&!killed&&!TYPES[u.kind].air&&!this.locked(u)) {
          const magnitude=(ram?51:cleave?.kind==='troll'?63:48)*(TYPES[u.kind].major?.22:1)
          const angle=ram?facing(z,{x:z.tx,y:z.ty}):facing(origin,u),steps=Math.ceil(magnitude/8)
          for(let i=0;i<steps;i++) {
            u.x+=Math.cos(angle)*magnitude/steps
            u.y+=Math.sin(angle)*magnitude/steps
            b.constrain(u,u.side)
          }
        }
      }
      if (k === 'dive' || k === 'shell' || k === 'slam' || k === 'spell' || k === 'charge' || k === 'bolt' || k === 'beam') {
        for (const post of b.buildings) {
          const end={x:z.tx,y:z.ty}
          const point=contact(post,end)
          const radius=post.span===undefined?buildingRadius(post.kind):WALL_FACE
          const gateImpact=k==='charge' && fortification(post.kind) && dist2(end,point)<(radius+18)**2
          if(post.owner!==s || !post.hp || (!gateImpact && !affected(z,point,radius)))continue
          if(cleave && this.blocked(cleave,point,cleave.side,post))continue
          if((k==='slam'||k==='spell') && groundRaid && post.span===undefined && b.buildings.some(w=>{
            const e=edgeOf(w)
            return e && solid(w) && intersects(e,z,post)
          }))continue
          if (z.owner === -1 && k === 'beam') b.land.disable(post, 8)
          else b.land.hit(post, k==='shell'?p*7:k==='charge'?p*5:splashBuilding(p), z.owner,origin)
        }
      }
    }
    if (z.owner !== -1) {
      const soldier=actor && 'formation' in actor? actor:undefined
      for (const m of b.creatures) if (m.hp && hits(m) && b.wild.damage(m,p,z.owner,false,false,soldier) && soldier) soldier.merit+=2
    }
    if (actor && 'formation' in actor) {
      if(TYPES[actor.kind].major) {
        const info=b.teams[actor.side].majorState
        info.impact=g.tick
        info.strike={from:{x:z.x,y:z.y},to:{x:z.tx,y:z.ty},radius:z.radius}
        const settle=k==='dive'||k==='charge'?.84:k==='slam'?.58:.42
        actor.stun=Math.max(actor.stun,settle)
        info.openUntil=g.tick+Math.round(settle*60)
      }
      if (k === 'charge' || k === 'dive') {
        const reach=Math.hypot(z.tx-z.x,z.ty-z.y)
        const d=Math.max(0,1-19/Math.max(1,reach))
        const stop = k === 'charge' ? this.stopLine(actor, {x:z.x+(z.tx-z.x)*d,y:z.y+(z.ty-z.y)*d}, actor.side) : diveLanding(z)
        actor.x = stop.x
        actor.y = stop.y
        actor.retiring = 1.25
        actor.stun = 0.84
        if(!TYPES[actor.kind].air)b.constrain(actor, actor.side)
      }
      if(k==='shell'&&actor.kind==='fireDrake'&&this.effects.size<23)
        this.warn('fire',actor.side,actor,{x:z.tx,y:z.ty},36,1.48,4)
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
    const archers = b.units(s).filter((u) => u.hp && u.kind === 'archer' && !u.recovering && !u.duty && !u.group && u.stun <= 0)
    if (archers.length >= 2)
      for (const u of archers) {
        let target: Vec | undefined
        if (hero.hp && dist2(hero, u) < 279 ** 2 && !this.blocked(u,hero,s)) target = hero
        else {
          let nearest = 260 ** 2
          g.army.nearby(u, 260, (v, d) => {
            if (v.side === e && d < nearest && (TYPES[v.kind].air||!this.blocked(u,v,s))) {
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
          u.actionAt=g.tick
          u.dir = facing(u, victim)
          u.swing = 0.37
        }
    } else this.volley[s] = g.tick + 20
  }
  // Elevated batteries and the keep fire a warned arc above the parapet,
  // like catapults. Ordinary arrows and firearms need direct line of sight.
  private guns() {
    const b = this.b,
      g = b.game
    for (const post of b.buildings) {
      if (!armedPost(post)) continue
      if ((this.nextGun.get(post) ?? 0) > g.tick) continue
      const s = post.owner,
        e = foe(s)
      const radius = shotRange(post.kind)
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
    power = strikePower(h,move,t,g.tick)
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
    const contactPoint=(post:Structure)=>{
      const aim=strikeContact(post,h,h.dir,spec.reach)
      return inShape(h,h.dir,aim,spec,WALL_FACE) ? aim : contact(post,h)
    }
    for (const post of b.buildings) {
      if(!post.hp||post.owner!==other)continue
      const at=contactPoint(post)
      if(inShape(h,h.dir,at,spec,post.span===undefined?buildingRadius(post.kind):WALL_FACE) && !this.blocked(h,at,s,post)) hits.push(post)
    }
    const point=(t:typeof hits[number])=>'site' in t?contactPoint(t):t
    hits.sort((a,c)=>dist2(h,point(a))-dist2(h,point(c)))
    const camp = inRange(CAMPS[other], CAMP_RADIUS)
    const target = hits.length? point(hits[0]) : { x: h.x + Math.cos(h.dir) * spec.reach, y: h.y + Math.sin(h.dir) * spec.reach }
    if (shot) this.tracer('arrow', s, h, target)
    let kills = 0,
      validHits = 0,
      earnedKills = 0
    const limit = hitLimit(h,move)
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
          const steps=Math.max(1,Math.ceil(knock/10))
          for(let i=0;i<steps;i++){
            victim.x+=Math.cos(angle)*knock/steps
            victim.y+=Math.sin(angle)*knock/steps
            if(!TYPES[victim.kind].air)b.constrain(victim,victim.side)
          }
          if (move === 'bash' || move === 'heavy') this.stop(victim, true)
          if (!this.locked(victim)) victim.stun = Math.max(victim.stun, move === 'bash' ? SKILLS.bashStun : 0.14)
        }
      } else if ('id' in victim) {
        if (b.wild.damage(victim, power, s, move === 'bash' || move === 'heavy', true,h.slot>=0?b.units(s)[h.slot]:undefined)) kills++
      } else if ('site' in victim) {
        const structural = structureFactor(h,!!shot)
        b.land.hit(victim, power * structural, s,h)
        if (move === 'bash') this.stop(victim, true)
      } else {
        const impact = move === 'light' && whole && !enemy.back ? duelPower(power) : power
        g.hitHero(enemy, h, impact, spec.push, move)
        if (!enemy.back && enemy.hp === 0) b.gain(s, h.slot >= 0 ? b.units(s)[h.slot] : undefined)
      }
      if (kills > before && (!('id' in victim) || victim.kind !== 'zombie')) earnedKills++
      if (shot && move === 'light') break
    }
    if (camp && (!shot || !hits.length)) g.campHit(other, Math.round(power * (shot ? 0.5 : 1)), h)
    if(h.slot>=0 && validHits) b.units(s)[h.slot].actionAt=b.game.tick
    h.kills += kills
    if (h.slot >= 0) b.units(s)[h.slot].merit += kills
    if (whole && (validHits || (camp && g.exposed[other]))) {
      b.earn(h, earnedKills + (move === 'heavy' || move === 'rush' ? 2 : 1))
      if (skill === 'berserker' && move === 'heavy') {
        h.hp = Math.min(600, h.hp + SKILLS.rageHeal)
        t.rageUntil=g.tick+SKILLS.rageTime*60
      }
    }
    if (move === 'rush' && skill === 'ranger') this.warn('trap', s, h,h,SKILLS.trapRadius,SKILLS.trapTime,SKILLS.trapPower)
    if (move === 'bash' && skill === 'guardian') this.warn('ward', s, h,h,SKILLS.wardRadius,SKILLS.wardTime,0)
    if (move === 'bash' && skill === 'assassin') h.invuln = Math.max(SKILLS.evade,h.invuln)
    if (move === 'rush' && whole && t.asset && t.assetSlot === -1) {
      let used = false
      if(t.research.loaded==='arsenal'){
        const p=techniques.arsenal
        used=this.warn('beam',s,h,{x:h.x+Math.cos(h.dir)*p.length,y:h.y+Math.sin(h.dir)*p.length},p.radius,p.wind,p.power)
      }else if(t.research.loaded==='earthbreak'){
        const p=techniques.earthbreak
        used=this.warn('slam',s,h,target,p.radius,p.wind,p.power)
      }else if (t.asset === 'device') used = this.warn('ward', s, h,h,SKILLS.deviceRadius,SKILLS.deviceTime,0)
      else {
        const end = { x: h.x + Math.cos(h.dir)*SKILLS.emitterReach, y: h.y + Math.sin(h.dir)*SKILLS.emitterReach }
        used = this.warn(
          t.asset === 'emitter' ? 'bolt' : 'spell',
          s,
          h,
          t.asset === 'emitter' ? end : target,
          t.asset==='emitter'?SKILLS.emitterWidth:SKILLS.relicRadius,
          SKILLS.stolenWind,SKILLS.stolenPower,
        )
      }
      if (used) { t.asset = null; t.research.loaded=null }
    }
  }
}
