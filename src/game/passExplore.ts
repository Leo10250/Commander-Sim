import { dist2 } from './model'
import { PASS_HEIGHT, PASS_WIDTH, SITES, type PassSite } from './passRegion'
import type { PassBattle } from './passBattle'

export const TRAILS={
  refuge:{x:1350,y:4280},ferry:{x:2980,y:4350},landing:{x:3630,y:4350},
  chapel:{x:2200,y:1050},lake:{x:6380,y:4250},
  edda:{x:5010,y:3020},sella:{x:5690,y:3100},orrin:{x:5490,y:3530},
}
export type Trail=keyof typeof TRAILS
export const trails=Object.keys(TRAILS) as Trail[]
const sites=Object.keys(SITES) as PassSite[]
type Places=Partial<Record<Trail|PassSite,true>>
export type FieldBook={
  seen:Places; hints:Places; used:Partial<Record<Trail,true>>; charted:number[]
}
export type Exploration=FieldBook & {
  track?:Trail;east:boolean;guided:boolean;road?:true
  notice?:{key:Trail|'snare'|'saved';at:number;found?:boolean}
  saved?:number;snared?:number
}

export function present(p:PassBattle,k:Trail){
  const used=p.explore!.used
  if(p.sally&&!p.sally.won&&(k==='edda'||k==='sella'||k==='orrin'))return false
  if(k==='edda')return p.village&&!!used.refuge
  if(k==='sella')return p.village
  if(k==='orrin')return p.village&&!!used.lake
  if(k==='refuge')return !p.village||!used.refuge
  if(k==='lake')return !used.lake
  return true
}

export function explorePass(p:PassBattle,book?:FieldBook){
  p.explore={
    seen:book?.seen??{},hints:book?.hints??{},used:book?.used??{},
    charted:book?.charted??Array(PASS_WIDTH*PASS_HEIGHT/40000).fill(0),
    guided:false,east:false
  }
  // These riders guard the hunters, never a required objective. A rescued
  // party is still safe on a new expedition, even if the army withdrew.
  if(!p.peace&&!p.explore.used.lake)for(let i=0;i<7;i++){
    const a=i*2*Math.PI/7
    const home={x:TRAILS.lake.x+Math.cos(a)*205,y:TRAILS.lake.y+Math.sin(a)*170}
    p.foes.push({...home,home,site:'camp',pack:true,kind:'wolfRider',hp:180,max:180,
      moving:false,dir:a+Math.PI,swing:0,hurt:0,cooldown:0})
  }
  survey(p)
}

// A sighting, a local's account and actually getting there are distinct.
// Reveal the country around the rider, never an entire route from a tip.
export function survey(p:PassBattle){
  const e=p.explore!,h=p.hero
  const w=PASS_WIDTH/200
  const cx=Math.floor(h.x/200),cy=Math.floor(h.y/200)
  for(let y=Math.max(0,cy-3);y<=Math.min(PASS_HEIGHT/200-1,cy+3);y++)
    for(let x=Math.max(0,cx-3);x<=Math.min(w-1,cx+3);x++)
      if((x*200+100-h.x)**2+(y*200+100-h.y)**2<=585**2)e.charted[x+w*y]=1
  for(const k of sites)if(!e.seen[k]&&dist2(h,SITES[k])<525**2)e.seen[k]=true
  if(p.ruins&&!e.seen.chapel)e.hints.chapel=true
  if(p.village){
    e.hints.mine=e.hints.ridge=e.hints.line=true
    if(!p.bridge)e.hints.bridge=true
    if(!p.outpost)e.hints.outpost=true
    if(e.track==='refuge'&&e.used.refuge)delete e.track
  }
  if(p.outpost&&p.bridge)delete e.road
  if(p.siege?.started!==undefined||p.sally&&!p.sally.won){
    delete e.track
    delete e.road
  }
  for(const k of trails){
    const resident=k==='edda'||k==='orrin'||k==='sella'
    if(e.seen[k]||!present(p,k)||dist2(h,TRAILS[k])>(resident?500:k==='chapel'?455:368)**2)continue
    e.seen[k]=true
    if(resident)continue
    if(k==='landing'&&e.seen.ferry||k==='ferry'&&e.seen.landing)continue
    e.notice={key:k,at:p.tick,found:true}
  }
}

export function trailNearby(p:PassBattle){
  if(!p.explore||p.outcome||p.boss.active||p.sally&&!p.sally.won||p.siege?.started!==undefined)return
  return trails.find(k=>present(p,k)&&dist2(p.hero,TRAILS[k])<(k==='refuge'?196:k==='chapel'?158:129)**2)
}

// Keep idle ranks on the approaches, out of the way of people and docks.
// The caller still gives explicit holds, enemies and healing priority.
export function restStop(p:PassBattle){
  if(!p.explore||p.siege?.started!==undefined||p.sally&&!p.sally.won)return
  const near=(v:{x:number;y:number},r:number)=>dist2(p.hero,v)<r*r
  if(p.village&&near(SITES.village,480))return 'village'
  for(const k of ['refuge','chapel','ferry','landing','lake'] as const){
    if(near(TRAILS[k],300))return k
  }
}

export function restPosition(stop:NonNullable<ReturnType<typeof restStop>>,i:number){
  const side=i%2?-1:1
  if(stop==='village'){
    const rank=Math.floor(i/28)
    return {x:SITES.village.x+side*(430+rank*38),y:SITES.village.y+(Math.floor(i%28/2)-6)*42}
  }
  const q=TRAILS[stop]
  if(stop==='ferry'||stop==='landing'){
    return {x:q.x+(stop==='ferry'?-1:1)*(116+Math.floor(i/15)*40),y:q.y+(i%15-7)*38}
  }
  return {x:q.x+side*(72+Math.floor(i%18/2)*40),y:q.y+132+Math.floor(i/18)*40}
}

export function canVisit(p:PassBattle,k:Trail){
  if(k==='lake'&&p.foes.some(f=>f.pack&&f.hp))return false
  return k==='ferry'||k==='landing'||!p.explore!.used[k]
}

function cross(p:PassBattle,from:'ferry'|'landing'){
  const e=p.explore!,to=from==='ferry'?'landing':'ferry'
  const dest=TRAILS[to],dir=to==='landing'?1:-1
  let i=0
  for(const u of p.troops){
    if(!u.hp||(p.orders[u.kind]??p).order==='hold'||dist2(u,TRAILS[from])>800**2)continue
    u.x=dest.x+dir*(Math.floor(i/9)*28-80)
    u.y=dest.y+(i%9-4)*30
    i++
  }
  if(p.siege?.engine?.hp)Object.assign(p.siege.engine,{x:dest.x,y:dest.y+85})
  Object.assign(p.hero,{x:dest.x+dir*48,y:dest.y,dir:dir>0?0:Math.PI,dash:0})
  e.east=to==='landing'
  e.used.ferry=e.used.landing=e.seen.ferry=e.seen.landing=true
  e.hints.pen=true
  survey(p)
}

export function visitTrail(p:PassBattle,k:Trail){
  if(trailNearby(p)!==k||!canVisit(p,k))return false
  const e=p.explore!
  e.seen[k]=e.used[k]=true
  if(k==='ferry'||k==='landing')cross(p,k)
  if(k==='refuge'){
    e.hints.ferry=e.hints.pen=true
  }else if(k==='edda'){
    e.hints.ruins=e.hints.chapel=e.hints.gate=e.hints.west=e.hints.east=true
  }else if(k==='sella')e.hints.lake=true
  else if(k==='lake')e.hints.gate=true
  else if(k==='orrin')e.hints.ridge=e.hints.east=true
  if(e.track&&e.used[e.track])delete e.track
  e.notice={key:k,at:p.tick}
  return true
}

export function rescue(p:PassBattle){
  const e=p.explore!
  if(!e.used.chapel||e.saved!==undefined)return
  const h=p.hero
  e.saved=p.tick
  e.notice={key:'saved',at:p.tick}
  h.hp=Math.ceil(h.max*.5)
  h.invulnerable=120
  p.effects.push({kind:'nova',x:h.x,y:h.y,to:{x:h.x,y:h.y},radius:260,at:p.tick,until:p.tick+37,enemy:false})
}

// Orrin lays one trap across each cavalry wing. It catches only living
// riders, when they turn toward the player's rear, leaving Skadi free.
export function springTraps(p:PassBattle){
  const e=p.explore!
  if(!e.used.lake||e.snared!==undefined||!p.siege?.flank)return
  e.snared=p.tick
  e.notice={key:'snare',at:p.tick}
  for(const f of p.foes)if(f.site==='gate'&&f.kind==='wolfRider'&&!f.marshal&&f.hp){
    f.hp=Math.max(1,f.hp-Math.ceil(f.max*.5))
    f.hurt=9
    p.effects.push({kind:'parry',x:f.x,y:f.y,to:{x:f.x,y:f.y},radius:28,at:p.tick,until:p.tick+27,enemy:false})
  }
}
