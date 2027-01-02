import { BANK } from './atlas'
import type { Basin } from './basin'
import { linkRoad, roadLength, roadPoint, trunk } from './kingsRoad'
import { CAMPS, MID, clamp, dist2, type Vec } from './model'
import type { WildPlace } from './wilderness'

// A foray borrows living defenders. No encounter roll, additional spawn,
// loot source or change to the landmark indices in an existing world.
export type HuntRoute = {
  place:number; dragon:boolean; opening:boolean
  from:number; to:number; goal:Vec; speed:number; first:number; abroad:number; period:number
}
type Stop = Vec & {from:number;to:number;opening:boolean;value:number}
const plans=new WeakMap<Basin,Map<number,HuntRoute>>()
const sameBank=(p:Vec,q:Vec)=>(p.x<MID.x)===(q.x<MID.x)
const distance=(p:Vec,q:Vec)=>Math.sqrt(dist2(p,q))

function passesTown(a:Vec,b:Vec,t:Vec){
  const dx=b.x-a.x,dy=b.y-a.y
  const k=clamp(((t.x-a.x)*dx+(t.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1)
  return dist2(t,{x:a.x+dx*k,y:a.y+dy*k})<450**2
}

// Only seed geography enters this survey. Town ownership, current hero
// position and temporary trade diversions must not reroll it on load.
export function huntingRoads(b:Basin,places:readonly WildPlace[]){
  const cached=plans.get(b)
  if(cached)return cached
  const routes=new Map<number,HuntRoute>()
  plans.set(b,routes)
  if(!b.borderlands||!b.deeds||!b.frontier)return routes
  const {towns,roads}=b.frontier
  const safe=[...CAMPS,...towns.filter(t=>t.site>=0||t.city||t.id===0)]
  const stops:Stop[]=[]
  for(const [from,to] of roads){
    const points=linkRoad(from,to),length=roadLength(from,to)
    if(!length||points.length<2)continue
    const opening=(from===0&&to===1)||(from===1&&to===0)
    const main=trunk()
    const metal=towns[from].culture==='forge'||towns[to].culture==='forge'
    for(let n=490;n<length-480;n+=110){
      const p=roadPoint(points,n)
      if(Math.abs(p.x-MID.x)<BANK+130||towns.some(t=>dist2(t,p)<500**2)||
        CAMPS.some(t=>dist2(t,p)<640**2))continue
      const ford=main&&Math.abs(p.y-main.bridge)<240&&Math.abs(p.x-MID.x)<800
      stops.push({x:p.x,y:p.y,from,to,opening,value:ford?530:metal?315:0})
    }
  }
  const candidates=places.flatMap((p,i)=>p.kind==='lair'||p.kind==='roost'||p.kind==='caldera'?[i]:[])
  const choose=(i:number,opening:boolean)=>{
    const home=places[i],dragon=home.kind!=='lair'
    let best:Stop|undefined,score=-Infinity
    for(const stop of stops){
      if(stop.opening!==opening||!sameBank(stop,home))continue
      const d=distance(stop,home)
      if(d<450||d>(dragon?4550:2650)||safe.some(t=>passesTown(home,stop,t)))continue
      if(!opening&&[towns[0],towns[1]].some(t=>dist2(t,stop)<875**2))continue
      // Prefer an unguarded stretch. Leave room to skirt a hunt instead
      // of layering multiple packs and a permanent garrison at a ford.
      if([...routes.values()].some(r=>dist2(r.goal,stop)<1000**2))continue
      if(places.some((p,k)=>k!==i&&p.kind!=='spring'&&p.kind!=='cache'&&dist2(p,stop)<560**2))continue
      const value=stop.value-Math.abs(d-(dragon?2500:1050))*.55+
        (opening?Math.min(distance(towns[0],stop),distance(towns[1],stop))*.5:0)
      if(value>score){score=value;best=stop}
    }
    if(!best)return
    const {from,to,x,y}=best,speed=dragon?252:186
    // Leave ground packs a little time to detour around obstacles.
    const leg=Math.ceil(distance(home,best)*60/speed*(dragon?1:1.25))
    const first=60*(opening?20:dragon?58+i*13%53:25+i*17%39)
    const abroad=leg+60*(dragon?24:28)
    routes.set(i,{place:i,dragon,opening,from,to,goal:{x,y},speed,first,abroad,
      period:abroad+leg+60*(18+i*7%19)})
  }
  const opening=stops.filter(s=>s.opening)
  if(opening.length){
    const nearest=(i:number)=>Math.min(...opening.map(p=>dist2(p,places[i])))
    for(const i of candidates.filter(i=>places[i].kind==='lair').sort((a,c)=>nearest(a)-nearest(c))){
      choose(i,true)
      if(routes.size)break
    }
  }
  for(const i of candidates)if(!routes.has(i))choose(i,false)
  return routes
}

export function hunting(r:HuntRoute,b:Basin,home:Vec){
  const elapsed=b.game.tick-r.first
  if(elapsed<0||elapsed%r.period>=r.abroad)return false
  if(r.opening){
    const v=b.frontier!.view
    const phase=v.rescue?.phase
    // A second player may already have liberated a town while the other
    // is still fighting the scripted ambush or escorting the survivors.
    if(phase==='ambush'||phase==='escort')return false
    if(phase&&phase!=='company'&&phase!=='missed'&&v.towns[0].owner!==0&&v.towns[1].owner!==0)return false
  }
  // A defended den should be clearable without finding its last hunter
  // miles away. Sound the recall for either ruler or a detached squad.
  if(b.game.fighters.some(h=>h.hp&&!h.away&&dist2(h,home)<=390**2))return false
  let quiet=true
  b.game.army.nearby(home,390,()=>{quiet=false})
  return quiet
}

export function scoutSlot(dragon:boolean,slot:number){
  // Both wolf sentries, a full-grown drake and the matriarch stay home.
  return dragon?slot===1:slot>=2
}
