import { atlas, BANK, CROSSINGS, crossingWidth, inWoods, layRoads, PIERS, stream, type Trail } from './atlas'
import type { FrontierTown, FrontierWagon } from './frontier'
import { CAMPS, FIELD, MID, clamp, dist2, facing, type Vec } from './model'
import { gateApproach, layout, roadBend } from './rampart'
import type { StarAge } from './starAge'
import { fromStreet, toStreet } from './starStreet'
import { ramparts } from './starWalls'
import { bridge } from './streetMap'

type Trunk = {
  from:number; to:number; bridge:number; alternate:number
  points:Vec[]; length:number; mid:number
}
type Course = { points:Vec[]; length:number; bypass?:Vec[]; fork?:number; mid?:number }
const distance=(a:Vec,b:Vec)=>Math.sqrt(dist2(a,b))
const mix=(p:Vec,q:Vec,t:number)=>({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t})
const lengthOf=(road:Vec[])=>road.reduce((n,p,i)=>i?n+distance(road[i-1],p):0,0)
const courses=new Map<number,Course>()
// Redwake's new market occupies the old diagonal road. Rejoin the surveyed
// road outside the town, using the same lanes in either direction from day
// one. Building a wall must never jump a cart to a different itinerary.
const localRoads=new WeakMap<StarAge,WeakMap<Course,Course>>()
function cityApproach(v:StarAge,line:Course) {
  let cache=localRoads.get(v)
  if(!cache)localRoads.set(v,cache=new WeakMap())
  const saved=cache.get(line)
  if(saved)return saved
  cache.set(line,line)
  // The surveyed trunk has its own ford and bypass, outside the district.
  if(line.bypass)return line
  const incoming=dist2(line.points.at(-1)!,v)<1
  if(!incoming&&dist2(line.points[0],v)>=1)return line
  const points=incoming?line.points.slice().reverse():line.points
  const road=points.map(p=>toStreet(v,p))
  for(let i=1;i<road.length;i++){
    const p=road[i]
    const wall=ramparts.find(w=>{
      const a=w.vertical?p.x:p.y
      return w.name==='west'||w.name==='north'?a<w.line:a>w.line
    })
    if(!wall)continue
    const mid=(wall.gap[0]+wall.gap[1])/2
    const sign=wall.name==='west'||wall.name==='north'?-1:1
    const outer=wall.name==='east'?bridge.x+bridge.halfLength+18:wall.line+sign*50
    const join=road.findIndex((q,index)=>index>=i&&sign*((wall.vertical?q.x:q.y)-outer)>=0)
    if(join<0)return line
    // Keep the harness straight through the gate. Northbound traffic takes
    // the alley between the houses and the west wing of the council.
    const lane=wall.vertical?[{x:road[0].x,y:mid},{x:outer,y:mid}]:
      wall.name==='south'?[{x:mid,y:bridge.y},{x:mid,y:outer}]:
        [{x:348,y:bridge.y},{x:348,y:238},{x:mid,y:238},{x:mid,y:outer}]
    const path=[points[0],...lane.map(q=>fromStreet(v,q)),...points.slice(join)]
    if(incoming)path.reverse()
    const result={points:path,length:lengthOf(path)}
    cache.set(line,result)
    cache.set(result,result)
    return result
  }
  return line
}
const key=(from:number,to:number)=>from*256+to
let generation:typeof atlas.sites|undefined, crossing:Trunk|undefined
export const trunk=()=>generation===atlas.sites?crossing:undefined
export function linkRoad(from:number,to:number,gaps?:readonly {y:number}[],street?:StarAge){
  const road=generation===atlas.sites?courses.get(key(from,to)):undefined
  if(road?.bypass && gaps?.some(g=>g.y===crossing?.bridge))return road.bypass
  return road && street?.works ? cityApproach(street,road).points : road?.points??[]
}
export function roadPoint(points:Vec[],distanceAlong:number) {
  let left=Math.max(0,distanceAlong)
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],len=distance(a,b)
    if(left<=len || i===points.length-1){
      const t=Math.min(1,left/(len||1))
      return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,dir:facing(a,b)}
    }
    left-=len
  }
  throw new RangeError('Road has no segments')
}

// Itineraries stay in the worker. The renderer only needs a wagon's heading
// between two positions. Physical evacuees dropped off a giant may start off
// the network, so only newly dispatched wagons receive an itinerary.
type Trip={line:Course; at:number; detour:boolean}
export const trips=new WeakMap<FrontierWagon,Trip>()
// Follow the cart's actual itinerary. A road can double back on itself
// and a diverted driver is no longer headed for the original bridge.
export function approachDistance(w:FrontierWagon){
  const trip=trips.get(w)
  if(trip&&!trip.detour&&trip.line.mid!==undefined)return trip.line.mid-trip.at
}
export function placeWagon(w:FrontierWagon,distanceAlong:number) {
  const line=courses.get(key(w.from,w.to))
  if(!line || generation!==atlas.sites)return
  const at=clamp(distanceAlong,0,line.length)
  trips.set(w,{line,at,detour:false})
  Object.assign(w,roadPoint(line.points,at))
}
export function roadLength(from:number,to:number) {
  return generation===atlas.sites?courses.get(key(from,to))?.length:undefined
}
// Opening refugee carts can remain stopped for the lifetime of a trial.
// Move these onto the new road too, without advancing their journey.
export function alignWagon(w:FrontierWagon,street?:StarAge) {
  const trip=trips.get(w)
  if(trip&&street?.works){
    const local=cityApproach(street,trip.line)
    if(local!==trip.line){
      trip.at*=local.length/trip.line.length
      trip.line=local
      Object.assign(w,roadPoint(local.points,trip.at))
    }
  }
  return trip
}
export function advanceWagon(w:FrontierWagon,step:number,gaps:readonly {y:number}[]|undefined,street?:StarAge) {
  const trip=alignWagon(w,street)
  if(!trip)return false
  const {line,at}=trip
  const fork=line.fork
  let next=at+step
  if(fork!==undefined && !trip.detour && at<line.mid! && gaps?.some(g=>g.y===crossing?.bridge)){
    // A team already on the approach backs up to the actual fork.
    if(at>fork)next=Math.max(fork,at-step)
    else if(next>fork)trip.detour=true
  }
  const points=trip.detour?line.bypass!:line.points
  const p=roadPoint(points,next)
  Object.assign(w,p)
  if(next<at)w.dir+=Math.PI
  trip.at=next
  return true
}

// Pick up the nearest useful part of an incoming road, including after a
// traveller stepped away to fight. Never drag a guided cart off its leader.
export function roadAhead(at:Vec,town:FrontierTown,gaps?:readonly {y:number}[],from?:number,street?:StarAge){
  let best=Infinity,goal:Vec|undefined
  for(const [id,line] of courses){
    if(id%256!==town.id || from!==undefined && id!==key(from,town.id))continue
    const path=line.bypass && gaps?.some(g=>g.y===crossing?.bridge)?line.bypass:
      street?.works?cityApproach(street,line).points:line.points
    let remaining=0
    for(let i=path.length-1;i>0;i--){
      const p=path[i-1],q=path[i],dx=q.x-p.x,dy=q.y-p.y,n=dx*dx+dy*dy
      if(!n)continue
      const f=clamp(((at.x-p.x)*dx+(at.y-p.y)*dy)/n,0,1)
      const x=p.x+dx*f,y=p.y+dy*f
      const away=Math.hypot(x-at.x,y-at.y)
      const score=away+(remaining+(1-f)*Math.sqrt(n))*.14
      remaining+=Math.sqrt(n)
      if(score>=best || from===undefined && (away>130 || remaining>distance(at,town)*1.7+300))continue
      best=score
      const look=f+54/Math.sqrt(n)
      goal=look>=1?q:{x:p.x+dx*look,y:p.y+dy*look}
    }
  }
  return goal
}

// A one-off survey, independent of a town's allegiance or current buildings.
// Seek passes between groves, favor existing tracks and keep future walls clear.
function survey(towns:FrontierTown[]) {
  const cell=92, cols=Math.floor(FIELD.width/cell),rows=Math.floor(FIELD.height/cell)
  const roll=stream(atlas.seed^0xb419feb)
  const nodes=Array.from({length:rows*cols},(_,i)=>{
    const p={x:cell*(i%cols+.3+roll()*.4),y:cell*(Math.floor(i/cols)+.3+roll()*.4)}
    const blocked=Math.abs(p.x-MID.x)<BANK+61 ||
      towns.some(t=>dist2(p,t)<(t.site<0?205:322)**2) ||
      CAMPS.some(c=>Math.abs(c.x-p.x)<470 && Math.abs(c.y-p.y)<608)
    return {...p,cost:blocked?50:inWoods(p)?1.36:1}
  })
  const near=(p:Vec)=>clamp(Math.floor(p.x/cell),0,cols-1)+clamp(Math.floor(p.y/cell),0,rows-1)*cols
  const shifts=[1,-1,cols,-cols,cols+1,cols-1,1-cols,-1-cols]
  const costs=new Float64Array(nodes.length), previous=new Int32Array(nodes.length)
  const approach=(p:Vec)=>{
    const pivot=near(p)
    let best=Infinity,nearest=pivot
    for(const i of [pivot,...shifts.map(d=>pivot+d)]){
      if(!nodes[i])continue
      const d=dist2(p,nodes[i])+(nodes[i].cost>2?500000:0)
      if(d<best){best=d;nearest=i}
    }
    return nearest
  }
  return (a:Vec,b:Vec)=>{
    if(dist2(a,b)<(cell*2.6)**2)return [a,b]
    const first=approach(a),last=approach(b)
    const open=new Set([first])
    costs.fill(Infinity)
    costs[first]=0
    while(open.size){
      let i=-1,best=Infinity
      for(const u of open){
        const rank=costs[u]+.56*distance(nodes[u],nodes[last])
        if(rank<best){i=u;best=rank}
      }
      if(i===last)break
      open.delete(i)
      const p=nodes[i]
      for(const shift of shifts){
        const j=i+shift,q=nodes[j]
        if(!q||Math.abs(q.x-p.x)>cell*1.6 || Math.abs(q.x-MID.x)<BANK+61)continue
        const cost=costs[i]+distance(p,q)*q.cost
        if(cost>=costs[j])continue
        costs[j]=cost
        previous[j]=i
        open.add(j)
      }
    }
    if(!isFinite(costs[last]))return [a,b]
    const route=[b]
    for(let i=last;;i=previous[i]){
      const p=nodes[i]
      if(p.cost<2)p.cost=.56
      if(dist2(a,p)>58**2 && dist2(b,p)>58**2)route.push({x:p.x,y:p.y})
      if(i===first)break
    }
    route.push(a)
    // Round the corners of the survey with short quadratic arcs. Shared
    // stretches use the exact same knots, including on the return journey.
    const path=[a]
    for(let i=route.length-2;i>0;i--){
      const m=route[i],l=mix(m,route[i+1],.5),r=mix(m,route[i-1],.5)
      path.push(l,mix(m,mix(l,r,.5),.5))
    }
    path.push(b)
    return path
  }
}

export function installKingsRoad(towns:FrontierTown[],links:number[][],expandedTowns=false) {
  // Legacy adventures keep their schools outside the original gates. A
  // campaign on the same seed shares the roads, but uses the outer walls.
  atlas.expandedTowns=expandedTowns
  if(generation===atlas.sites)return
  generation=atlas.sites
  crossing=undefined
  courses.clear()
  const connect=survey(towns),roads:Trail[]=[]
  const entry=(p:Vec,to:Vec)=>{
    const side=CAMPS.indexOf(p)
    if(side===0 || side===1){
      const gates=layout(-1,side)!.gates
      const g=gates.slice().sort((a,b)=>dist2(a,to)-dist2(b,to))[0]
      return [p,{x:g.x,y:g.y},{x:g.x-135*g.nx,y:g.y-135*g.ny}]
    }
    const town=towns.find(t=>dist2(t,p)<1)
    if(!town)return [p]
    let dir=Math.sign(to.x-p.x)||1
    if(Math.abs(to.x-p.x)<387)dir=(p.x+to.x)/2<MID.x?1:-1
    const clear=Math.min(FIELD.width-p.x,p.x,Math.abs(p.x-MID.x)-BANK)
    if(clear<297)dir=p.x<297||p.x>MID.x&&p.x<MID.x+400?1:-1
    // Survey from the old market entrance. The next knot is the outer
    // gate. Moving this origin would reroll roads and saved landmark IDs.
    const gate=town.site<0?undefined:layout(town.site,0,false)?.gates.find(q=>(q.x-p.x)*dir>0)
    const g=gate?{x:gate.x,y:gate.y}:{x:p.x+dir*183,y:p.y}
    return [p,g,{x:g.x+dir*(gate?gateApproach:56),y:g.y}]
  }
  function bankRoad(a:Vec,b:Vec,shore=false) {
    const start=entry(a,b),end=shore?[b]:entry(b,a)
    const arc=connect(start.at(-1)!,end.at(-1)!)
    // Keep the gate itself exact. Fan the street gently out past the
    // rampart instead of forcing every wagon through a square corner.
    const turn=(approach:Vec[],next:Vec)=>{
      if(approach.length<3)return
      const tip=approach.pop()!,before=mix(tip,approach.at(-1)!,roadBend),after=mix(tip,next,.42)
      approach.push(before,mix(tip,mix(before,after,.5),.5),after)
    }
    turn(start,arc[1])
    turn(end,arc[arc.length-2])
    return [...start,...arc.slice(1,-1),...end.reverse()]
  }
  const add=(radius:number,points:Vec[])=>roads.push({radius,points})
  const register=(from:number,to:number,points:Vec[])=>{
    const length=lengthOf(points)
    courses.set(key(from,to),{points,length})
    courses.set(key(to,from),{points:points.slice().reverse(),length})
  }
  const point=(t:FrontierTown)=>t.site>=0?atlas.sites[t.site]:{x:t.x,y:t.y}
  const orchard=towns.find(t=>t.site===0)!
  const forge=towns.find(t=>t.culture==='forge'&&(t.x<MID.x)!==(orchard.x<MID.x))
  const bank=(p:Vec)=>p.x<MID.x?-1:1
  const shore=(p:Vec,y:number)=>({x:MID.x+bank(p)*255,y})
  if(forge){
    const cost=(y:number)=>distance(forge,shore(forge,y))+distance(orchard,shore(orchard,y))
    const bridge=CROSSINGS.filter(y=>crossingWidth(y)===64).sort((a,b)=>cost(a)-cost(b))[0]
    const alternate=MID.y
    // Branch off at the point nearest the surviving causeway on each
    // bank. The junction can be further upstream on the return journey.
    const arm=(t:FrontierTown)=>{
      const main=bankRoad(point(t),shore(t,bridge),true)
      const start=shore(t,alternate)
      let i=main.length-1
      for(let k=2;k<main.length;k++)if(dist2(main[k],start)<dist2(main[i],start))i=k
      const common=main.slice(0,i+1)
      const branch=connect(main[i],start)
      return {main,branch,common,fork:lengthOf(common),mid:lengthOf(main)+255}
    }
    const a=arm(forge),b=arm(orchard)
    const points=[...a.main,{x:MID.x,y:bridge},...b.main.reverse()]
    const detour=[...a.branch,{...MID},...b.branch.reverse()]
    const bypass=[...a.common,...detour.slice(1,-1),...b.common.reverse()]
    const length=lengthOf(points)
    courses.set(key(forge.id,orchard.id),{points,length,bypass,fork:a.fork,mid:a.mid})
    courses.set(key(orchard.id,forge.id),{points:points.slice().reverse(),length,
      bypass:bypass.slice().reverse(),fork:b.fork,mid:b.mid})
    crossing={from:forge.id,to:orchard.id,bridge,alternate,points,length,mid:a.mid}
    add(17,points)
    add(10,detour)
  }
  for(const [a,b] of links){
    if(courses.has(key(a,b)))continue
    const start=point(towns[a]),end=point(towns[b])
    const route=bankRoad(start,end)
    register(a,b,route)
    add(a===0&&b===1?16:12,route)
  }
  // Join homelands, relic routes and remaining bridges to the same roads.
  for(const {points,radius} of atlas.trails){
    const a=points[0],b=points.at(-1)!
    if(b.x===MID.x){
      if(b.y===crossing?.bridge)continue
      const land=b===atlas.sites[3]?PIERS[a.x<MID.x?0:1]:shore(a,b.y)
      const from=b===MID||b.y===MID.y?a:towns.filter(t=>bank(t)===bank(a))
        .reduce<Vec>((p,t)=>dist2(t,land)<dist2(p,land)?point(t):p,a)
      add(radius,[...bankRoad(from,land,true),b])
    }else if(!roads.some(t=>{
      const p=t.points[0],q=t.points.at(-1)
      return p===a&&q===b||p===b&&q===a
    })){
      const route=bankRoad(a,b)
      // The royal market road already exists before the camp falls. Its
      // civilian endpoint is always the town appended after the seeded ones.
      if(a===CAMPS[1]&&b===atlas.sites[1])register(towns.length,towns.find(t=>t.site===1)!.id,route)
      add(radius,route)
    }
  }
  layRoads(roads,towns)
}
