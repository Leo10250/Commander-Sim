import type { Kind } from './content'
import type { Vec } from './model'

export type Company = Vec & {
  town:number
  slots:number[]
  count:number
  units:Partial<Record<Kind,number>>
  eta:number // estimated seconds to the commander or rally flag
  teacher?:string
  medicine?:boolean
}
export type Blockade = Vec & {
  town:number
  count:number // troops waiting at this post
  patrol:number // soldiers currently clearing the road
  canPatrol:boolean
  patrolSize?:number
}
export type ArmySupport = {
  columns:Company[]
  blocks:Blockade[]
  trial?:boolean
}

// Slots refer to existing bodies in the player's army. A detachment on
// independent orders or a worker on duty is never counted in two columns.
export type BannerPost = {
  town:number // -1 for the royal camp
  role:Kind
  slots:number[]
  stationed:number // orders to stay or return home, including guards
  returning?:Vec & {count:number} // subset still outside the home perimeter
  guards:number // reserved for town/camp defense by a normal call
  atFlag?:number // actual ground troops in the capture circle
  minimum?:number // desired regulars, including future recruits, captain additional
  manual?:boolean
  capacity?:number // available now, not a limit on the standing target
  marching:number // on their way to join or rally
  joined:number // reached commander or rallied at the flag
  deployed?:number // on separate battlefield orders, counted in assigned
  center:Vec
  captain?:string
  captainSlot?:number
  watchOfficer?:{slot:number;serial:number;name:string}
  calls?:{name:string;serial:number;slots:number[];blocked?:'danger'|'road'|'watch'|'busy'}[]
  reliefReserve?:number
  drill:number // fraction to next local batch
  nextBatch:number
  seconds:number // seconds to next batch
  paused?:'danger'|'full'|'population'|'defense'
  resting?:boolean
  reason?:'danger'|'blocked'|'orders'|'gathering'
  departIn?:number
}
export type BannersView = {
  recruitment?:import('./recruitmentPlan').RecruitmentView
  posts:BannerPost[]
  detached:number[] // on station, rallying or marching separately from the main force
  homeSlots?:number[] // only garrisons and those returning to them
  party:number
  assigned:number // detachments and unavailable
  available:number // additional troops for a standard call
  summons?:{count:number;home:boolean;returning:number;deployed?:number} // deployed summons are also counted in assigned
  marching:number
  joined:number
  rally?:Vec
  all:boolean
  mode?:'party'|'lead'|'all'
  support?:ArmySupport
  active:boolean // at least one call is in effect
  note?:{at:number;town:number;kind:'trained'|'arrived'|'lost'|'ready'|'army';count:number}
}
export type RaidBend='crossing'|'downstream'
export type BannerOrder =
  | {action:'recruitment';goals:import('./recruitmentPlan').RecruitGoal[]}
  | {action:'garrison';town:number;count:number|'auto'|'more'|'less'}
  | {action:'reinforce';town:number;enabled:boolean}
  | {action:'tide';town:number;regroup?:boolean}
  | import('./offensive').OffensiveOrder
  | {action:'stance';town:number;order:import('./initiativeTypes').StandingOrder}
  | {action:'callCompany';town:number;serial:number;count:number}
  | {action:'recallRelief';town:number}
  | {action:'raid';wagon:number;standing:boolean;bend?:RaidBend}
  | import('./captainSiege').SiegeOrder
  | {action:'recallRaid'}
  | {action:'patrol';town:number}
  | {action:'call'|'home';town?:number}
  | {action:'all'}
  | {action:'rally';point:Vec}
  | {action:'captain';town:number;slot:number} // -1 to return the captain to the party

export const fieldSummons=(v?:BannersView)=>v?.summons&&!v.summons.home?v.summons.count:0
export const homeSummons=(v:BannersView)=>v.summons?.home?v.summons.count:0
export const rosterSize=(v:BannersView)=>v.party+v.assigned+(v.summons?.count??0)-(v.summons?.deployed??0)+v.posts.reduce((n,p)=>n+p.slots.length,0)
export const headingHome=(v:BannersView)=>v.posts.reduce((n,p)=>n+(p.returning?.count??0),v.summons?.returning??0)
