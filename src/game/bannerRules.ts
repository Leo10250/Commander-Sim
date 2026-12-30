import type { Kind } from './content'
import type { Vec } from './model'

// Slots refer to existing bodies in the player's army. A detachment on
// independent orders or a worker on duty is never counted in two columns.
export type BannerPost = {
  town:number // -1 for the royal camp
  role:Kind
  slots:number[]
  stationed:number // orders to stay or return home, including guards
  returning?:Vec & {count:number} // subset still outside the home perimeter
  guards:number // reserved for town/camp defense by a normal call
  marching:number // on their way to join or rally
  joined:number // reached commander or rallied at the flag
  deployed?:number // on separate battlefield orders, counted in assigned
  center:Vec
  captain?:string
  captainSlot?:number
  drill:number // fraction to next local batch
  nextBatch:number
  seconds:number // seconds to next batch
  paused?:'danger'|'full'|'population'|'defense'
}
export type BannersView = {
  posts:BannerPost[]
  detached:number[] // on station, rallying or marching separately from the main force
  homeSlots?:number[] // only garrisons and those returning to them
  party:number
  assigned:number // detachments and unavailable
  available:number // additional troops for a standard call
  marching:number
  joined:number
  rally?:Vec
  all:boolean
  active:boolean // at least one call is in effect
  note?:{at:number;town:number;kind:'trained'|'arrived'|'lost'|'ready'|'army';count:number}
}
export type BannerOrder =
  | {action:'call'|'home';town?:number}
  | {action:'all'}
  | {action:'rally';point:Vec}
  | {action:'captain';town:number;slot:number} // -1 to return the captain to the party

export const rosterSize=(v:BannersView)=>v.party+v.assigned+v.posts.reduce((n,p)=>n+p.slots.length,0)
export const headingHome=(v:BannersView)=>v.posts.reduce((n,p)=>n+(p.returning?.count??0),0)
