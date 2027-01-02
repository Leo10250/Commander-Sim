import type { Basin } from './basin'
import type { Vec } from './model'
import type { StarAge } from './starAge'
import { farmSite, workSites } from './starStreet'
import { homes, plot } from './streetMap'
import { ramparts } from './starWalls'
import type { StarGuard } from './starGuard'
import type { FortMark } from './starFort'
import type { StarWorks, WorkKind, WorkLog } from './starWorks'

export type Front = 'east'|'west'
export type Building = Exclude<WorkKind,'wall'>|'hall'
export type Site = Front | Building
export type DefenseOrder = 'defense:auto'|'defense:manual'|'defense:early'|`repair:${Site}`
export type DefenseEvent = 'alarm'|'assault'|'broken'|'damaged'|'disabled'|'fixed'|'plunder'|'held'|'escaped'|'rally'
export type DefenseResult = {
  mark?:FortMark
  wave:number; front:Front; target:Building; captain?:string; guard:number; losses:number; kills:number
  lost:number; breach:boolean; wardLeft?:number; damage:number; down:boolean; cleared:boolean; rally?:boolean
}
export type StarDefense = {
  front:Front; target:Building; wave:number; guard:StarGuard
  westHp:number; hp:Record<Building,number>; auto:boolean
  repair?:{site:Site;start:number;end:number}
  hit?:{site:Site;at:number}; attacking?:Site
  last?:DefenseResult; battle?:DefenseResult; alarm?:number
  strikes:Record<number,number>
  disabled:number; fixed:number
}

const gate = (side:Front) => {
  const r = ramparts.find(item=>item.name===side)!
  return {x:r.line,y:(r.gap[0]+r.gap[1])/2}
}
export const defenseSites:Record<Site,Vec>={
  east:gate('east'), west:gate('west'), hall:homes[0], tower:plot, farm:farmSite,
  academy:workSites.find(s=>s.kind==='academy')!, barracks:workSites.find(s=>s.kind==='barracks')!,
  shrine:workSites.find(s=>s.kind==='shrine')!,
}
export const sites = Object.keys(defenseSites) as Site[]
export const isGate = (s:Site):s is Front => s==='east'||s==='west'
export function createDefense(guard:StarGuard):StarDefense{
  return { front:'east',target:'hall',wave:1,guard,westHp:100,auto:false,
    hp:{hall:100,tower:100,farm:100,academy:100,barracks:100,shrine:100},strikes:{},disabled:0,fixed:0 }
}
export const siteHP = (w:StarWorks,s:Site) => s==='east'?w.gateHp:s==='west'?w.defense!.westHp:w.defense!.hp[s]
export const siteBuilt = (v:StarAge,s:Site) => isGate(s)?
  (v.wallProgress??0)*ramparts.length>=1+ramparts.findIndex(r=>r.name===s):
  s==='hall'||!!v.works?.done.includes(s)
export const operating = (w:StarWorks,k:Building) => w.defense?.hp[k]!==0
export const incomeSeconds = (w:StarWorks) => (w.done.includes('farm')&&operating(w,'farm')?4:8)+(operating(w,'hall')?0:4)

export function note(w:StarWorks,e:WorkLog){
  w.log.unshift(e)
  if(w.log.length>(w.defense?20:14))w.log.pop()
}

// Keep the time already earned toward a delivery, including when the hall
// and farm change state on the same tick.
export function setHP(w:StarWorks,s:Site,hp:number,now:number){
  const before=incomeSeconds(w), d=w.defense!
  if(s==='east')w.gateHp=hp
  else if(s==='west')d.westHp=hp
  else d.hp[s]=hp
  const after=incomeSeconds(w)
  if(before!==after)w.nextKit=now+Math.ceil(Math.max(0,w.nextKit-now)*after/before)
}

export function repairQuote(w:StarWorks,site:Site){
  return repairPrice(100-siteHP(w,site),!!w.rivets)
}
export function repairPrice(damage:number,rivets:boolean){
  return {cost:Math.max(1,Math.ceil(damage/40)-(rivets?1:0)),seconds:4+Math.ceil(damage/20)}
}
export const damagedSites=(v:StarAge)=>sites.filter(s=>(!v.forts||!isGate(s))&&siteBuilt(v,s)&&siteHP(v.works!,s)<100)
export const seatUnderAttack=(v:StarAge)=>!!v.works!.raiders.length&&(!v.forts||v.forts.focus===v.forts.towns[0].id)
export function startRepair(v:StarAge,site:Site,now:number){
  const w=v.works!,d=w.defense!
  if(d.repair||v.forts?.towns[0].repair||seatUnderAttack(v)||!damagedSites(v).includes(site))return
  const {cost,seconds}=repairQuote(w,site)
  if(cost>w.kit)return
  w.kit-=cost
  d.repair={site,start:now,end:now+seconds*60}
}

export function defenseOrder(b:Basin,v:StarAge,order:DefenseOrder){
  const w=v.works,d=w?.defense
  if(!w||!d)return
  const now=b.game.tick
  if(order==='defense:auto'||order==='defense:manual')d.auto=order==='defense:auto'
  else if(order==='defense:early'&&!w.raiders.length)w.nextRaid=Math.min(w.nextRaid,now+5*60)
  else if(order.startsWith('repair:')){
    const site=sites.find(s=>order==='repair:'+s)
    if(site)startRepair(v,site,now)
  }
}

// A dedicated repair crew draws on the same materials as construction.
// Automatic orders never start mid-battle. A job already paid for finishes.
export function maintainTown(b:Basin,v:StarAge){
  const w=v.works!,d=w.defense!,now=b.game.tick
  const job=d.repair
  if(v.forts&&seatUnderAttack(v)){
    if(job){job.start++;job.end++}
    return
  }
  if(job&&now>=job.end){
    setHP(w,job.site,100,now)
    note(w,{at:now,event:'fixed',site:job.site,amount:100})
    d.fixed++
    delete d.repair
  }
  if(d.auto&&!d.repair&&!seatUnderAttack(v)){
    const need=damagedSites(v).sort((a,c)=>siteHP(w,a)-siteHP(w,c))
    if(need.length)startRepair(v,need[0],now)
  }
}
