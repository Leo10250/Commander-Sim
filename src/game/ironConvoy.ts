import { atlas } from './atlas'
import { companyVictory } from './companies'
import { companyPriority } from './enemyCompanies'
import type { Basin } from './basin'
import { machine, TYPES } from './content'
import { linkRoad } from './kingsRoad'
import { CAMPS, dist2, facing, type Vec } from './model'
import { ground } from './raids'
import type { RivalSource, RivalView } from './rivalEconomy'
import { rivalStation } from './initiativeTypes'
import type { Infantry } from './army'
import { center, disband } from './squads'
import { stock } from './wealth'

export const RAID_RADIUS=150, HOLD_SECONDS=3
const speed=83, guardRadius=210
const xy=({x,y}:Vec)=>({x,y})
const distance=(a:Vec,b:Vec)=>Math.sqrt(dist2(a,b))
const length=(p:Vec[])=>p.reduce((sum,q,i)=>i?sum+distance(q,p[i-1]):0,0)

type Seizure={name:string;serial:number;slot:number;left:number;sent:number;assisted:boolean}
export type IronConvoy=Vec&{
  raider?:Seizure
  id:number;from:number;to:number;path:Vec[];leg:number;dir:number;iron:number
  guards:number;start:number;near:number;progress:number;known:boolean
  state:'moving'|'contested'|'captured'|'delivered'|'lost'
  at:number;eta:number;due:number;denied:number;reward?:number
  remaining:number;group:number;depart:number;heldTicks?:number;campLeg?:number
}
export type ConvoyReport={
  raider?:Seizure
  kind:'convoy';town:number;to:number;event:'sighted'|'captured'|'delivered'|'lost'
  iron:number;guards:number;denied:number;reward?:number
}
export const onRoad=(c:IronConvoy)=>c.state==='moving'||c.state==='contested'

// With the escort gone, even the fastest runner must reach the guard
// circle before the attackers secure the load.
export function canReachWagon(c:IronConvoy,units:Infantry[]){
  if(c.state!=='contested'||c.near)return true
  const seconds=(1-c.progress)*HOLD_SECONDS
  return units.some(u=>dist2(u,c)<(guardRadius+u.speed*2.1*seconds)**2)
}

// Follow the same surveyed roads and bridge detours as merchants. Stop
// at the nearest other friendly depot. The home market links to camp.
function route(b:Basin,from:number){
  const f=b.frontier!,towns=f.towns,market=towns.find(t=>t.site===1)!
  const costs=new Map([[from,0]]),paths=new Map([[from,[xy(towns[from])]]])
  const visited=new Set<number>()
  while(true){
    let next=-1,cost=Infinity
    for(const [id,d] of costs)if(!visited.has(id)&&d<cost){next=id;cost=d}
    if(next<0)break
    const town=towns[next],path=paths.get(next)!
    if(next!==from&&town.owner===1&&!town.orcs&&!b.journey!.unliving.occupied(town))
      return {to:next,path}
    visited.add(next)
    for(const [a,z] of f.view.roads){
      if(a!==next&&z!==next)continue
      const id=next===a?z:a
      if(visited.has(id))continue
      const line=linkRoad(next,id,b.journey!.walking.breaches)
      const d=cost+length(line)
      if(line.length<2||d>=(costs.get(id)??Infinity))continue
      costs.set(id,d)
      paths.set(id,[...path,...line.slice(1).map(xy)])
    }
  }
  const approach=paths.get(market.id)
  const road=atlas.trails.find(t=>dist2(t.points[0],CAMPS[1])<1&&dist2(t.points.at(-1)!,market)<1)
  if(approach&&road)return {to:-1,campLeg:approach.length,path:[...approach,...road.points.slice(0,-1).reverse().map(xy)]}
}

function report(b:Basin,c:IronConvoy,event:ConvoyReport['event']){
  b.journey!.report({kind:'convoy',event,town:c.from,to:c.to,iron:c.iron,
    guards:c.guards,denied:c.denied,reward:c.reward,raider:c.raider})
}

function escort(b:Basin,c:IronConvoy,reinforce:boolean,staged:boolean){
  const team=b.teams[1],squads=team.squads
  // Leave the third company free to invade. A road watch, an occupation
  // force and an existing escort all retain their original assignment.
  const group=!squads[0]?1:!squads[1]||squads[1].scout?2:0
  if(!group)return
  const priority=companyPriority(b,2)
  const ranks=b.units(1).filter(u=>u.hp>0&&!u.group&&!u.captive&&!u.recovering&&!u.duty&&
    !TYPES[u.kind].air&&!TYPES[u.kind].major&&!machine(u.kind)&&TYPES[u.kind].attack!=='heal'&&
    u.slot!==team.crew&&u.slot!==team.assetSlot&&!b.fight.locked(u)&&!rivalStation(b,u)&&
    (staged||!u.guard&&dist2(u,c)<(reinforce?4000:1500)**2))
    .sort((a,z)=>priority(a)-priority(z)||dist2(a,c)-dist2(z,c)).slice(0,reinforce?12:8)
  if(!ranks.length)return
  if(squads[group-1]?.scout)disband(b,1,group)
  for(const [i,u] of ranks.entries()){
    if(staged){
      const angle=c.dir+i*Math.PI*2/ranks.length
      Object.assign(u,ground(b,{x:c.x+74*Math.cos(angle),y:c.y+74*Math.sin(angle)}),{dir:c.dir})
    }
    u.group=group
    u.guard=false
    u.rotation=undefined
  }
  c.group=group
  c.guards=c.start=ranks.length
  c.near=ranks.filter(u=>dist2(u,c)<=guardRadius**2).length
  squads[group-1]={...xy(c),mission:'guard',site:-1,post:-1,convoy:c.id,center:center(ranks,c),
    start:c.start,left:c.start,state:'march',ordered:b.game.tick,changed:b.game.tick}
  if(staged)b.game.army.refreshRoster(b)
}

// Re-evaluate after a halt. A delayed load cannot equip a draft that
// will have already marched by the time the wagon reaches the depot.
function schedule(c:IronConvoy,v:RivalView,now:number){
  const wait=Math.max(0,c.depart-now)
  const travel=Math.ceil(c.remaining*10/speed)*6
  c.eta=Math.ceil((wait+travel)/60)
  c.due=v.next+Math.max(0,Math.ceil((now+wait+travel-v.next)/v.period))*v.period
}

function sight(b:Basin,c:IronConvoy,s:RivalSource,staged=false){
  c.known=true
  if(s.reported)return
  s.reported=true
  if(!staged)report(b,c,'sighted')
}

export function launchConvoy(b:Basin,v:RivalView,s:RivalSource,path:Vec[],to:number,staged=false){
  const now=b.game.tick,remaining=length(path)
  const eta=Math.ceil(remaining/speed)
  if(staged)v.next=now+(eta+12)*60
  const c:IronConvoy={
    ...xy(path[0]),id:now*32+s.town,from:s.town,to,path:path.map(xy),leg:1,dir:facing(path[0],path[1]),
    iron:s.iron,eta,remaining,due:v.next,at:now,state:'moving',known:false,progress:0,denied:0,
    group:0,start:0,guards:0,near:0,depart:now
  }
  escort(b,c,!!s.reinforce,staged)
  if(!staged&&c.near<c.start/2)c.depart+=(s.reinforce?20:8)*60
  schedule(c,v,now)
  if(staged||s.known)sight(b,c,s,staged)
  v.convoys!.push(c)
  s.dispatched=v.wave
  if(c.start)s.reinforce=false
  return c
}

// A second load cannot leave until the previous one is accounted for.
// A town may stop making iron while a paid-for shipment is still rolling.
export function dispatchIron(b:Basin,v:RivalView){
  if(!v.convoys||v.raidTrial&&!v.wave)return
  for(const s of v.sources){
    if(!s.iron||!s.secure||s.dispatched===v.wave||v.iron>=v.ironCap)continue
    if(v.convoys.some(c=>c.from===s.town&&onRoad(c)))continue
    const run=route(b,s.town)
    if(run){
      const c=launchConvoy(b,v,s,run.path,run.to)
      if('campLeg' in run)c.campLeg=run.campLeg
    }
  }
}

function seize(b:Basin,v:RivalView,c:IronConvoy){
  companyVictory(b,'convoy',c.from,c)
  const j=b.journey!
  c.state='captured'
  const r=v.raid
  if(r?.wagon===c.id){
    const units=b.units(0),q=b.teams[0].squads[r.group-1]
    const squad=r.ranks.map(s=>units[s.slot]).filter((u,i)=>u.hp&&u.group===r.group&&u.serial===r.ranks[i].serial)
    if(q?.ordered===r.ordered&&q.captain===r.slot&&squad.some(u=>u.slot===r.slot)&&
      squad.some(u=>dist2(u,c)<=RAID_RADIUS**2)){
      c.raider={name:r.name,slot:r.slot,serial:r.serial,left:squad.length,sent:r.sent,assisted:!!r.assisted}
      if(v.raidHistory){
        if(r.assisted)v.raidHistory.assists++
        else v.raidHistory.victories++
        v.raidHistory.iron+=c.iron
      }
    }
  }
  const source=v.sources.find(s=>s.town===c.from)!
  source.reinforce=true
  // Smelt the load into one usable shipment through the existing town
  // inventory. A full warehouse never consumes a second town's slot.
  const home=b.frontier!.towns.filter(t=>t.owner===0&&!t.orcs&&!j.unliving.occupied(t)&&
    stock(j.wealth!.stores[t.id],'steel')<9).sort((a,z)=>dist2(a,c)-dist2(z,c))[0]
  if(home){
    j.nations.deliver(home.id,'steel',c.from)
    c.reward=home.id
  }
}

function move(c:IronConvoy,step:number){
  while(step>0&&c.leg<c.path.length){
    const p=c.path[c.leg],d=distance(c,p)
    if(d>0)c.dir=facing(c,p)
    c.remaining-=Math.min(d,step)
    if(d>step){
      c.x+=(p.x-c.x)*step/d
      c.y+=(p.y-c.y)*step/d
      break
    }
    c.x=p.x;c.y=p.y
    step-=d
    c.leg++
  }
}

export function convoyPosition(c:IronConvoy,tick:number){
  const dt=tick%6
  if(!dt||c.state!=='moving'||tick<c.depart)return c
  const position={...c}
  move(position,speed*dt/60)
  return position
}

export function advanceConvoys(b:Basin,v:RivalView){
  const now=b.game.tick,hero=b.game.heroes[0],squads=b.teams[1].squads
  if(!v.convoys)return
  v.convoys=v.convoys.filter(c=>onRoad(c)||now<=Math.max(c.at+20*60,c.due+12*60))
  for(const c of v.convoys){
    if(!onRoad(c))continue
    const q=squads[c.group-1]
    const guarding=q?.convoy===c.id&&q.mission==='guard'
    const units=guarding?b.units(1).filter(u=>u.hp>0&&u.group===c.group&&!u.captive):[]
    c.guards=units.length
    c.near=units.filter(u=>dist2(u,c)<guardRadius**2).length
    // A captain's order alone cannot save the wagon. Only living responders
    // inside the escort ring can interrupt the three-second seizure.
    for(const r of v.initiative?.active??[]){
      if(!r.side||r.wagon!==c.id||r.phase==='return')continue
      const company=squads[r.group-1]
      if(company?.captain!==r.slot||company.ordered!==r.ordered||company.mission!=='guard')continue
      for(const {slot,serial} of r.ranks){
        const u=b.units(1)[slot]
        if(u.hp&&u.serial===serial&&u.group===r.group&&!u.captive&&!u.recovering&&dist2(u,c)<guardRadius**2){
          c.near++
          c.guards++
        }
      }
    }
    const held=hero.hp>0&&!hero.back&&dist2(c,hero)<=RAID_RADIUS**2||
      b.units(0).some(u=>u.hp>0&&!u.captive&&!u.recovering&&!u.duty&&!TYPES[u.kind].air&&dist2(c,u)<=RAID_RADIUS**2)
    if(!c.known){
      const source=v.sources.find(s=>s.town===c.from)!
      if(held||source.known||b.survey[0].live(c))sight(b,c,source)
    }
    const dest=b.frontier!.towns[c.to]
    if(dest&&(dest.owner!==1||dest.orcs||b.journey!.unliving.occupied(dest)))c.state='lost'
    else if(held){
      if(c.state!=='contested')c.at=now
      c.state='contested'
      c.heldTicks=c.near?0:(c.heldTicks??0)+6
      c.progress=Math.min(1,c.heldTicks/(60*HOLD_SECONDS))
      if(c.progress>=1)seize(b,v,c)
    }else{
      if(c.state!=='moving')c.at=now
      c.state='moving'
      c.progress=c.heldTicks=0
      if(now<c.depart&&c.near>=c.guards/2)c.depart=now
      if(now>=c.depart)move(c,speed/10)
      if(c.leg>=c.path.length){
        c.state='delivered'
        v.iron=Math.min(v.ironCap,v.iron+c.iron)
      }
    }
    if(!onRoad(c)){
      c.at=now
      if(guarding)disband(b,1,c.group)
      if(c.known)report(b,c,c.state as 'captured'|'delivered'|'lost')
    }else{
      schedule(c,v,now)
      if(guarding)Object.assign(q,xy(c))
    }
  }
}
