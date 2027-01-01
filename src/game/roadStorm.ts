import type { Basin } from './basin'
import { TYPES, type WorldEvent } from './content'
import { dist2, FIELD, SIDES, type Side, type Vec } from './model'
import { BANK, contain, isWater } from './map'
import { terrainBlocked } from './landscape'
import { linkRoad, roadPoint, trips } from './kingsRoad'
import type { FrontierWagon } from './frontier'
import { MOUNTAIN_SOURCE } from './wealth'
import { supplyLocal } from './settlementService'
import { estate } from './estates'
import { SEAL_CREDIT_SECONDS, SEAL_RADIUS, SEAL_STEPS, type StormRoad } from './stormRules'

type Candidate=Pick<StormRoad,'from'|'town'|'path'>&{point:Vec;priority:number;distance:number}
const length=(path:Vec[])=>path.reduce((n,p,i)=>i?n+Math.sqrt(dist2(p,path[i-1])):0,0)

// Put the center on dry, walkable road. Do not snap an impassable point to
// another bank, a nearby capture flag or the far side of a fortification.
function anchor(b:Basin,path:Vec[]){
  if(path.length<2)return
  const distance=length(path)
  for(const part of [.5,.4,.6,.3,.7,.2,.8,.1,.9]){
    const {x,y}=roadPoint(path,distance*part)
    // Match the wire precision before a client signs its destination.
    const p={x:Math.round(x*1000)/1000,y:Math.round(y*1000)/1000}
    if(Math.abs(x-FIELD.width/2)<BANK+24||isWater(p,false)||terrainBlocked(p,p,15))continue
    if(b.frontier!.towns.some(t=>dist2(t,p)<155**2)||
       b.buildings.some(t=>t.hp&&!t.vacant&&dist2(t,p)<132**2))continue
    const check={...p}
    contain(check,b,0)
    if(dist2(check,p)<1)return p
  }
}

// Prefer shipments still traveling at the end of the warning, especially
// player orders. A single physical road can only have one seal, including
// carts headed the opposite way. Never choose from idle links on the atlas.
export function markStorm(b:Basin,e:WorldEvent){
  const j=b.journey!,f=b.frontier!,routes:Candidate[]=[]
  const present=b.game.fighters.filter(h=>!h.side&&!h.away&&h.hp)
  const offer=(from:number,town:number,path:Vec[],priority:number)=>{
    const point=anchor(b,path)
    if(!point)return
    // Among equivalent loads, prefer a road a commander can actually
    // reach. Avoid a pair of distant, unattended NPC routes by list order.
    const distance=present.reduce((best,h)=>Math.min(best,dist2(h,point)),Infinity)
    routes.push({from,town,path,point,priority,distance})
  }
  const consider=(w:FrontierWagon,speed:number,commissioned:boolean)=>{
    if(w.kind!=='trade'||!w.load||w.stopped||w.convoy?.lost)return
    const trip=trips.get(w)
    const path=trip?.detour?trip.line.bypass!:linkRoad(w.from,w.to,j.walking?.breaches)
    if(!path.length)return
    const moving=length(path)-(trip?.at??0)>e.left*speed
    const owned=f.towns[w.from].owner===0||f.towns[w.to].owner===0
    const priority=Number(moving)*8+Number(commissioned)*4+Number(owned)*2
    offer(w.from,w.to,path,priority)
  }
  for(const w of f.wagons)consider(w,83,!!w.requested)
  for(const w of j.wealth.princes.merchants)
    if(!w.hiring&&!w.wait&&!w.challenged&&w.good)consider(w,111+w.tier*12,w.contract!==undefined)
  for(const r of [j.pass?.road,b.realms?.otherRoad]){
    if(!r||r.stopped||r.convoy?.lost||r.phase!=='home'&&r.phase!=='return')continue
    const moving=r.length-r.progress>e.left*(r.veteran?200:160)
    offer(MOUNTAIN_SOURCE,r.town,r.path,7+Number(moving)*8)
  }
  e.points=[]
  e.storm=[]
  for(const {from,town,path,point} of routes.sort((a,b)=>b.priority-a.priority||a.distance-b.distance)){
    if(e.storm.some(r=>r.from===from&&r.town===town||r.town===from&&r.from===town))continue
    if(e.points.some(p=>dist2(point,p)<(SEAL_RADIUS*3)**2))continue
    e.points.push(point)
    e.storm.push({from,town,path:path.map(({x,y})=>({x,y})),worked:[0,0]})
    if(e.storm.length===2)break
  }
  return !!e.storm.length
}

// The guest isn't the red AI. Count each human seat once, with or without
// soldiers. Dispatches count by where their living ground troops really are.
export function atSeal(b:Basin,p:Vec,seat:Side){
  const g=b.game
  if(seat&&!g.partner)return false
  const h=g.captain(seat),troops=b.units(0)
  if(h.hp&&!h.away&&!h.back&&dist2(h,p)<=SEAL_RADIUS**2){
    const j=b.journey!,u=troops[h.slot]
    if(h.slot>=0){
      if(u&&!u.away&&!u.captive&&!TYPES[u.kind].air)return true
    }else if(!(j.roost.view.mounted||j.harvesters.view.flight!==undefined||j.citadel.view.aboard)||
      g.asCaptain(seat,()=>!j.dragon.mounted&&!j.walking.aboard&&j.harvest.flight===undefined))return true
  }
  return troops.some(u=>(u.captain??0)===seat&&u.hp&&!u.away&&!u.captive&&
    !TYPES[u.kind].air&&dist2(u,p)<=SEAL_RADIUS**2)
}

function stone(b:Basin,r:StormRoad){
  const j=b.journey!,towns=b.frontier!.towns
  const home=[towns[r.town],towns[r.from],towns[j.seat],...towns].find(t=>t&&j.opening!.construction.held(t))
  if(home&&supplyLocal(b,home,'storm'))return home.id
  const a=estate(b)
  a.pack.storm=(a.pack.storm??0)+1
  a.serial++
  return -1
}

// Consume the route and its progress together in Encounters. Restoring a
// checkpoint cannot pay for a route that has already been released.
export function releaseStorm(b:Basin,r:StormRoad,expired=false){
  const report=(seat:Side)=>b.game.asCaptain(seat,()=>{
    const earned=!expired&&r.worked[seat]>=SEAL_STEPS*SEAL_CREDIT_SECONDS
    b.journey!.report({kind:'roadStorm',from:r.from,town:r.town,expired:expired?true:undefined,
      reward:earned?stone(b,r):undefined,captain:earned?seat:undefined})
  })
  if(b.realms)for(const seat of SIDES)report(seat)
  else report(r.worked[1]>r.worked[0]?1:0)
}
