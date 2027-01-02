import type { Infantry } from './army'
import type { Basin } from './basin'
import type { Dead } from './afterlife'
import { cityEnemy, cityRelation, independentCity } from './cityStates'
import { TYPES, type Mob, type Structure } from './content'
import type { FrontierTown } from './frontier'
import { kingdomOf } from './kingdomCombat'
import { contain } from './map'
import { dist2, facing, type Fighter, type Side, type Vec } from './model'
import { ground } from './raids'
import { contact } from './rampart'
import { publicDefenses } from './raidStrength'

type Opponent=Fighter|Infantry|Mob|Structure
export type CityRaid=Vec & {
  realm:Side; target:number; state:'march'|'fight'|'return'
  count:number; departed:number; arrived?:number
}
export type CityWatch={
  raids:CityRaid[]
  answered:Partial<Record<Side,number>>
  attacks:Record<number,{realm:Side;ready:number}>
  stepped?:number
  patrol?:{target:number;until:number;at?:number}
  retry?:number
}

const strength=(t:FrontierTown)=>t.city?.kind==='citadel'?12:8
const roster=(b:Basin,t:FrontierTown)=>b.cityGuards?.filter(m=>m.hp&&m.cityGuard===t.id)??[]
const inside=(m:Mob)=>m.cityRaid===undefined&&!m.cityPatrol
const spot=(m:Mob,v:Opponent)=>'site' in v?contact(v,m):v
const at=(v:Vec)=>({x:v.x,y:v.y})

// The two human armies share side zero. A declaration against one of
// their realms cannot be used to aim, chase or deal damage for the other.
export function hostileGuard(b:Basin,m:Mob,s:Side,captain=b.game.seatId){
  return !s&&!!m.hp&&m.cityGuard!==undefined&&cityEnemy(b,m.cityGuard,b.realms?captain:0)
}
export function cityHostiles(b:Basin,s:Side,captain=b.game.seatId):Mob[]{
  return s?[]:b.cityGuards?.filter(m=>hostileGuard(b,m,s,captain))??[]
}
export function hostileCreatures(b:Basin,s:Side,captain=b.game.seatId){
  if(s||!b.cityGuards?.length)return b.creatures
  const guards=cityHostiles(b,s,captain)
  return guards.length?b.creatures.concat(guards):b.creatures
}

export function cityGuardCount(b:Basin,t:FrontierTown){
  if(!independentCity(t))return 0
  return t.city.watch?roster(b,t).filter(inside).length:t.city.guards??strength(t)
}

function post(b:Basin,t:FrontierTown,slot:number){
  const angle=slot*Math.PI*2/strength(t),radius=116+slot%2*30
  return ground(b,{x:t.x+Math.cos(angle)*radius,y:t.y+Math.sin(angle)*radius})
}

function enlist(b:Basin,t:FrontierTown){
  const city=t.city!,n=cityGuardCount(b,t)
  city.watch={raids:[],answered:{},attacks:{}}
  for(let i=0;i<n;i++){
    const m=b.wild.cityGuard(t.id,t,city.kind==='citadel'?155:113)
    Object.assign(m,post(b,t,m.id%strength(t)))
    m.dir=facing(t,m)
  }
}

function owns(b:Basin,t:FrontierTown,id:Side){
  return t.owner===0&&(!b.realms||b.realms.owner(t)===id)
}

function opponents(b:Basin,id:Side){
  const row:Opponent[]=[],g=b.game
  for(const h of g.fighters)if(!h.side&&h.hp&&!h.back&&!h.away&&(!b.realms||g.ownerOf(h)===id))row.push(h)
  for(const u of b.units(0))if(u.hp&&!u.away&&!u.captive&&!u.recovering&&!TYPES[u.kind].air&&
    (!b.realms||u.captain===id))row.push(u)
  for(const u of b.journey?.unliving.view.allies??[])if(u.hp&&(!b.realms||u.undead.captain===id))row.push(u)
  for(const p of b.buildings)if(p.hp&&!p.vacant&&!p.owner&&(!b.realms||b.realms.buildingOwner(p)===id))row.push(p)
  return row
}

// Every raider was on the wall. Their place remains empty until that
// particular soldier walks home. Losing a party does not spawn another.
function sortie(b:Basin,t:FrontierTown,realm:Side,since:number,men:Mob[]){
  const v=t.city!.watch!,now=b.game.tick
  if(v.answered[realm]===since||now-since<20*60||v.raids.some(a=>a.realm===realm))return
  v.answered[realm]=since
  const home=men.filter(inside)
  const target=b.frontier!.towns.filter(p=>owns(b,p,realm)).sort((a,c)=>dist2(a,t)-dist2(c,t))[0]
  const demand=(t.city!.kind==='citadel'?4:3)+(target?publicDefenses(b,target):0)
  const count=Math.min(demand,home.length-2)
  if(count<2||count<demand*.6)return
  const dest=target??b.game.captain(realm)
  home.sort((a,c)=>dist2(a,dest)-dist2(c,dest))
  for(const m of home.slice(0,count))m.cityRaid=realm
  v.raids.push({...at(t),realm,target:target?.id??-1,state:'march',count,departed:now})
}

function withdraw(raid:CityRaid,men:Mob[]){
  if(raid.state==='return')return
  raid.state='return'
  for(const m of men)if(m.cityRaid===raid.realm)delete m.citySwing
}

// Called after the diplomatic record or ownership actually changes.
// Reconciliation with one realm never stands down the other front.
export function disbandWatch(b:Basin,t:FrontierTown){
  const city=t.city
  if(!city)return
  const men=roster(b,t)
  if(!independentCity(t)){
    for(const m of men)b.wild.retireRoamer(m)
    delete city.watch
    city.guards=0
    return
  }
  for(const raid of city.watch?.raids??[])if(!cityEnemy(b,t.id,raid.realm))withdraw(raid,men)
  for(const m of men)if(inside(m)&&!cityEnemy(b,t.id,city.watch?.attacks[m.id]?.realm??0))delete m.citySwing
  city.guards=cityGuardCount(b,t)
}

function march(b:Basin,m:Mob,to:Vec,speed:number){
  if(dist2(m,to)<6**2)return
  const step=b.navigation.roam(m,to),distance=Math.sqrt(dist2(m,step))
  if(distance<.5)return
  const f=Math.min(1,speed/10/distance)
  m.dir=facing(m,step)
  m.x+=(step.x-m.x)*f
  m.y+=(step.y-m.y)*f
  contain(m,b,-1)
}

function strike(b:Basin,m:Mob,v:Opponent,power:number){
  if('site' in v)b.land.hit(v,power,-1,m)
  else if('formation' in v)b.fight.hurt(v,power,m)
  else if('life' in v){
    if(b.game.hitHero(v,m,power+5,4)==='parry')b.wild.stagger(m)
  }else if(v.undead?.ally)b.journey!.unliving.damage(v as Dead,power,m)
  else b.wild.clash(v,power,m)
}

function act(b:Basin,t:FrontierTown,m:Mob,order:Vec,foes:Opponent[],returning=false){
  const v=t.city!.watch!,now=b.game.tick,copper=t.city!.kind==='citadel'
  if(!b.wild.free(m)||b.journey?.war.held(m)||b.journey?.sky.held(m)){
    delete m.citySwing
    return
  }
  const running=!inside(m),speed=(copper?78:91)+m.id%7
  const swing=m.citySwing
  let target:Opponent|undefined,best=(swing!==undefined?76:running?230:342)**2
  if(!returning)for(const other of foes){
    if(!other.hp||Math.abs(other.x-m.x)>500)continue
    const p=spot(m,other),d=dist2(p,m)
    if(d>=best||!running&&dist2(p,t)>395**2)continue
    if(swing!==undefined&&Math.cos(facing(m,p)-m.dir)<.18)continue
    if(b.fight.blocked(m,p,1,'site' in other?other:undefined))continue
    target=other
    best=d
  }
  if(swing!==undefined){
    if(now<swing)return
    delete m.citySwing
    if(target)strike(b,m,target,copper?17:14)
    return
  }
  if(!target){
    march(b,m,order,speed)
    return
  }
  const p=spot(m,target)
  if(best>54**2)march(b,m,p,speed)
  else if((v.attacks[m.id]?.ready??0)<=now){
    m.dir=facing(m,p)
    m.citySwing=now+24
    v.attacks[m.id]={realm:kingdomOf(b,target)??0,ready:now+90+m.id%12}
  }
}

function expedition(b:Basin,t:FrontierTown,raid:CityRaid,men:Mob[],foes:Opponent[]){
  const party=men.filter(m=>m.cityRaid===raid.realm)
  raid.count=party.length
  if(!party.length)return
  raid.x=party.reduce((sum,m)=>sum+m.x,0)/party.length
  raid.y=party.reduce((sum,m)=>sum+m.y,0)/party.length
  const town=b.frontier!.towns[raid.target],now=b.game.tick
  const goal=town??b.game.captain(raid.realm)
  if(!cityEnemy(b,t.id,raid.realm)||town&&!owns(b,town,raid.realm)||now-raid.departed>180*60||
    raid.arrived!==undefined&&now-raid.arrived>35*60)withdraw(raid,men)
  if(raid.state==='march'&&dist2(raid,goal)<240**2){
    raid.state='fight'
    raid.arrived=now
  }
  for(const [i,m] of party.entries()){
    const back=raid.state==='return'
    // Fan out around the square. A stopped party should still read as
    // individual soldiers, and the captain can ride between their posts.
    const angle=i*Math.PI*2/party.length
    const dest=back?post(b,t,m.id%strength(t)):raid.state==='fight'&&town?
      ground(b,{x:goal.x+Math.cos(angle)*84,y:goal.y+Math.sin(angle)*84}):goal
    act(b,t,m,dest,foes,back)
    if(back&&dist2(m,dest)<28**2){
      delete m.cityRaid
      raid.count--
    }
  }
}

// Neutral cities can clear a dangerous trading road without declaring
// war on either ruler. A patrol spends real guards and leaves no colony.
function patrol(b:Basin,t:FrontierTown,men:Mob[],hostiles:Mob[]){
  const v=t.city!.watch!,now=b.game.tick,f=b.frontier!,dead=b.journey!.unliving
  if(!v.patrol&&now>=(v.retry??65*60)&&!t.danger&&!v.raids.length&&men.length>=7&&
    !hostiles.some(m=>dist2(m,t)<400**2)){
    v.retry=now+75*60
    const target=f.towns.filter(q=>q.id>1&&q.owner===-1&&dist2(t,q)<2700**2&&
      (q.orcs||dead.occupied(q))).sort((a,c)=>dist2(a,t)-dist2(c,t))[0]
    if(target){
      v.patrol={target:target.id,until:now+70*60}
      for(const m of men.slice(3))m.cityPatrol=true
    }
  }
  const p=v.patrol
  if(!p)return
  const goal=f.towns[p.target],party=men.filter(m=>m.cityPatrol)
  if(!party.length){delete v.patrol;return}
  if(goal.owner!==-1||!goal.orcs&&!dead.occupied(goal)||v.raids.length||t.danger||
    hostiles.some(m=>dist2(m,t)<350**2))p.until=now
  if(now<p.until){
    if(!party.some(m=>dist2(m,goal)<145**2)||hostiles.some(m=>dist2(m,goal)<245**2)||
      f.horde?.guarded(goal.id)||b.wilderness[goal.wild]?.guards)delete p.at
    else if(now-(p.at??=now)>=6*60){
      if(goal.orcs)goal.orcs=false
      else dead.parish.dislodge(goal.id)
      goal.changed=now
      p.until=now
    }
  }
  for(const m of party){
    const back=now>=p.until
    act(b,t,m,back?t:goal,hostiles,back)
    if(back&&dist2(m,t)<145**2){delete m.cityPatrol;delete m.citySwing}
  }
}

export function advanceCityWatch(b:Basin,t:FrontierTown){
  const city=t.city
  if(!city||!independentCity(t))return
  if(!city.watch)enlist(b,t)
  const v=city.watch!,now=b.game.tick
  if(v.stepped===now)return
  v.stepped=now
  const men=roster(b,t),foes:Opponent[]=[],fronts:[Opponent[],Opponent[]]=[[],[]]
  for(const id of [0,1] as const){
    if(id&&!b.realms)continue
    const war=cityRelation(t,id)
    if(war?.state!=='war')continue
    fronts[id]=opponents(b,id)
    foes.push(...fronts[id])
    sortie(b,t,id,war.since,men)
  }
  if(b.journey?.unliving.expanding){
    // The city protects its own gate regardless of a human treaty.
    const hostiles=b.creatures.filter(m=>m.hp&&(m.undead||m.kind==='invader'||m.kind==='chief'||m.hybrid&&b.frontier?.horde?.destination(m)!==undefined))
    patrol(b,t,men,hostiles)
    foes.push(...hostiles)
  }
  for(const m of men)if(inside(m))act(b,t,m,post(b,t,m.id%strength(t)),foes)
  for(const raid of v.raids)expedition(b,t,raid,men,fronts[raid.realm])
  if(v.raids.some(r=>!r.count))v.raids=v.raids.filter(r=>r.count)
  city.guards=men.filter(inside).length
}
