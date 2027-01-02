import type { Basin } from './basin'
import type { Vec } from './model'
import { circuit, segmentHP, type Section, type Corner } from './rampart'
import type { StarAge } from './starAge'
import { createGuard, guardOrder, type StarGuard, type GuardOrder } from './starGuard'
import { fromStreet } from './starStreet'
import { ramparts, wallProgress, type Rampart } from './starWalls'
import { refreshSeat, type NetworkTown } from './starNetwork'
import { refreshParts, villageParts, writePart } from './starSpans'
import { note, repairPrice } from './starDefense'

export type FortPart=Section&{built:boolean;hp:number;max:number;side:Rampart['name']}
export type TownFort=Vec&{
  id:number;role:NetworkTown['role'];parts:FortPart[];guard:StarGuard;auto:boolean
  repair?:{part:number;start:number;end:number}
  hit?:{part:number;at:number}
}
export type FortState={
  towns:TownFort[];focus:number;part:number;locked:boolean;revision:number
}
export type FortOrder=`fort:${'raid'|'repair'}:${number}:${number}`|`fort:${'auto'|'manual'}:${number}`|
  `fort:guard:${number}:${'2'|'4'|'captain'|'dismiss'|'release'|'hold'|'patrol'}`
export type FortMark={town:number;role:NetworkTown['role'];side:FortPart['side'];gate:boolean;number:number}

export function mark(t:TownFort,p:FortPart):FortMark{
  const row=t.parts.filter(q=>q.side===p.side&&q.gate===p.gate)
    .sort((a,b)=>Math.abs(p.nx)>Math.abs(p.ny)?a.y-b.y:a.x-b.x)
  return {town:t.id,role:t.role,side:p.side,gate:p.gate,number:1+row.indexOf(p)}
}
export const percent=(p:FortPart)=>p.hp>=p.max?100:p.hp?Math.min(99,Math.ceil(p.hp*100/p.max)):0
export const fortTown=(v:StarAge,id=v.forts!.focus)=>v.forts!.towns.find(t=>t.id===id)!
export const district=(v:StarAge,t:TownFort)=>v.network!.towns.find(a=>a.id===t.id)!
export const targetPart=(v:StarAge)=>fortTown(v).parts[v.forts!.part]

// Trace the four authored streets as one clockwise campaign circuit. Split each
// run of masonry at its midpoint, preserving both gateposts and the corner.
function capitalParts(v:StarAge){
  const vertices:Corner[]=[],sides:FortPart['side'][]=[]
  for(const side of ['north','east','south','west'] as const){
    const w=ramparts.find(w=>w.name===side)!
    const [a,b]=w.gap
    const distances=[w.start,(w.start+a)/2,a,b,(b+w.end)/2,w.end]
    if(side==='south'||side==='west')distances.reverse()
    for(const [i,d] of distances.slice(0,-1).entries()){
      const p=fromStreet(v,w.vertical?{x:w.line,y:d}:{x:d,y:w.line})
      vertices.push([p.x,p.y,i===2?'gate':undefined])
      sides.push(side)
    }
  }
  return circuit(-1,v,vertices).edges.map((e,i)=>{
    const max=segmentHP(e.gate,1)
    return {...e,side:sides[i],built:false,hp:max,max}
  })
}

export function createForts(b:Basin,v:StarAge):FortState{
  const towns=v.network!.towns.map(t=>({
    id:t.id,role:t.role,x:t.x,y:t.y,auto:false,guard:t.role==='seat'?v.works!.defense!.guard:createGuard(),
    parts:t.role==='seat'?capitalParts(v):villageParts(b,t),
  }))
  const home=towns[0]
  return {towns,focus:home.id,part:home.parts.find(p=>p.gate&&p.side==='east')!.index,locked:false,revision:0}
}

export function refreshForts(b:Basin,v:StarAge){
  for(const t of v.forts!.towns){
    const a=district(v,t)
    if(a.role!=='seat')refreshParts(b,a,t.parts)
    else for(const p of t.parts)
      p.built=wallProgress(ramparts.findIndex(r=>r.name===p.side),v.wallProgress??0)===1
  }
}

export function changePart(b:Basin,v:StarAge,t:TownFort,p:FortPart,hp:number){
  const a=district(v,t)
  const value=Math.max(0,Math.min(hp,p.max))
  if(a.role==='seat')p.hp=value
  else writePart(b,a,p,value)
}

export function fortQuote(v:StarAge,t:TownFort,p:FortPart){
  return repairPrice(100-percent(p),district(v,t).tech.includes('rivets'))
}
export const underAttack=(v:StarAge,t:TownFort)=>v.forts!.focus===t.id&&!!v.works!.raiders.length
export function repairBusy(v:StarAge,t:TownFort){
  return !!t.repair||district(v,t).role==='seat'&&!!v.works!.defense!.repair
}

function repair(b:Basin,v:StarAge,t:TownFort,p:FortPart){
  const a=district(v,t),w=v.works!,now=b.game.tick
  if(!a.owned||!p.built||p.hp>=p.max||repairBusy(v,t)||underAttack(v,t))return
  const {cost,seconds}=fortQuote(v,t,p)
  const store=a.role==='seat'?w:a
  if(store.kit<cost)return
  store.kit-=cost
  if(a.role==='seat')refreshSeat(b,v)
  t.repair={part:p.index,start:now,end:now+seconds*60}
}

export function maintainForts(b:Basin,v:StarAge){
  const now=b.game.tick,w=v.works!
  for(const t of v.forts!.towns){
    const job=t.repair
    if(!district(v,t).owned||underAttack(v,t)){
      if(job){job.start++;job.end++}
      continue
    }
    if(job&&now>=job.end){
      const p=t.parts[job.part]
      changePart(b,v,t,p,p.max)
      note(w,{event:'fixed',at:now,amount:100,mark:mark(t,p)})
      w.defense!.fixed++
      delete t.repair
    }
    if(t.auto&&!repairBusy(v,t)){
      const next=t.parts.filter(p=>p.built&&p.hp<p.max).sort((a,b)=>percent(a)-percent(b))[0]
      if(next)repair(b,v,t,next)
    }
  }
}

export function fortOrder(b:Basin,v:StarAge,cmd:FortOrder){
  const f=v.forts,w=v.works!
  if(!f)return
  const [,verb,id,arg]=cmd.split(':')
  const t=fortTown(v,Number(id))
  if(!t||!district(v,t).owned)return
  const p=t.parts[Number(arg)]
  if(verb==='auto'||verb==='manual'){
    t.auto=verb==='auto'
    if(district(v,t).role==='seat')w.defense!.auto=t.auto
  }else if(verb==='guard')guardOrder(b,v,('guard:'+arg) as GuardOrder,t.id)
  else if(verb==='repair'&&p)repair(b,v,t,p)
  else if(verb==='raid'&&p&&!w.raiders.length){
    f.focus=t.id
    f.part=p.index
    f.locked=true
    delete w.defense!.alarm
    w.nextRaid=b.game.tick+5*60
  }
  f.revision++
}
