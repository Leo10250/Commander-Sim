import { advanceCityWatch, disbandWatch } from './cityWatch'
import type { Basin } from './basin'
import type { FrontierTown } from './frontier'
import type { Frame, Pair, Side } from './model'
import { dist2, SIDES } from './model'

export type CityKind='harbor'|'citadel'
export type CityRelation={
  known:boolean
  state:'neutral'|'claim'|'war'
  revision:number
  since:number
  price:number
  until:number
  lastRaid?:number
}
export type CityState={
  kind:CityKind
  /** A former city-state keeps its skyline, even after it falls again. */
  annexed?:true
  guards:number
  relations:Pair<CityRelation>
  watch?:import('./cityWatch').CityWatch
}
export type CityOrder={
  town:number
  action:'declare'|'pay'|'refuse'|'truce'
  revision:number
  price:number
}
export type CityReport={
  kind:'diplomacy'
  town:number
  action:CityOrder['action']|'claim'|'expired'|'repeat'|'captured'|'changed'|'poor'|'discovered'
  actor:Side
  amount:number
  until?:number
}

const relation=():CityRelation=>({known:false,state:'neutral',revision:0,since:0,price:0,until:0})
export function freeCity(kind:CityKind):CityState{
  return {kind,guards:kind==='harbor'?8:12,relations:[relation(),relation()]}
}
// The two captains share relation zero when they rule the same kingdom.
// The city's residents keep their identity after the flag changes hands.
export function independentCity(t:FrontierTown|undefined):t is FrontierTown & {city:CityState}{
  return !!t?.city && !t.city.annexed && t.owner===-1 && !t.orcs
}
export function cityRelation(t:FrontierTown|undefined,realm:Side){
  return independentCity(t)?t.city.relations[realm]:undefined
}
export function cityEnemy(b:Basin,town:number,captain:Side){
  return cityRelation(b.frontier?.towns[town],b.realms?captain:0)?.state==='war'
}
export function cityEmbargo(b:Basin,town:number,captain=b.game.seatId){
  return cityEnemy(b,town,captain)
}
function choices(t:FrontierTown,realm:Side,founded:boolean):CityOrder[]{
  const r=cityRelation(t,realm)
  if(!r?.known)return []
  const quote=(action:CityOrder['action'],price=0):CityOrder=>({action,price,town:t.id,revision:r.revision})
  if(r.state==='claim')return [quote('pay',r.price),quote('refuse')]
  if(r.state==='war')return [quote('truce',r.price)]
  return founded?[quote('declare')]:[]
}
export function cityChoices(f:Frame,t:FrontierTown):CityOrder[]{
  const j=f.basin?.journey
  return j&&f.outcome===null?choices(t,j.realms?.captain??0,j.founded):[]
}
export function validCityOrder(o:CityOrder,towns:number){
  return !!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===4&&
    Number.isInteger(o.town)&&o.town>=0&&o.town<towns&&Number.isSafeInteger(o.revision)&&o.revision>=0&&
    ['declare','pay','refuse','truce'].includes(o.action)&&Number.isSafeInteger(o.price)&&o.price>=0&&o.price<=100
}
function announce(b:Basin,t:FrontierTown,actor:Side,action:CityReport['action'],amount=0,until?:number){
  b.game.asCaptain(actor,()=>b.journey!.report({kind:'diplomacy',town:t.id,action,actor,amount,until}))
}
function setTerms(b:Basin,t:FrontierTown,r:CityRelation,actor:Side,action:CityReport['action']){
  const now=b.game.tick,paid=action==='pay'||action==='truce',cost=r.price
  r.revision++
  r.known=true
  r.since=now
  r.state=paid?'neutral':action==='claim'?'claim':'war'
  r.until=r.state==='claim'?now+60*60:0
  r.price=paid?0:r.state==='claim'?8:t.city!.kind==='harbor'?16:20
  if(paid)disbandWatch(b,t)
  else if(r.state==='war')advanceCityWatch(b,t)
  announce(b,t,actor,action,paid?cost:r.price,r.until||undefined)
}
// The first confirmed ambush is a diplomatic incident even if the raider
// later runs away. Two co-rulers cannot evade a previous claim by swapping.
export function provokeCity(b:Basin,town:number,captain:Side){
  const t=b.frontier?.towns[town],r=cityRelation(t,b.realms?captain:0)
  if(!t||!r)return false
  const repeat=r.state==='claim'||(r.lastRaid!==undefined&&b.game.tick-r.lastRaid<120*60)
  r.lastRaid=b.game.tick
  if(r.state!=='war')setTerms(b,t,r,captain,repeat?'repeat':'claim')
  return true
}
export function diplomacy(b:Basin,order:CityOrder){
  const g=b.game,j=b.journey,actor=g.seatId,realm=b.realms?actor:0
  if(!j?.opening||!b.frontier||!validCityOrder(order,b.frontier.towns.length)||g.outcome!==null)return false
  const t=b.frontier.towns[order.town],r=cityRelation(t,realm)
  if(!r||b.wilderness[t.wild]?.owner!==-1||j.pass?.expedition||!g.heroes[0].hp)return false
  // Revalidate the exact proposal. A late click may be a duplicate from
  // the other captain, or a ransom quoted before the ultimatum ran out.
  const quote=choices(t,realm,j.founded).find(o=>o.action===order.action&&o.revision===order.revision&&o.price===order.price)
  if(!quote||r.state==='claim'&&g.tick>=r.until){
    announce(b,t,actor,'changed')
    return true
  }
  const purse=j.nations.crown.view
  if(purse.coins<quote.price){
    announce(b,t,actor,'poor',quote.price-purse.coins)
    return true
  }
  purse.coins-=quote.price
  setTerms(b,t,r,actor,quote.action)
  return true
}
export function takeCity(b:Basin,t:FrontierTown){
  if(!t.city)return
  const actor=b.game.seatId
  t.city.annexed=true
  t.owner=0
  t.changed=b.game.tick
  t.recruits=t.enlisted=0
  t.orcs=false
  if(!b.realms){
    b.journey!.guilds.open(t)
    b.journey!.legion.pledge(t)
  }
  for(const r of t.city.relations){r.state='neutral';r.price=r.until=0;r.revision++}
  disbandWatch(b,t)
  announce(b,t,actor,'captured')
  b.game.signal(t,'pledge')
}
export function advanceCities(b:Basin){
  if(!b.borderlands||!b.journey?.opening||b.game.tick%6)return
  const g=b.game
  for(const t of b.frontier!.towns){
    if(!t.city)continue
    if(!independentCity(t)){
      if(t.city.watch)disbandWatch(b,t)
      t.city.annexed=true
      continue
    }
    advanceCityWatch(b,t)
    for(const realm of SIDES){
      if(realm&&!b.realms)break
      const r=t.city.relations[realm]
      if(!r.known){
        const met=g.fighters.some(h=>!h.side&&h.hp&&!h.away&&!h.back&&(!b.realms||g.ownerOf(h)===realm)&&dist2(h,t)<540**2)||
          g.asCaptain(realm,()=>b.survey[0].live(t))
        if(met){
          r.known=true
          announce(b,t,realm,'discovered')
        }
      }
      if(r.state==='claim'&&g.tick>=r.until)setTerms(b,t,r,realm,'expired')
    }
  }
}
