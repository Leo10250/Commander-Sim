import { TYPES, type Ability } from './content'
import { dist2, facing, STEP, type Vec } from './model'
import { servicePower } from './merit'
import { roleRadius, segment, steerTank } from './weapons'
import { aimedAttack, arcHits, arcPower, arcReach, attackSeconds, canEngage, contactEffects, contactPower,
  raider, shellFalloff, siegeAttack, targetWeight, windupSeconds } from './troopCombat'
import { bound } from './passCrossing'
import { onFloor } from './foundryMap'
import type { PassActor, PassBattle, PassCast, PassFoe, PassTroop } from './passBattle'

type Strike=(p:PassBattle,from:PassTroop,to:PassActor,power:number)=>void
const rank=(a:PassActor):a is PassTroop|PassFoe=>'kind' in a
const player=(a:PassActor)=>'slot' in a||'weapon' in a
const structure=(p:PassBattle,v:PassActor)=>v!==p.boss&&!rank(v)&&!('weapon' in v)
const point=({x,y}:Vec)=>({x,y})

export function soldierReach(p:PassBattle,u:PassTroop,v:PassActor){
  return TYPES[u.kind].reach+(v===p.boss?48:structure(p,v)?6:0)
}

// An order controls the pursuit leash. Any enemy in actual weapon reach
// remains a legal defensive shot, including a raider behind a held line.
export function soldierMark(p:PassBattle,u:PassTroop,targets:PassActor[],range:number,inReach=false){
  let mark:PassActor|undefined,best=Infinity
  const siege=siegeAttack(TYPES[u.kind].attack)
  for(const v of targets){
    if(!v.hp)continue
    const d=dist2(u,v)
    if(d>(inReach?soldierReach(p,u,v):range)**2)continue
    if(rank(v)&&!canEngage(u.kind,v))continue
    // Campaign guards are encounter actors, not the opposing player's
    // support line. Chasing an archer behind them strands the whole column
    // in a ballista lane. Use role priority for actual enemy infantry.
    const weight='slot' in v?targetWeight(u,v as PassTroop):'weapon' in v?.86:
      siege&&structure(p,v)?v===p.siege?.gate?.016:.06:1
    if(d*weight<=best){mark=v;best=d*weight}
  }
  return mark
}

export function soldierWard(p:PassBattle,u:PassTroop,allies:PassActor[]){
  if(u.kind!=='aegisDrone'&&u.kind!=='warder'||(p.tick/2+u.slot*13)%87)return
  const radius=u.kind==='warder'?59:86
  let count=0
  for(const a of allies){
    if(a===u||!a.hp||!rank(a)||a.struckAt===undefined||p.tick-a.struckAt>276||
      TYPES[a.kind].major||(a.coveredUntil??0)>p.tick||dist2(u,a)>radius**2)continue
    a.coveredUntil=p.tick+75
    if(++count===4)break
  }
}

function tracer(p:PassBattle,from:Vec,v:PassActor,attack:Ability){
  const ranged=attack==='arrow'||attack==='shot'
  p.effects.push({kind:ranged?'arrow':'slash',attack,...point(from),to:point(v),
    at:p.tick,until:p.tick+(ranged?12:14),radius:ranged?12:32,enemy:false,
    ...(ranged&&player(v)?{duel:true}:{})})
}

function direct(p:PassBattle,u:PassTroop,v:PassActor,enemies:PassActor[],power:number,hit:Strike){
  const spec=TYPES[u.kind]
  tracer(p,u,v,spec.attack)
  if(structure(p,v))return hit(p,u,v,spec.attack==='ram'?power*6:power)
  if(!rank(v))return hit(p,u,v,power)
  // Keep the pass damage scale for its garrisons, structures and captains.
  const base=power*contactPower(u,v)
  hit(p,u,v,base)
  contactEffects(u,v,p.tick)
  const reach=arcReach(u.kind)
  if(!reach)return
  let next:PassTroop|PassFoe|undefined,best=reach**2
  for(const a of enemies){
    if(a===v||!a.hp||!rank(a))continue
    const d=dist2(v,a)
    if(d>best||!arcHits(u,v,a))continue
    next=a;best=d
  }
  if(!next)return
  hit(p,u,next,base*arcPower(u.kind))
  if(spec.attack==='shot'||spec.attack==='arrow'||u.kind==='scout'||u.kind==='spellblade')
    tracer(p,v,next,'shot')
}

export function strikeSoldier(p:PassBattle,u:PassTroop,v:PassActor,enemies:PassActor[],hit:Strike){
  const spec=TYPES[u.kind],kind=spec.attack
  if(u.kind==='tank'){
    const pivot=steerTank(u.dir,facing(u,v),STEP)
    u.dir=pivot.dir
    if(pivot.turning)return
  }else u.dir=facing(u,v)
  if(u.cooldown)return
  // A repeatable local roll keeps staggered attacks without consuming the
  // world RNG. Round to the same 30 Hz cadence as the overworld maneuver.
  const roll=((u.slot+1)*.61803398875+p.tick*.41421356237)%1
  const horn=p.hero.skills?.buff?p.hero.skills.interval:1
  u.cooldown=2*Math.ceil(30*attackSeconds(u,p.tick,roll-Math.floor(roll),horn))
  u.swing=14
  if(raider(u.kind)&&player(v))u.retiring=108
  const power=spec.damage*servicePower(u)*(u.name?1.5:1)
  if(!aimedAttack(kind))return direct(p,u,v,enemies,power,hit)
  const radius=roleRadius(u.kind)
  const to=kind==='charge'||kind==='beam'?
    {x:u.x+Math.cos(u.dir)*(spec.reach+20),y:u.y+Math.sin(u.dir)*(spec.reach+20)}:point(v)
  if(kind==='charge'||kind==='dive'){
    if(p.foundry)onFloor(to)
    else bound(to)
  }
  u.cast={kind,...point(u),to,at:p.tick,impact:p.tick+Math.ceil(windupSeconds(kind)*30)*2,
    radius,power,...(p.companion?.rival?{duel:true}:{})}
  if(kind==='shell')p.effects.push({kind:'shell',attack:kind,...point(u),to,at:p.tick,until:u.cast.impact,radius,enemy:false})
}

export function castHits(q:PassCast,v:Vec){
  return q.kind==='beam'||q.kind==='charge'?
    segment(v,q,q.to,q.radius)||q.kind==='charge'&&dist2(v,q.to)<=q.radius**2:
    dist2(v,q.to)<=q.radius**2
}

// Recheck the actual occupants at impact. Only a projectile that was
// launched during this war can hit another player or their soldiers.
export function resolveSoldier(p:PassBattle,u:PassTroop,enemies:PassActor[],hit:Strike){
  const q=u.cast!
  if(!u.hp||u.stun&&q.kind!=='charge'){delete u.cast;return}
  if(p.tick<q.impact)return
  delete u.cast
  const shell=q.kind==='shell'
  p.effects.push({kind:'blast',attack:q.kind,...point(q.to),to:q.to,at:p.tick,until:p.tick+20,radius:q.radius,enemy:false})
  for(const a of enemies){
    if(!a.hp||player(a)&&(!q.duel||!p.companion?.rival)||!castHits(q,a))continue
    let amount=q.power
    if(shell&&structure(p,a))amount*=6
    else if(shell&&rank(a))amount*=shellFalloff(Math.sqrt(dist2(q.to,a)),q.radius)
    hit(p,u,a,amount)
  }
  if(!u.hp||!TYPES[u.kind].major)return
  const moving=q.kind==='charge'||q.kind==='dive'
  u.stun=Math.max(u.stun??0,Math.ceil((moving?.84:q.kind==='slam'?.58:.42)*60))
  if(moving){
    const d=Math.sqrt(dist2(q,q.to))
    const f=q.kind==='charge'?Math.max(0,1-19/Math.max(1,d)):1
    u.x=q.x+(q.to.x-q.x)*f
    u.y=q.y+(q.to.y-q.y)*f
    u.retiring=75
  }else if(q.kind==='beam')u.retiring=60
}
