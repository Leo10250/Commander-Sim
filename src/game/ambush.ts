import { dist2, facing, type Vec } from './model'
import type { WarActor, WarTarget, WarTurn } from './war'

type Snare = Vec & { armed: number; glint: number; spring?: number }
type Flight = Vec & { lands: number; power: number }
type Trick = {
  last: number
  attack: number
  feint: number
  smokeUntil: number
  volley: number
  retreat?: Vec & { at: number; fired: boolean }
  snare?: Snare
  flight?: Flight
  signal?: { mark: WarTarget; at: number }
}

export const tricks = new WeakMap<object, Trick>()
// An ally can answer a flare only if it actually belongs to this company.
// Its next life starts with a clean slate, even when a slot is reused.
export const company = new WeakMap<WarActor, Trick>()
const point = (p: Vec, angle: number, d: number) =>
  ({ x: p.x + d * Math.cos(angle), y: p.y + d * Math.sin(angle) })

// A passing rider or giant can steer prey into an outrider's real trap.
// Look up the trapper, never a visual cue. A dead or recalled ally can't help.
export function nearbySnare(t:WarTurn,prey:WarTarget,reach:number,slam=false) {
  if(t.wild)return
  let trap:Vec|undefined, nearest=reach**2
  t.b.game.army.nearby(prey,reach+265,u=>{
    if(u.kind!=='outrider' || u.stun>0)return
    const s=company.get(u),p=s?.snare
    if(!s || !p || s.last<t.now-2 || p.armed+135<t.now)return
    const d=dist2(p,prey)
    // Don't rescue an enemy that's just stepped on the trigger. A giant
    // can pin it in the jaws with a vertical throw.
    if((p.spring!==undefined && d>=29**2) || (!slam && d<29**2))return
    if(d>=nearest || dist2(p,u)>229**2 || t.b.wild.sheltered(prey,p))return
    nearest=d
    trap=p
  },0)
  return trap
}

function shoot(t: WarTurn, s: Trick, v: WarTarget) {
  const gun = !t.wild, knife = t.wild && t.slot >= 2
  const flight = gun ? 10 : 14
  const aim = 'formation' in v ? { x:v.x + .1*v.vx, y:v.y + .1*v.vy } : { x:v.x, y:v.y }
  t.self.dir = facing(t.self, aim)
  // The projectile flies to a committed point. Running across its path or
  // dodging at the last moment makes the entire crossfire miss.
  s.flight = { ...aim, lands:t.now + flight, power:gun ? 16 : knife ? 15 : 19 }
  s.attack = t.now + (gun ? 76 : 63)
  t.fx(gun ? 'raidBullet' : knife ? 'raidKnife' : 'raidArrow', t.self, aim, flight, 0, 'cut')
}

function trap(t: WarTurn, s: Trick, p: Snare) {
  const now = t.now
  if (now > p.armed + 171 || dist2(t.self,p)>265**2) {
    s.snare = undefined
    return
  }
  if (p.spring !== undefined) {
    if (now < p.spring) return
    s.snare = undefined
    t.fx('raidSnap',p,p,21)
    const v = t.targets.find(u=>u.hp && dist2(u,p)<34**2)
    if (!v || !t.strike(v, 'act' in v ? 42 : 20)) return
    if (!v.hp) return
    if ('formation' in v) v.slowedUntil = Math.max(v.slowedUntil ?? 0,now+55)
    // The chain pulls once. A trapped player can still roll clear of the
    // answering volley, or parry, and never loses control of their hero.
    t.shift(v,p)
    t.fx('raidFlare',p,p,34)
    for (const a of t.pack) {
      const mate = company.get(a)
      if (mate && a!==t.self && !mate.signal && dist2(a,p)<232**2)
        mate.signal = { mark:v, at:now }
    }
    return
  }
  if (now >= p.armed && t.targets.some(v => v.hp && dist2(v,p)<29**2)) {
    p.spring = now + 16
    t.fx('raidTrigger',p,p,16)
  } else if (now >= p.glint) {
    // Short glints expire naturally when the trapper falls or retreats.
    p.glint = now + 24
    t.fx('raidTeeth',p,p,24)
  }
}

function escape(t: WarTurn, s: Trick, v: WarTarget) {
  const sign = t.slot%2 ? -1 : 1
  // Cut across the line of pursuit if a direct retreat would take the
  // bait beyond the edge of camp (or out of its company's reach).
  let to = point(t.self,facing(v,t.self)+sign*.39,121)
  if (dist2(t.home,to)>(t.wild ? 358 : 290)**2)
    to = point(t.self,facing(t.self,t.home)+sign*.72,101)
  s.retreat = { ...to, at:t.now, fired:false }
  s.feint = t.now + 330
  s.smokeUntil = t.now + 102
  s.snare = { x:t.self.x, y:t.self.y, armed:t.now+10, glint:t.now+4 }
  t.fx('raidSmoke',t.self,to,36,0,'sprint')
}

export function ambush(t: WarTurn): boolean {
  const { self, now, slot, wild } = t
  let s = tricks.get(t.life)
  if (!s) {
    s = { last:now, attack:now+slot*5, feint:now+(slot===1 ? 0 : 28+slot*5), smokeUntil:0, volley:now }
    tricks.set(t.life,s)
    company.set(self,s)
  }
  // An interrupted run mustn't resume or land a stale shot after a stun,
  // player takeover, or a recall from the other side of the map.
  if (now-s.last>6) {
    s.flight = s.retreat = s.signal = undefined
    if (s.snare?.spring !== undefined || now-s.last>30) s.snare = undefined
  }
  s.last = now
  if (s.flight && now>=s.flight.lands) {
    const p = s.flight
    s.flight = undefined
    const hit = t.targets.find(v=>v.hp && dist2(v,p)<24**2)
    if (hit) t.strike(hit,p.power)
  }
  if (s.snare) trap(t,s,s.snare)
  const target = t.target?.hp ? t.target : t.targets.find(v=>v.hp)
  if (!target) {
    s.retreat = s.signal = undefined
    return false
  }
  const sign = slot%2 ? -1 : 1
  // A mounted skirmisher can peel away from a visible hammer blow,
  // firing back on the way out. Keep the snare alive during the turn.
  if (!wild) for (const z of t.b.zones) {
    if (z.kind!=='slam' || z.owner===0 || z.left>.48) continue
    const center={x:z.tx,y:z.ty}
    if (dist2(center,self)>(z.radius+13)**2) continue
    t.move(point(center,facing(center,self),z.radius+25),278)
    if (!s.flight && !s.signal && now>=s.attack && dist2(self,target)<182**2)shoot(t,s,target)
    return true
  }
  if (s.signal) {
    const { mark,at } = s.signal, age = now-at
    if (age<=40 && mark.hp && t.targets.includes(mark) && dist2(self,mark)<245**2) {
      if (age < 11+slot*3 || s.flight) {
        const flank = point(mark,facing(mark,self)+sign*.58,108)
        t.move(flank,207)
        self.dir = facing(self,mark)
        return true
      }
      shoot(t,s,mark)
    }
    s.signal = undefined
  }
  const range = Math.sqrt(dist2(self,target))
  const busy = s.flight || s.snare || s.retreat
  if (!busy && now>=s.feint && range<109 &&
      !t.pack.some(a=>(company.get(a)?.smokeUntil ?? 0)>now)) escape(t,s,target)
  if (s.retreat) {
    const age = now-s.retreat.at
    if (age<36) {
      t.move(s.retreat,wild ? 214 : 254)
      if (age>=12 && !s.retreat.fired && range<223) {
        shoot(t,s,target)
        s.retreat.fired = true
      }
      if (age>=12 && age<26) self.dir = facing(self,target)
      return true
    }
    s.retreat = undefined
  }
  // The captain keeps the camp's familiar rain of arrows. A founding
  // outrider carries the same opening barrage out onto the road.
  if (!slot && !s.flight && !s.snare && now>=s.volley && now>=s.attack && range<=250) {
    self.dir = facing(self,target)
    if(t.b.fight.warn('volley','side' in self ? self.side : -1,self,target,62,.72,wild ? 32 : 23,self)){
      s.volley = now+249
      s.attack = now+85
      return true
    }
    s.volley = now+25
  }
  const knife = wild && slot>=2
  if (range>(knife ? 43 : slot===1 ? 92 : 162)) {
    if (!wild && range>215) return false
    const angle = facing(self,target)
    const lateral = range>88 && slot!==0 ? sign*Math.min(57,range*.34) : 0
    t.move(point(target,angle+Math.PI/2,lateral),wild ? 167 : 147)
  } else if (now>=s.attack && !s.flight) {
    if (knife) {
      self.dir = facing(self,target)
      t.fx('raidSlash',self,target,13,0,'cut')
      s.attack = now+(t.strike(target,'act' in target ? 30 : 13) ? 55 : 78)
    } else shoot(t,s,target)
  } else self.dir = facing(self,target)
  return true
}
