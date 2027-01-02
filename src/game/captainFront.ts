import type { Basin } from './basin'
import type { RivalView } from './rivalEconomy'
import type { Tide } from './tide'
import type { Operation } from './offensive'
import type { FrontierTown } from './frontier'
import { watchKey } from './initiativeTypes'

// Each player gets the same enemy, iron stock, soldiers and clock. Only
// the orders issued to that player's own veterans change with the seat.
const personal=['stagedRaid','raider','raid','raidHistory','raidMeeting','siege','offensive'] as const
const supports=['support','supportCount','supportColor','post','ordered','detachment','regrouped'] as const
type Wing=Pick<Tide,typeof supports[number]>
export type CaptainFront=Pick<RivalView,typeof personal[number]>&{
  operation?:Operation
  rivalries?:import('./rivalry').Encounter[]
  counter?:{tide:Tide;wing:Wing}
}

function swap<T,K extends keyof T>(a:T,b:Pick<T,K>,key:K){
  const value=a[key]
  a[key]=b[key]
  b[key]=value
}

export function exchangeFront(b:Basin,v:RivalView,other:CaptainFront){
  swap(b.journey!,other,'operation')
  for(const key of personal)swap(v,other,key)
  // The red watch learns from both rulers. A ruler's journal only keeps
  // the encounters their own officers had with that watch.
  if(b.realms&&v.initiative)swap(v.initiative,other,'rivalries')
  const tide=v.tide
  if(tide){
    if(other.counter?.tide!==tide)other.counter={tide,wing:{supportCount:0}}
    for(const key of supports)swap(tide,other.counter.wing,key)
  }else delete other.counter
}

export function holdsTown(b:Basin,t:FrontierTown){
  return t.owner===0&&(!b.realms||b.realms.held(t))
}

export function ownsFighter(b:Basin,slot:number){
  return !b.game.partner||b.units(0)[slot]?.captain===b.game.seatId
}

export function campaignView(b:Basin){
  const source=b.journey!.conquest,invasion=source?.invasion
  const defender=invasion&&(invasion.defender??b.realms?.owner(b.frontier!.towns[invasion.town]))
  let war=source&&defender!==undefined&&defender!==b.game.seatId?{...source,invasion:undefined}:source
  if(war?.lost.length&&b.game.kingdoms==='peace'){
    // Retain the history of a captured town, but do not offer a military
    // reconquest of an ally's holding in the field journal.
    war={...war,lost:war.lost.filter(q=>b.realms!.owner(b.frontier!.towns[q.town])===undefined)}
  }
  const rival=war?.rival,a=rival?.initiative
  if(!b.game.partner||!war||!rival||!a)return war
  const ours=(r:{side:number;commander?:number})=>r.side===1||(r.commander??0)===b.game.seatId
  const orders:typeof a.orders={}
  for(const p of b.journey!.banners!.commandPosts){
    const slot=p.captainSlot??p.watchOfficer?.slot,order=a.orders[watchKey(b,p.town)]
    if(slot!==undefined&&ownsFighter(b,slot)&&order)orders[p.town]=order
  }
  return {...war,rival:{...rival,initiative:{...a,orders,active:a.active.filter(ours),
    history:b.realms?a.history.filter(ours):a.history,experience:undefined}}}
}
