import type { Side } from './model'
import type { Find } from './treasures'
import type { Good } from './wealth'

// A house reuses its wagon. Bind the choice to one voyage and one load so
// a delayed order can never attack the next customer or settle a later claim.
export type RaidOrder={
  action:'raid'; merchant:number; voyage:number; from:number; town:number; cargo:Good
}
export type DisputeOrder={action:'pay'|'refuse'; id:number; price:number}
export type HighwayOrder=RaidOrder|DisputeOrder

export type RaidView={
  id:number; captain:Side; merchant:number; from:number; town:number; cargo:Good; at:number
  guards:number[]; witness?:number; spotted?:boolean; looted?:boolean
}
export type Dispute={
  id:number; captain:Side; merchant:number; town:number; state:'claim'|'war'|'settled'
  price:number; until:number; offenses:number; hunters?:number[]
}
export type RaidRecord={
  kind:'robbery'; state:'attack'|'loot'|'reported'|'escaped'|'secret'|'aborted'
  town:number; name:string; good?:Good; coins?:number; gift?:Find; guards?:number; delivered?:number; sold?:boolean
}
export type DisputeRecord={
  kind:'reprisal'; state:'claim'|'paid'|'war'|'peace'|'poor'
  town:number; name:string; price:number; until?:number; count?:number
}
