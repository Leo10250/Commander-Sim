import { atlas } from './atlas'
import { mobileDead } from './afterlife'
import { holdsTown, ownsFighter } from './captainFront'
import { companyVictory } from './companies'
import { companyPriority } from './enemyCompanies'
import type { Basin } from './basin'
import { machine, TYPES } from './content'
import { linkRoad } from './kingsRoad'
import { CAMPS, dist2, facing, type Side, type Vec } from './model'
import { ground } from './raids'
import type { RivalSource, RivalView } from './rivalEconomy'
import { FORCED_MARCH, rivalStation } from './initiativeTypes'
import type { Infantry } from './army'
import { center, disband } from './squads'
import { stock, STORE_LIMIT } from './wealth'

export const RAID_RADIUS=150, HOLD_SECONDS=3
const speed=83, guardRadius=210
const xy=({x,y}:Vec)=>({x,y})
const distance=(a:Vec,b:Vec)=>Math.sqrt(dist2(a,b))
const length=(p:Vec[])=>p.reduce((sum,q,i)=>i?sum+distance(q,p[i-1]):0,0)

type Seizure={name:string;serial:number;slot:number;left:number;sent:number;assisted:boolean;owner?:Side}
type Spoils={reward?:number;blocked?:'town'|'full'}
export type IronConvoy=Vec&Spoils&{
  owner?:Side
  raider?:Seizure
  id:number;from:number;to:number;path:Vec[];leg:number;dir:number;iron:number
  guards:number;start:number;near:number;progress:number;known:boolean
  state:'moving'|'contested'|'captured'|'delivered'|'lost'
  at:number;eta:number;due:number;denied:number
  remaining:number;group:number;depart:number;heldTicks?:number;campLeg?:number
}
export type ConvoyReport=Spoils&{
  raider?:Seizure
  kind:'ironConvoy';town:number;to:number;event:'sighted'|'captured'|'delivered'|'lost'
  iron:number;guards:number;denied:number
}
export const onRoad=(c:IronConvoy)=>c.state==='moving'||c.state==='contested'

// With the escort gone, even the fastest runner must reach the guard
// circle before the attackers secure the load.
export function canReachWagon(c:IronConvoy,units:Infantry[]){
  if(c.state!=='contested'||c.near)return true
  const seconds=(1-c.progress)*HOLD_SECONDS
  return units.some(u=>dist2(u,c)<(guardRadius+u.speed*FORCED_MARCH*seconds)**2)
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
  const send=()=>b.journey!.report({kind:'ironConvoy',event,town:c.from,to:c.to,iron:c.iron,
    guards:c.guards,denied:c.denied,reward:c.reward,blocked:c.blocked,raider:c.raider})
  if(event==='captured')b.game.asCaptain(c.owner??0,send)
  else{
    send()
    if(b.realms)b.game.withPartner(send)
  }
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
  squads[group-1]={...xy(c),mission:'guard',site:-1,post:-1,ironConvoy:c.id,center:center(ranks,c),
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

// First contact secures the right to hold the cart while a real fighter
// remains on site. Distance breaks simultaneous arrivals independent of
// which player's campaign is currently advancing.
function holder(b:Basin,c:IronConvoy){
  const g=b.game
  let owner:Side|undefined,best=RAID_RADIUS**2
  function consider(p:Vec,seat:Side){
    const d=dist2(p,c)
    if(d>RAID_RADIUS**2)return
    if(seat===c.owner){owner=seat;best=-1}
    else if(d<best||d===best&&(owner===undefined||seat<owner)){owner=seat;best=d}
  }
  for(const h of [g.heroes[0],g.partner])if(h?.hp&&!h.back&&!h.away)consider(h,g.ownerOf(h))
  for(const u of b.units(0))if(u.hp>0&&!u.away&&!u.captive&&!u.recovering&&!u.duty&&!TYPES[u.kind].air)
    consider(u,u.captain??0)
  const dead=b.journey!.unliving.view
  for(const m of dead.allies){
    const seat=m.undead.captain??0
    if(mobileDead(m,dead.bells,seat)&&m.undead.role!=='dragon')consider(m,seat)
  }
  return owner
}

export function assistedRaid(b:Basin,c:IronConvoy){
  const helps=(hero:typeof b.game.heroes[0])=>!!hero.hp&&!hero.back&&!hero.away&&dist2(hero,c)<450**2
  return helps(b.game.heroes[0])||!b.realms&&!!b.game.partner&&helps(b.game.partner)
}

function creditRaider(b:Basin,v:RivalView,c:IronConvoy){
  const r=v.raid
  if(r?.wagon===c.id){
    if(!ownsFighter(b,r.slot))return
    const units=b.units(0),q=b.squadsFor(units[r.slot])[r.group-1]
    const squad=r.ranks.map(s=>units[s.slot]).filter((u,i)=>u.hp&&!u.away&&!u.captive&&!u.recovering&&!u.duty&&
      ownsFighter(b,u.slot)&&u.group===r.group&&u.serial===r.ranks[i].serial)
    if(q?.ordered===r.ordered&&q.mission==='guard'&&q.captain===r.slot&&squad.some(u=>u.slot===r.slot&&u.serial===r.serial)&&
      squad.some(u=>dist2(u,c)<=RAID_RADIUS**2)){
      const assisted=!!r.assisted||assistedRaid(b,c)
      c.raider={name:r.name,slot:r.slot,serial:r.serial,left:squad.length,sent:r.sent,assisted,owner:b.game.seatId}
      if(v.raidHistory?.slot===r.slot&&v.raidHistory.serial===r.serial){
        if(assisted)v.raidHistory.assists++
        else v.raidHistory.victories++
        v.raidHistory.iron+=c.iron
      }
    }
  }
}

function seize(b:Basin,v:RivalView,c:IronConvoy){
  const j=b.journey!
  c.state='captured'
  companyVictory(b,'convoy',c.from,c)
  creditRaider(b,v,c)
  // A co-ruler may have held the cart in person until a detachment arrived.
  // Pay and record a single shipment, even with two eligible detachments.
  if(!c.raider&&!b.realms&&b.game.partner)b.game.withPartner(()=>creditRaider(b,v,c))
  const source=v.sources.find(s=>s.town===c.from)!
  source.reinforce=true
  // Smelt the load into one usable shipment through the existing town
  // inventory. A full warehouse never consumes a second town's slot.
  const towns=b.frontier!.towns.filter(t=>holdsTown(b,t)&&!t.orcs&&!j.unliving.occupied(t))
  const home=towns.filter(t=>stock(j.wealth!.stores[t.id],'steel')<STORE_LIMIT).sort((a,z)=>dist2(a,c)-dist2(z,c))[0]
  if(home){
    j.nations.deliver(home.id,'steel',c.from)
    c.reward=home.id
  }else c.blocked=towns.length?'full':'town'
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
  const now=b.game.tick,squads=b.teams[1].squads
  if(!v.convoys)return
  v.convoys=v.convoys.filter(c=>onRoad(c)||now<=Math.max(c.at+20*60,c.due+12*60))
  for(const c of v.convoys){
    if(!onRoad(c))continue
    const q=squads[c.group-1]
    const guarding=q?.ironConvoy===c.id&&q.mission==='guard'
    const units=guarding?b.units(1).filter(u=>u.hp>0&&u.group===c.group&&!u.captive&&!u.recovering):[]
    const counted=new Set(units.map(u=>u.slot))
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
        if(!counted.has(slot)&&u.hp&&u.serial===serial&&u.group===r.group&&!u.captive&&!u.recovering&&dist2(u,c)<guardRadius**2){
          counted.add(slot)
          c.near++
          c.guards++
        }
      }
    }
    const owner=holder(b,c)
    if(!c.known){
      const source=v.sources.find(s=>s.town===c.from)!
      if(owner!==undefined||source.known||b.survey[0].live(c))sight(b,c,source)
    }
    const dest=b.frontier!.towns[c.to]
    if(dest&&(dest.owner!==1||dest.orcs||b.journey!.unliving.occupied(dest)))c.state='lost'
    else if(owner!==undefined){
      // A shared army can relieve one another. Separate kingdoms must
      // complete their own three seconds instead of inheriting a near-win.
      if(c.state!=='contested'||b.realms&&c.owner!==owner){c.at=now;c.heldTicks=0}
      c.owner=owner
      c.state='contested'
      c.heldTicks=c.near?0:(c.heldTicks??0)+6
      c.progress=Math.min(1,c.heldTicks/(60*HOLD_SECONDS))
      if(c.progress>=1)b.game.asCaptain(owner,()=>seize(b,v,c))
    }else{
      if(c.state!=='moving')c.at=now
      c.state='moving'
      delete c.owner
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
