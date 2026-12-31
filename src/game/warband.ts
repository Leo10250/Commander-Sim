import { TYPES } from './content'
import { nearbySnare } from './ambush'
import { clamp, dist2, facing, type Vec } from './model'
import type { WarActor, WarTarget, WarTurn } from './war'

// The drum is a real member of the company. Breaking its rhythm before
// the third beat costs the line its charge. Giants use a club as the drum.
const beats = 54
type Call = { leader: WarActor; start: number; serial?: number; broken?: boolean }
type Action =
  | { kind: 'wind'; call: Call; to: Vec }
  | { kind: 'rush'; to: Vec; until: number }
  | { kind: 'hook'; victim: WarActor; until: number }
  | { kind: 'throw'; victim: WarActor; start: number; from: Vec; to: Vec; hit: Set<WarTarget> }
  | { kind: 'recover'; until: number }
type State = { last: number; hookAt: number; call?: Call; action?: Action }
export const orders = new WeakMap<WarActor, {call: Call; serial?: number}>()
export const bands = new WeakMap<object, State>()
export const airborne = new WeakMap<WarActor,number>()
const point = ({ x, y }: Vec) => ({ x, y })
const along = (v: Vec, a: number, d: number) => ({ x:v.x+d*Math.cos(a), y:v.y+d*Math.sin(a) })

function order(a: WarActor) {
  const issued=orders.get(a)
  return issued && ('id' in a || issued.serial===a.serial) ? issued.call : undefined
}

function canThrow(t: WarTurn, v: WarTarget): v is WarActor {
  if ('act' in v || (airborne.get(v) ?? 0)>t.now || t.b.fight.locked(v)) return false
  if ('id' in v) return ['wolf','invader','raider','guard','zombie','caller'].includes(v.kind)
  return v.side===(t.wild?0:1) && !TYPES[v.kind].major && !TYPES[v.kind].air &&
    !['giant','beast','behemoth','ram','catapult','artillery','frostColossus'].includes(v.kind)
}

function braced(t: WarTurn,v: WarTarget) {
  return 'formation' in v && (v.kind==='pike'||v.kind==='shield') && v.stun<=0 &&
    Math.cos(facing(v,t.self)-v.dir)>.15
}

function rally(t: WarTurn) {
  const { self, pack, wild, target, now } = t
  if (!target || dist2(self,target)>295**2) return
  if (wild ? t.slot!==4 : 'slot' in self && pack.some(a=>'slot' in a && a.slot<self.slot)) return
  if (pack.some(a=>now-(order(a)?.start ?? -999)<260)) return
  const call: Call = { leader:self, start:now, serial:'serial' in self?self.serial:undefined }
  for (const a of pack) if (a.kind!=='chief') orders.set(a,{call,serial:'serial' in a?a.serial:undefined})
  self.dir=facing(self,target)
  t.fx('orcDrum',self,target,beats,0,'lift')
}

function recoil(t: WarTurn,s: State) {
  s.action={kind:'recover',until:t.now+34}
  t.fx('orcBrace',t.self,t.self,24,0,'recoil')
}

// The landing scatters nearby soldiers. A body flying through the ranks
// can hit someone once, regardless of how many steps it overlaps them.
function crash(t: WarTurn, s: State, at: Vec, hit: Set<WarTarget>) {
  const radius=t.self.kind==='invader'?48:68
  t.fx('orcBreak',at,at,24,radius,'follow')
  for (const v of t.targets) {
    if (hit.has(v) || !v.hp || dist2(v,at)>radius**2) continue
    if (t.strike(v,t.wild?12:19) && v.hp && canThrow(t,v) && !braced(t,v))
      t.shift(v,along(v,facing(at,v),26))
  }
  s.action={kind:'recover',until:t.now+22}
}

function contact(t: WarTurn,s: State,v: WarTarget) {
  const { self }=t
  const angle=facing(self,v)
  const bearing=self.dir
  if (braced(t,v)) {
    t.strike(v,6)
    return recoil(t,s)
  }
  if (!t.strike(v,'act' in v?42:t.wild?18:29)) return recoil(t,s)
  if (!v.hp || !canThrow(t,v)) {
    if (v.hp && 'act' in v) t.shift(v,along(v,angle,25))
    return crash(t,s,v,new Set([v]))
  }

  // A chief deliberately hurls the front rank at the next soldier. Rushers
  // keep their momentum along the original lane.
  const behind=t.self.kind==='chief' && t.targets.find(u=>u!==v && dist2(u,v)<144**2 &&
    dist2(u,v)>38**2 && Math.cos(facing(v,u)-angle)>.2)
  const snare=nearbySnare(t,v,156,true)
  const to=snare ? point(snare) : behind ? point(behind) : along(v,bearing,114)
  const from=point(v)
  airborne.set(v,t.now+22)
  s.action={kind:'throw',start:t.now,victim:v,from,to,hit:new Set([v])}
  t.fx('orcToss',from,to,20,'id' in v?-2-v.id:v.slot,'cut')
}

function action(t: WarTurn, s: State, a: Action) {
  const {self,now,targets}=t
  if (a.kind==='recover') {
    if (now>=a.until) s.action=undefined
  } else if (a.kind==='throw') {
    const v=a.victim, f=clamp((now-a.start)/20,0,1)
    if (!v.hp || !targets.includes(v)) {
      s.action=undefined
      return
    }
    const to={x:a.from.x+(a.to.x-a.from.x)*f,y:a.from.y+(a.to.y-a.from.y)*f}
    t.shift(v,to)
    if (f>=1 || dist2(v,to)>28**2) return crash(t,s,v,a.hit)
    for (const other of targets) if (other.hp && !a.hit.has(other) && dist2(other,v)<29**2) {
      a.hit.add(other)
      if (t.strike(other,t.wild?13:18) && other.hp && canThrow(t,other) && !braced(t,other))
        t.shift(other,along(other,facing(v,other),24))
    }
  } else if (a.kind==='hook') {
    if (now<a.until) return
    const v=a.victim
    if (!targets.includes(v) || dist2(v,self)>75**2 || !canThrow(t,v)) return recoil(t,s)
    self.dir=facing(self,v)
    contact(t,s,v)
  } else if (a.kind==='wind') {
    const {leader,start,serial}=a.call
    if (!leader.hp || ('id' in leader ? !t.pack.includes(leader)||!t.b.wild.free(leader) : leader.serial!==serial || leader.stun>0))
      a.call.broken=true
    if (a.call.broken) return recoil(t,s)
    if (now<start+beats) return
    const ticks=Math.max(6,Math.ceil(Math.sqrt(dist2(self,a.to))/11))
    s.action={kind:'rush',to:a.to,until:now+ticks}
    t.fx('orcRush',self,a.to,ticks,0,'sprint')
  } else {
    // Do not home in on a player who dodged once the lane was committed.
    const victim=targets.find(v=>v.hp && dist2(self,v)<35**2 &&
      ('act' in v || (airborne.get(v) ?? 0)<=now) &&
      Math.cos(facing(self,v)-self.dir) > -.1)
    if (victim) contact(t,s,victim)
    else if (now>=a.until || dist2(self,a.to)<8**2) recoil(t,s)
    else t.move(a.to,660)
  }
}

export function breach(t: WarTurn): boolean {
  const {life,self,now,target}=t
  let s=bands.get(life)
  if (!s) {
    s={last:now,hookAt:now+90}
    bands.set(life,s)
  }
  // A stun or a return order abandons the previous commitment.
  if (now-s.last>4) s.action=undefined
  s.last=now
  if (s.action) {
    action(t,s,s.action)
    return true
  }
  if (self.kind==='chief') {
    // Keep the chief's opening maul and its two delayed aftershocks.
    if (now<s.hookAt) return false
    const v=t.targets.find(u=>dist2(self,u)<58**2 && canThrow(t,u))
    if (!v || !canThrow(t,v)) return false
    s.hookAt=now+225
    self.dir=facing(self,v)
    s.action={kind:'hook',victim:v,until:now+24}
    t.fx('orcHook',self,v,24,0,'lift')
    return true
  }
  rally(t)
  const call=order(self)
  if (!call || call===s.call || now-call.start>10) return false
  s.call=call
  if (!target) return false
  // Keep the drummer behind the line unless the company has fallen.
  if (t.wild && self===call.leader && t.pack.some(a=>a!==self && a.kind==='invader')) {
    s.action={kind:'recover',until:call.start+beats+12}
    return true
  }
  self.dir=facing(self,target)
  const to=along(self,self.dir,clamp(Math.sqrt(dist2(self,target))+45,85,285))
  s.action={kind:'wind',call,to}
  t.fx('orcLine',self,to,call.start+beats-now,0,'guard')
  return true
}
