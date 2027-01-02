import type { Infantry } from './army'
import type { Basin } from './basin'
import { machine, ranged, TYPES, type Mob, type Structure } from './content'
import type { SkyCue } from './dragonFlight'
import { pinnedBy } from './hunt'
import { FIELD, clamp, dist2, facing, type Fighter, type Vec } from './model'
import { ground } from './raids'

type Wing = Mob | Infantry
type Target = Wing | Fighter | Structure
type Pass = { cue:SkyCue; prey?:Wing; serial?:number; hit:Set<object>; post?:Structure }
type Flight = {
  slot:number; serial?:number; group?:number
  last:number; ready?:number; turn:number
  strain:number; struck:number; grounded:number; pass?:Pass
}

export const flights=new WeakMap<Wing,Flight>()
const tip=(p:Vec,angle:number,r:number)=>({
  x:clamp(p.x+r*Math.cos(angle),40,FIELD.width-40),
  y:clamp(p.y+r*Math.sin(angle),40,FIELD.height-40)
})
const point=({x,y}:Vec)=>({x,y})
const lerp=(c:SkyCue,t:number)=>({x:c.x+(c.tx-c.x)*t,y:c.y+(c.ty-c.y)*t})

function memory(u:Wing,slot:number) {
  const serial='serial' in u ? u.serial : undefined
  let f=flights.get(u)
  if (!f || f.serial!==serial) {
    f={slot,serial,last:-30,turn:0,strain:0,struck:0,grounded:0}
    flights.set(u,f)
  }
  return f
}

// Keep the complementary roles even when the first pair emerges into a
// company with an odd number of soldiers, or the roster has gaps.
export function imprint(u:Infantry,slot:number) {
  memory(u,slot).slot=slot
}

function fly(u:Wing,p:Vec,speed:number) {
  const d=Math.sqrt(dist2(u,p))
  if (d<.1)return
  u.dir=facing(u,p)
  const k=Math.min(1,speed/(30*d))
  if ('formation' in u) {
    u.vx=(p.x-u.x)*k*30
    u.vy=(p.y-u.y)*k*30
    u.moving=true
  } else {
    u.x+=(p.x-u.x)*k
    u.y+=(p.y-u.y)*k
  }
}

// Heavy strikes fold a wing. Archers can bring a dragon down from the
// safety of the back rank, but the big opening belongs to a close fighter.
export function wingHit(b:Basin,m:Mob,amount:number,interrupt:boolean,hero:boolean,shooter?:Infantry) {
  const sky=b.journey!.sky, f=memory(m,m.id%5), now=b.game.tick
  if (now<f.grounded) amount*=hero ? 1.85 : 1.25
  if (amount>=m.hp) {
    sky.cancel(m)
    f.pass=undefined
    return amount
  }
  if (amount<=0 || now<f.grounded+30 && f.grounded) return amount
  if (now-f.struck>100)f.strain=0
  f.struck=now
  f.strain+=amount*(shooter && ranged(shooter.kind) ? 2.8 : 1)
  if (interrupt || f.strain>=Math.min(205,m.max*.2)) {
    sky.cancel(m)
    f.pass=undefined
    f.strain=0
    f.grounded=now+118
    f.ready=f.grounded+38
    const at=ground(b,point(m))
    m.x=at.x
    m.y=at.y
    sky.emit('stagger',m,m,m,0,118,0,78)
  }
  return amount
}

function light(v:Target):v is Wing {
  if ('id' in v)return !v.divinity && !v.hardware && !v.citadel && v.undead?.role!=='anchor' &&
    (v.kind==='wolf'||v.kind==='raider'||v.kind==='zombie'||v.kind==='guard'||v.kind==='invader')
  if (!('formation' in v))return false
  return !machine(v.kind) && !TYPES[v.kind].air && !TYPES[v.kind].major &&
    v.kind!=='giant' && v.kind!=='frostColossus' && v.kind!=='beast'
}

function scatter(b:Basin,d:Wing,p:Vec,r:number) {
  const sky=b.journey!.sky
  const push=(v:Target)=>{
    if (v.hp && light(v) && !sky.held(v) && !b.fight.locked(v))
      sky.carry(v,tip(v,facing(p,v),31))
  }
  const friendly='formation' in d
  b.game.army.nearby(p,r,push,friendly?1:undefined)
  if (friendly)for(const m of b.targets.at(p,r,b.creatures))if(dist2(p,m)<=r*r)push(m)
}

function pass(b:Basin,d:Wing,f:Flight,a:Pass,queen:boolean) {
  const {cue:c,prey,hit,post}=a
  const sky=b.journey!.sky, ally='formation' in d, now=b.game.tick
  const age=now-c.at-c.wind
  const end={x:c.tx,y:c.ty}
  if (age<0) {
    if(ally && c.kind==='strafe' && dist2(d,c)>2)fly(d,c,1050)
    else d.dir=facing(c,end)
    return
  }
  const t=Math.min(1,age/c.live)
  if (c.kind==='sweep') {
    // The head swings, not the feet. A lone swordsman can roll behind her.
    const angle=facing(c,end)+(t-.5)*2*Math.PI/3
    d.dir=angle
    for(let r=41;r<c.radius;r+=58)sky.burn(d,tip(d,angle,r),40,79,false,hit)
  } else {
    const p=lerp(c,t)
    fly(d,p,1350)
    if (c.kind==='strafe') {
      sky.burn(d,p,c.radius,ally?44:51,ally,hit)
      // Leave a broken line of real, short-lived embers. A soldier can
      // still walk through a gap or dash across it after the pass.
      if(age%12===4)b.fight.warn('fire',ally?0:-1,p,p,29,.92,4)
    } else if(c.kind==='snatch' && prey) {
      if(!prey.hp || ('serial' in prey && prey.serial!==a.serial) || dist2(p,prey)>44**2) {
        sky.cancel(d,'snatch')
        f.pass=undefined
        return
      }
      sky.carry(prey,p)
    }
  }
  if (age<c.live)return
  f.pass=undefined
  if(post?.hp && dist2(post,end)<90**2)b.land.hit(post,38,ally?d.side:-1,d)
  if(c.kind==='strafe'||c.kind==='sweep')return
  if (c.kind==='fall' && prey?.hp && (!('serial' in prey)||a.serial===prey.serial) &&
      dist2(prey,end)<50**2 && !sky.held(prey) && !b.fight.locked(prey)) {
    const away=ground(b,tip(prey,facing(c,end),156))
    a.cue=sky.emit('snatch',d,prey,away,0,48,0,40,prey)
    f.pass=a
    return
  }
  const at=c.kind==='snatch' && prey ? prey : end
  const radius=queen?114:c.kind==='snatch'?72:64
  sky.emit('slam',d,at,at,0,18,13,radius)
  sky.burn(d,at,radius,queen?76:ally?60:44,ally,hit)
  scatter(b,d,at,radius)
  if(queen && !ally) b.wild.frontier.impact(b,d,{...c,kind:'dive'})
  // After she crashes down the matriarch must plant her feet before
  // rising. This is the opening between the falling stars.
  if(queen)f.grounded=now+86
}

function attack(b:Basin,d:Wing,f:Flight,target:Target,queen:boolean) {
  const sky=b.journey!.sky, ally='formation' in d, now=b.game.tick
  const angle=facing(d,target), cycle=f.turn++
  const post='site' in target?target:undefined
  const hit=new Set<object>()
  d.dir=angle
  if (queen && cycle%2) {
    f.pass={cue:sky.emit('sweep',d,d,tip(d,angle,275),51,57,16,275),hit}
  } else if (queen || (cycle+f.slot)%2 && light(target)) {
    const prey=!queen && light(target)?target:undefined
    const serial=prey && 'serial' in prey ? prey.serial : undefined
    f.pass={cue:sky.emit('fall',d,d,target,queen?48:34,26,0,queen?114:53),prey,serial,hit,post}
  } else {
    // Commit to a straight pass. The other wing approaches across this
    // line and sees where the first run actually drove the prey.
    const wall=ally && !post && !('id' in target && (target.kind==='drake'||target.kind==='saucer'))
      ? pinnedBy(b,d,target) : undefined
    // Bank to the near end of the pinned rank and rake it sideways.
    // The line is announced in advance, so breaking away still works.
    const across=wall ? wall.dir+(Math.sin(facing(target,d)-wall.dir)>0?1:-1)*Math.PI/2 : 0
    const start=wall?tip(target,across,132):d
    const end=wall?tip(target,across,-132):tip(target,angle,post?43:117)
    const live=2*clamp(Math.ceil(Math.sqrt(dist2(start,end))/23),14,24)
    f.pass={cue:sky.emit('strafe',d,start,end,wall?32:ally?26:40,live,16,43),hit,post}
  }
  f.ready=now+(queen?196:ally?174:204)
}

function hunt(b:Basin,d:Wing,f:Flight,home:Vec,reach:number,queen=false,preferred?:Target) {
  const allied='formation' in d, now=b.game.tick, sky=b.journey!.sky
  if(now-f.last>4 && f.pass) {
    sky.cancel(d)
    f.pass=undefined
  }
  f.last=now
  if(now<f.grounded)return true
  if(f.grounded===now) {
    sky.emit('gust',d,d,d,0,26,8,107)
    scatter(b,d,d,107)
  }
  if(f.pass) {
    pass(b,d,f,f.pass,queen)
    return true
  }
  const claws=!queen && !!((f.turn+f.slot)%2)
  let best=Infinity, target:Target|undefined
  const consider=(v:Target)=>{
    if (!v.hp || dist2(v,home)>reach**2 || ('formation' in v && TYPES[v.kind].air)) return
    const weight=claws && light(v) && !sky.held(v) && !b.fight.locked(v)
      ? 'formation' in v && ranged(v.kind) ? .14 : .38 : 1
    const score=(dist2(d,v)+62**2)*weight
    if (score<best) {best=score;target=v}
  }
  if (preferred) consider(preferred)
  else if (allied) {
    consider(b.game.heroes[1])
    b.game.army.nearby(d,335,consider,1)
    for(const m of b.targets.at(d,335,b.creatures))if(dist2(d,m)<=335**2)consider(m)
  } else {
    for(const h of b.game.fighters)consider(h)
    b.game.army.nearby(home,reach,consider)
    for(const m of b.creatures)if(m.undead)consider(m)
  }
  if (!target) {
    f.ready=undefined
    return false
  }
  // Let nearby shields lock before the first recruited wing commits.
  f.ready??=now+(allied && !f.slot && b.units(0).some(u=>u.hp && u.group===d.group &&
    (u.kind==='shield'||u.kind==='knight'||u.kind==='armored'||u.kind==='drakeGuard') &&
    dist2(u,d)<260**2) ? 10 : Math.min(f.slot,3)*52)
  if(now>=f.ready && dist2(d,target)<=355**2)attack(b,d,f,target,queen)
  else {
    const side=f.slot%2?1:-1
    const angle=facing(target,d)+side*(now>=f.ready?.19:.88)
    const perch=tip(target,angle,queen?198:140)
    const dir=facing(home,perch)
    fly(d,dist2(home,perch)<(reach+55)**2 ? perch : tip(home,dir,reach+55),260)
  }
  return true
}

export function defendAerie(b:Basin,d:Mob,home:Vec & {kind:string},slot:number,reach:number) {
  return hunt(b,d,memory(d,slot),home,reach,!slot && home.kind==='caldera')
}

export function migration(b:Basin,d:Mob,mark?:Target) {
  const f=memory(d,d.id%2)
  if(!mark || dist2(mark,d)>400**2) {
    if(!f.pass && f.grounded<b.game.tick)return false
  }
  return hunt(b,d,f,d,400,false,mark)
}

export function flyWithCompany(b:Basin,d:Infantry,anchor:Vec,march:boolean,leaving:boolean,radius:number,preferred?:Target) {
  const f=memory(d,d.slot%2)
  if (leaving || f.group!==undefined && f.group!==d.group ||
      !march && dist2(d,anchor)>(radius+157)**2) {
    if(f.pass)b.journey!.sky.cancel(d)
    f.pass=undefined
    f.group=d.group
    f.ready=undefined
    return false
  }
  f.group=d.group
  return hunt(b,d,f,march ? d : anchor,radius,false,preferred)
}
