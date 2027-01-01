import type { Side } from './model'
import type { FrontierTown } from './frontier'
import type { PrincesView } from './princes'
import type { Find } from './treasures'
import type { Good } from './wealth'
import { cityRelation } from './cityStates'

// A house reuses its wagon. Bind the choice to one voyage and one load so
// a delayed order can never attack the next customer or settle a later claim.
export type RaidOrder={
  action:'raid'; merchant:number; voyage:number; from:number; town:number; cargo:Good
  city?:number; revision?:number
}
export type DisputeOrder={action:'pay'|'refuse'; id:number; price:number}
export type HighwayOrder=RaidOrder|DisputeOrder

export type RaidView={
  id:number; captain:Side; merchant:number; from:number; town:number; cargo:Good; at:number
  city?:number
  guards:number[]; witness?:number; spotted?:boolean; looted?:boolean
}
export type Dispute={
  id:number; captain:Side; merchant:number; town:number; state:'claim'|'war'|'settled'
  price:number; until:number; offenses:number; hunters?:number[]
  // Two co-rulers' raids can finish in the opposite order to their starts.
  otherRaid?:number
}
export type RaidRecord={
  kind:'robbery'; state:'attack'|'loot'|'reported'|'escaped'|'secret'|'aborted'
  town:number; name:string; city?:number; good?:Good; coins?:number; gift?:Find; guards?:number; delivered?:number; sold?:boolean
}

// No separate banner in co-rule. Both players see the same claim, may
// settle it from the same purse, and share any resulting restrictions.
export function tradeEmbargoed(t:FrontierTown|undefined,princes:PrincesView,tick:number,kingdom?:Side){
  if(!t)return false
  return cityRelation(t,kingdom??0)?.state==='war'||!!princes.disputes?.some(d=>d.town===t.id&&d.state==='war'&&tick<d.until&&
    (kingdom===undefined||d.captain===kingdom))
}
export type DisputeRecord={
  kind:'reprisal'; state:'claim'|'paid'|'war'|'peace'|'poor'
  town:number; name:string; price:number; until?:number; count?:number
}
