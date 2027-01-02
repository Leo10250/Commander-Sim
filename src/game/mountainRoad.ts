import { finishConvoy, planEscort, startConvoy, type Convoy, type Protection } from './convoy'
import type { Basin } from './basin'
import type { MountainPass } from './mountainPass'
import { MOUNTAIN_SOURCE, type Good } from './wealth'
import { dist2, type Side, type Vec } from './model'
import { linkRoad, roadPoint } from './kingsRoad'
import { PASS_ROAD } from './passRegion'
import { ground } from './raids'
import { plot } from './townWorks'
import { protectedDelivery } from './roadVigil'
import { stormStops } from './stormRules'

export type Guest='Runa'|'Ivar'
export type MountainRoad={
  storm?:true
  convoy?:Convoy; bannerSeat?:Side
  town:number; leader:string; veteran?:true; stall:Vec; path:Vec[]; length:number
  phase:'waiting'|'toGate'|'home'|'return'|'climb'|'rest'
  progress:number; trips:number; deliveries:number; cargo?:Good; marketGood?:Good
  guest?:Guest; reserved?:Guest; settled?:number; stopped?:'danger'|'occupied'|'closed'|'raid'
  event?:{report:MountainReport;at:number}
}
type RoadNews='opened'|'arrived'|'market'|'houses'|'blocked'|'resumed'|'loaded'
export type MountainReport={kind:'mountainRoad';town:number;event:RoadNews;name?:Guest;cargo?:Good;sold?:boolean}
const length=(path:Vec[])=>path.reduce((n,v,i)=>i?n+Math.sqrt(dist2(path[i-1],v)):0,0)
const climb=length(PASS_ROAD)
export const layover=120*60

// A distant forge may be several towns away, across the river. Join
// surveyed stretches so the wagon reaches the same bridges as local trade.
function homePath(b:Basin,town:number,stall:Vec){
  const j=b.journey!,links=b.frontier!.roads
  const routes=new Map([[j.seat,[j.seat]]])
  for(const [here,path] of routes){
    if(here===town)break
    for(const [a,c] of links){
      if(a!==here&&c!==here)continue
      const next=a===here?c:a
      if(!routes.has(next))routes.set(next,[...path,next])
    }
  }
  const route=routes.get(town)??[]
  const path:Vec[]=[j.pass!.gate]
  for(let i=1;i<route.length;i++){
    const segment=linkRoad(route[i-1],route[i],j.walking.breaches)
    path.push(...segment.slice(1,i===route.length-1?-1:undefined))
  }
  path.push(stall)
  // Never serialize live town objects into the cart's itinerary.
  return path.map(({x,y})=>({x,y}))
}

// The veteran's survey belongs to the road. The soldier keeps their actual
// assignment, and their route can still be used by the next generation.
export function mountainRoad(b:Basin,s:MountainPass):MountainRoad{
  const j=b.journey!,town=s.forge!.town,t=b.frontier!.towns[town]
  // Pre-frontier saves recorded Tova's arrival without a place of origin.
  const smith=t.life?.residents.find(r=>r.name==='Tova')
  if(smith&&s.log?.village)smith.from??=MOUNTAIN_SOURCE
  const stall=plot(b,t,[...j.opening!.works,...j.stewards!,...j.memory!.districts],true,
    [[310,128],[-310,128],[0,341],[359,-70]])??ground(b,{x:t.x+284,y:t.y-121})
  const path=homePath(b,town,stall)
  const veteran=s.log?.veteran
  return {town,leader:veteran?.name??'Liv',veteran:veteran?true:undefined,stall,path,length:length(path),
    phase:'waiting',progress:0,trips:0,deliveries:0}
}

const speed=(r:MountainRoad)=>(r.veteran?200:160)/60
function position(r:MountainRoad,path:Vec[],distance:number,reverse:boolean,offset:number){
  const d=Math.min(distance,Math.max(0,r.progress+(r.stopped||r.storm||r.convoy?.paused?0:offset*speed(r))))
  const q=roadPoint(path,reverse?distance-d:d)
  if(reverse)q.dir+=Math.PI
  return q
}
export function mountainCart(r:MountainRoad,offset=0){
  if(r.phase==='waiting'||r.phase==='rest')return roadPoint(PASS_ROAD,climb)
  if(r.phase==='toGate'||r.phase==='climb')return position(r,PASS_ROAD,climb,r.phase==='toGate',offset)
}
export function homeCart(r:MountainRoad,offset=0){
  if(r.phase==='home'||r.phase==='return')return position(r,r.path,r.length,r.phase==='return',offset)
}

function announce(b:Basin,r:MountainRoad,event:RoadNews,name?:Guest,sold?:boolean){
  const report:MountainReport={kind:'mountainRoad',town:r.town,event,name,cargo:r.cargo,sold}
  r.event={report:{...report},at:b.game.tick}
  b.journey!.report(report)
}
export function startRoad(b:Basin,r:MountainRoad,guest?:Guest,protection?:Protection){
  if(r.phase!=='waiting'&&r.phase!=='rest'||r.guest)return false
  if(r.phase==='rest'&&!guest)return false
  // The passenger leaves Frosthaven only once, even if both rulers
  // confirm the same invitation before the next network frame.
  if(guest&&(b.realms?.otherRoad?.guest===guest||
    b.frontier!.towns.some(t=>t.life?.residents.some(p=>p.name===guest))))return false
  // A visiting captain is absent from the home map, not dead. A ride
  // order from the live market returns that same hero to meet the cart.
  const visit=b.journey!.pass?.expedition
  const plan=protection==='ride'&&b.game.heroes[0].away&&visit?.peace===r&&visit.hero.hp&&!visit.outcome?
    {ride:true as const}:planEscort(b,protection)
  if(!plan)return false
  r.convoy=startConvoy(b,{from:MOUNTAIN_SOURCE,town:r.town,cargo:'steel'},r.path[0],plan)
  r.bannerSeat=r.convoy.owner
  r.guest=guest
  r.phase='toGate'
  r.progress=0
  announce(b,r,'opened',guest)
  return true
}

function unload(b:Basin,r:MountainRoad){
  const j=b.journey!,n=j.nations,f=b.frontier!,t=f.towns[r.town],store=n.view.stores[t.id]
  const sold=(store.stock.steel??0)>=9
  if(sold)n.crown.view.coins++
  else n.deliver(t.id,'steel',MOUNTAIN_SOURCE)
  f.settlements[t.id].mountainDelivery()
  t.lastTrade=t.arrived=b.game.tick
  r.deliveries++
  if(r.convoy){
    finishConvoy(b,r.convoy,true,r.stall)
    delete r.convoy
  }
  protectedDelivery(b,r.deliveries)
  const newcomer=r.settled===undefined?r.guest:undefined
  if(newcomer){
    if(f.settlements[t.id].welcomeHighlander(newcomer))r.settled=b.game.tick
    else delete r.guest
  }
  // Preserve the final local good and respect workshop and building reservations.
  if(store.specialty!=='steel'&&(store.stock[store.specialty]??0)>1)
    r.cargo=n.take(t.id,undefined,store.specialty)
  r.phase='return'
  if(r.deliveries===1||newcomer)announce(b,r,'arrived',newcomer&&r.guest,sold)
}

// A single cart travels through both maps. Progress is distance except
// during the village layover, when it counts active play ticks.
export function advanceRoad(b:Basin,r:MountainRoad){
  if(r.phase==='waiting')return
  const t=b.frontier!.towns[r.town],j=b.journey!
  if((r.phase==='home'||r.phase==='return')&&stormStops(b.event,MOUNTAIN_SOURCE,r.town)){
    r.storm=true
    return
  }
  if(r.storm)delete r.storm
  // A loaded wagon can descend to the gate, but waits there until the
  // road is safe. Never lose a passenger or collect a second shipment.
  const v=j.pass?.vigil
  const intercepted=v&&v.phase!=='held'&&v.cleared===undefined&&r.phase==='home'
  const stop=!j.opening!.construction.held(t)?'occupied':t.danger?'danger':
    j.nations.crown.closed(t.id)?'closed':intercepted?'raid':undefined
  if(stop!==r.stopped){
    const previous=r.stopped
    r.stopped=stop
    if(stop!=='raid'&&previous!=='raid'&&(!stop||!previous))announce(b,r,stop?'blocked':'resumed')
  }
  if(stop||r.convoy?.paused||r.phase==='home'&&j.pass?.expedition&&r.convoy?.raid&&!r.convoy.raid.ended)return
  const phase=r.phase
  r.progress+=phase==='rest'?1:speed(r)
  const leg=phase==='rest'?layover:phase==='toGate'||phase==='climb'?climb:r.length
  if(r.progress<leg)return
  r.progress=0
  switch(phase){
    case 'rest':
      r.phase='toGate'
      r.convoy=startConvoy(b,{from:MOUNTAIN_SOURCE,town:r.town,cargo:'steel'},r.path[0],{})
      r.bannerSeat=r.convoy.owner
      break
    case 'toGate':
      r.path=homePath(b,r.town,r.stall)
      r.length=length(r.path)
      r.phase='home'
      if(!r.deliveries||r.guest&&r.settled===undefined)announce(b,r,'loaded',r.guest)
      break
    case 'home':unload(b,r);break
    case 'return':r.phase='climb';break
    case 'climb':
      r.trips++
      if(r.cargo)r.marketGood=r.cargo
      r.phase='rest'
      if(r.trips<=2)announce(b,r,r.trips===1?'market':'houses')
      delete r.cargo
      break
  }
}


