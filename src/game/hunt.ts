import { TYPES, isSupport, machine } from './content'
import { nearbySnare } from './ambush'
import type { Infantry } from './army'
import type { Basin } from './basin'
import { clamp, dist2, facing, type Vec } from './model'
import { maxHealth } from './vitals'
import type { WarActor, WarTarget, WarTurn } from './war'

// One call picks the quarry. One wolf engages the nearest enemy while
// the rest make a crescent around the quarry. A call belongs to these wolves
// and dies out with the pack, even when another company visits the same den.
type Call = { at: number; alpha: WarActor; quarry: WarTarget; bearing: number }
type Jump = { landing: Vec; launch: number; flight: number; rear?:boolean }
type Grip = { prey: WarTarget; hp: number; angle: number; until: number; drive?:boolean }
type Hunt = {
  seen: number
  ready: number
  biteAt: number
  hurt: boolean
  trail?: Vec & { prey: WarTarget }
  jump?: Jump
  grip?: Grip
  back?: Vec
}
export const hunts = new WeakMap<object, Hunt>()
export const calls = new WeakMap<WarActor, Call>()
export const tugged = new WeakMap<WarTarget, number>()
const point = (p: Vec, a: number, r: number) => ({ x: p.x + Math.cos(a)*r, y: p.y + Math.sin(a)*r })
const maxHp = (v: WarTarget) => 'max' in v ? v.max : v.kind ? TYPES[v.kind].hp : maxHealth(v)
const flank = [0, 1.14, -1.14, 2.34, -2.34]

// A live, locked shield defines the front for a rider or a passing wing.
// Use its actual position. A gap, a dead soldier or a separate command
// must not lure the company into a flanking manoeuvre.
export function pinnedBy(b:Basin,ally:Infantry,prey:Vec){
  let shield:Infantry|undefined,best=145**2
  const roster=b.units(0)
  for(const cue of b.journey!.stand.cues){
    if(cue.kind!=='lock' || cue.ally!==0 || cue.source<0)continue
    const u=roster[cue.source]
    if(!u?.hp || u.stun>0 || u.group!==ally.group || u.duty || u.guard ||
       dist2(u,ally)>315**2 || dist2(u,prey)>=best)continue
    const x=prey.x-u.x,y=prey.y-u.y
    const depth=x*Math.cos(u.dir)+y*Math.sin(u.dir)
    if(depth<4 || Math.abs(y*Math.cos(u.dir)-x*Math.sin(u.dir))>66)continue
    best=dist2(u,prey)
    shield=u
  }
  return shield
}

function alone(t: WarTurn, v: WarTarget) {
  return !t.targets.some(other => other !== v && other.hp &&
    ('side' in other ? other.side : -1) === ('side' in v ? v.side : -1) && dist2(other,v) < 64**2)
}

function rally(t: WarTurn, first: WarTarget) {
  const {self, now} = t
  const heard = calls.get(self)
  if (heard && now-heard.at < 220) return heard
  for (const other of t.pack) {
    const echo = calls.get(other)
    if (echo && now-echo.at < 220) {
      calls.set(self,echo)
      return echo
    }
  }
  // Wounded or unescorted stragglers tempt the flanking pair. Only do
  // the isolation search once per howl, not for every frame of pursuit.
  let quarry = first, best = Infinity
  for (const v of t.targets) {
    const soft = 'formation' in v && (isSupport(v.kind) || TYPES[v.kind].attack==='heal')
    let score = (50 + Math.sqrt(dist2(self,v))) * (soft ? .55 : 1) * (.5 + v.hp/maxHp(v))
    if (score >= best) continue
    if (!alone(t,v)) score *= 2.5
    if (score < best) { best = score; quarry = v }
  }
  const call = { at: now, alpha:self, quarry, bearing: facing(quarry,self) }
  calls.set(self,call)
  self.dir = facing(self,quarry)
  t.fx('wolfHowl',self,quarry,38,1,'guard')
  return call
}

function retreat(t: WarTurn, state: Hunt, from: Vec, ticks: number) {
  const away = facing(from,t.self) + (t.slot%2 ? .52 : -.52)
  state.back = point(t.self,away,ticks>30 ? 134 : 78)
  state.ready = t.now+ticks
  state.jump = state.grip = undefined
}

function pounce(t: WarTurn, state: Hunt, jump: Jump) {
  const { self,now } = t
  const age = now-jump.launch
  if (age<0) { self.dir = facing(self,jump.landing); return }
  if (!age) t.fx('wolfLeap',self,jump.landing,jump.flight,1,'cut')
  if (age<jump.flight) {
    // The wolf has already committed. Never steer toward a dodging victim.
    const d = Math.sqrt(dist2(self,jump.landing))
    t.move(jump.landing,Math.min(875,d*60/(jump.flight-age)))
    return
  }
  // A soldier stepping into the landing can take the bite instead.
  const v = t.target
  if (!v || dist2(self,v)>40**2 || dist2(v,jump.landing)>47**2) {
    retreat(t,state,jump.landing,32)
    return
  }
  self.dir = facing(self,v)
  const isolated = alone(t,v)
  const damage = t.wild ? ('act' in v ? 43 : isolated ? 24 : 15) : isolated ? 41 : 27
  if (!t.strike(v,damage)) {
    retreat(t,state,v,38)
    return
  }
  t.fx('wolfFangs',v,self,15)
  retreat(t,state,v,23)
  if ('formation' in v) v.slowedUntil = Math.max(v.slowedUntil??0,now+56)
  // A second jaw can bite but can't pull the same victim the other way.
  const wall=jump.rear && 'formation' in self ? pinnedBy(t.b,self,v) : undefined
  const drive=!!wall && Math.cos(facing(v,self)-wall.dir)>.45 && !('act' in v)
  if ((!isolated && !drive) || !v.hp || (tugged.get(v)??0)>now || ('formation' in v && (TYPES[v.kind].major || machine(v.kind))) ||
      ('max' in v && (v.max>=500 || v.kind==='colossus'))) return
  tugged.set(v,now+26)
  if(drive){
    // A wolf behind a packed rank drives its victim onto the pikes.
    // Even an escorted soldier can be pinned. Striking the wolf frees it.
    const angle=facing(v,wall)
    state.grip={prey:v,hp:self.hp,angle,until:now+20,drive:true}
    t.fx('wolfDrag',v,point(v,angle,clamp(Math.sqrt(dist2(v,wall))-19,0,80)),20,1,'follow')
    return
  }
  const snare = nearbySnare(t,v,82)
  const angle = facing(v,snare ?? self)
  const ticks = snare ? Math.min(16,2*Math.ceil(Math.sqrt(dist2(snare,v))/8)) : 16
  state.grip = {prey:v,hp:self.hp,angle,until:now+ticks}
  t.fx('wolfDrag',v,point(v,angle,4*ticks),ticks,1,'follow')
}

export function hunt(t: WarTurn): boolean {
  const { self,life,now,slot,target } = t
  let state = hunts.get(life)
  if (!state) {
    state = {seen:now,ready:now,biteAt:now,hurt:false}
    hunts.set(life,state)
    calls.delete(self)
  }
  // Interrupts, a recall or assuming control of a rider break its leap.
  if (now-state.seen>4) {
    state.jump = state.grip = state.back = undefined
    state.trail = undefined
    state.ready = now
  }
  state.seen = now
  if (state.jump) {
    pounce(t,state,state.jump)
    return true
  }
  if (state.grip) {
    const {prey,angle,hp,until,drive} = state.grip
    const wall=drive && 'formation' in self ? pinnedBy(t.b,self,prey) : undefined
    // Drag, never stun. A dash, rescue by an escort or striking the
    // wolf releases the bite even in the middle of the pull.
    if (now<until && self.hp>=hp && prey.hp && dist2(self,prey)<42**2 &&
        !('act' in prey && prey.invuln>0) && t.targets.includes(prey) && (drive?wall:alone(t,prey))) {
      const step=wall?clamp(Math.sqrt(dist2(prey,wall))-19,0,8):8
      t.shift(prey,point(prey,angle,step))
      t.move(point(prey,angle,drive?-18:21),275)
      self.dir = facing(self,prey)
      return true
    }
    state.grip = undefined
  }
  if (!target) { state.trail = undefined; return false }
  if (!state.hurt && self.hp < maxHp(self)*.4) {
    state.hurt = true
    retreat(t,state,target,44)
  }
  if (now<state.ready && state.back) {
    t.move(state.back,256)
    return true
  }
  const call = rally(t,target)
  const wall='formation' in self ? pinnedBy(t.b,self,target) : undefined
  const prey = !wall && slot && t.targets.includes(call.quarry) ? call.quarry : target
  const age = now-call.at
  const d = Math.sqrt(dist2(self,prey))
  const previous=state.trail
  state.trail={prey,x:prey.x,y:prey.y}
  const angle = facing(prey,self)
  if(wall && Math.cos(angle-wall.dir)<.77){
    const across=Math.sin(angle-wall.dir)
    const side=Math.abs(across)<.08 ? slot%2?1:-1 : Math.sign(across)
    t.move(point(prey,angle-side*.79,88),390)
    return true
  }
  if (!wall && age < 25 && self===call.alpha) { self.dir = facing(self,prey); return true }
  if (age>=(wall?18:30+slot*13) && d<142 && now>=state.biteAt) {
    // The flankers lead runners, the front wolf aims for their heels.
    // A turn after the crouch breaks the prediction.
    const dx = previous?.prey===prey ? prey.x-previous.x : 0
    const dy = previous?.prey===prey ? prey.y-previous.y : 0
    const lead = Math.min(slot===0 ? 5 : slot%2 ? 14 : 11,82/Math.max(1,Math.hypot(dx,dy)))
    const mark = {x:prey.x+dx*lead,y:prey.y+dy*lead}
    const reach = clamp(Math.sqrt(dist2(self,mark))-12,0,180)
    const landing = point(self,facing(self,mark),reach)
    const launch = now + 20, flight = 2*clamp(Math.ceil(reach/27),4,7)
    state.biteAt = now+82
    state.jump = {landing,launch,flight,rear:!!wall}
    self.dir = facing(self,prey)
    t.fx('wolfCrouch',self,landing,20,1,'lift')
    return true
  }
  // Run the rim rather than crossing through the prey to reach the
  // opposite side. A moving target keeps the two flanks in motion.
  const turn = (wall?wall.dir:call.bearing+flank[slot])-angle
  const sweep = clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-.71,.71)
  t.move(point(prey,angle+sweep,slot ? 105 : 76),slot ? 277 : 245)
  return true
}
