import type { Basin } from './basin'
import { linkRoad, roadPoint } from './kingsRoad'
import { dist2, type Vec } from './model'
import type { StarAge } from './starAge'
import { fromStreet } from './starStreet'
import { ramparts } from './starWalls'
import { targetPart } from './starFort'

export type RoadTrip = Vec & {
  from:number; to:number; via?:number; at:number; length:number; dir:number
  remaining:number; status:'road'|'escort'|'danger'|'waiting'; waited:number; shoulder?:number
}

// Station IDs belong to the frontier, not the settlement site array.
// Ashwick's market is a physical transfer point on both through journeys.
function itinerary(b:Basin,v:StarAge,from:number,to:number) {
  const f=b.frontier
  if(!f || from===to || !f.towns[from] || !f.towns[to])return
  const ash=f.towns.find(t=>t.site===0)
  if(!ash)return
  const via=from!==ash.id&&to!==ash.id?ash.id:undefined
  const stops=via===undefined?[from,to]:[from,via,to]
  const path:Vec[]=[]
  for(let i=1;i<stops.length;i++){
    const a=stops[i-1],z=stops[i]
    if(!f.roads.some(([x,y])=>x===a&&y===z||x===z&&y===a))return
    const line=linkRoad(a,z,b.journey?.walking?.breaches,v)
    if(line.length<2)return
    path.push(...line.slice(path.length?1:0))
  }
  return {path,via}
}

export function roadRoute(b:Basin,v:StarAge,from:number,to:number):Vec[]{
  return itinerary(b,v,from,to)?.path??[]
}

// Orders are copied to add their manifests. Keep the six surveyed routes
// with the chapter, not in every frame or on the temporary order object.
const routes=new WeakMap<StarAge,Map<string,Vec[]>>()
const pair=(a:number,z:number)=>a+'/'+z
const stride=145/60

export function startRoad(b:Basin,v:StarAge,from:number,to:number):RoadTrip|undefined{
  const route=itinerary(b,v,from,to)
  if(!route)return
  const {path,via}=route
  const length=path.reduce((n,p,i)=>i?n+Math.sqrt(dist2(path[i-1],p)):0,0)
  const trip:RoadTrip={...roadPoint(path,0),from,to,via,length,at:0,waited:0,
    status:'road',remaining:Math.ceil(length/stride)}
  let cache=routes.get(v)
  if(!cache)routes.set(v,cache=new Map())
  cache.set(pair(from,to),path)
  return trip
}

// A carrier can cross a friendly ward but will not enter a melee at its
// threshold. Only a live assault in front of the carrier closes the road.
function blockedGate(b:Basin,v:StarAge,t:RoadTrip){
  const w=v.works
  if(!w?.raiders.length || t.waited>=45*60)return false
  const side=w.defense?.front??'east'
  const gate=ramparts.find(w=>w.name===side)!
  const at=v.forts?targetPart(v):fromStreet(v,{x:gate.line,y:(gate.gap[0]+gate.gap[1])/2})
  // Check the lane the driver intends to rejoin, even while parked beside it.
  const dx=Math.cos(t.dir),dy=Math.sin(t.dir)
  const lane=t.shoulder?{x:t.x+dy*t.shoulder,y:t.y-dx*t.shoulder}:t
  if(dist2(lane,at)>225**2)return false
  return b.creatures.some(m=>m.hp && w.raiders.includes(m.id) &&
    (dist2(m,at)<148**2 || t.status==='waiting' && dist2(m,lane)<100**2) &&
    dist2(m,lane)<205**2 && (m.x-lane.x)*dx+(m.y-lane.y)*dy>=-60)
}

function travel(b:Basin,v:StarAge,t:RoadTrip):RoadTrip['status'] {
  if(blockedGate(b,v,t))return 'waiting'
  const h=b.game.heroes[0]
  if(h.hp && !h.back && dist2(h,t)<180**2)return 'escort'
  const danger=b.creatures.some(m=>m.hp && !m.undead?.ally && !m.militia?.friendly &&
    (m.kind==='raider'||m.kind==='invader'||m.kind==='wolf'||m.undead) &&
    dist2(m,t)<105**2 && !b.fight.starBlocked(m,t))
  return danger?'danger':'road'
}

export function advanceRoad(b:Basin,v:StarAge,t:RoadTrip):boolean {
  if(t.at>=t.length)return true
  const path=routes.get(v)?.get(pair(t.from,t.to))??roadRoute(b,v,t.from,t.to)
  if(!path.length)return false
  t.status=travel(b,v,t)
  const pace=t.status==='escort' ? 1.35 : t.status==='danger' ? .55 : 1
  // Give the invaders room to pass. Moving onto the shoulder must never
  // advance the shipment or teleport it back to the centre on resumption.
  if(t.status==='waiting'){
    t.waited++
    t.shoulder=Math.min(40,(t.shoulder??0)+2)
  }else{
    if(t.shoulder)t.shoulder-=2
    t.at=Math.min(t.length,t.at+stride*pace)
  }
  Object.assign(t,roadPoint(path,t.at))
  if(t.shoulder){
    t.x-=Math.sin(t.dir)*t.shoulder
    t.y+=Math.cos(t.dir)*t.shoulder
  }
  // Estimate the next two seconds at local speed. A single roadside wolf
  // should not double the time estimate for an entire two-town journey.
  const normal=(t.length-t.at)/stride
  t.remaining=Math.ceil(normal+(1-pace)*Math.min(120,normal/pace))
  return t.at>=t.length
}
