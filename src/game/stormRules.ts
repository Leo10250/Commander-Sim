import type { WorldEvent } from './content'
import { dist2, type Side, type Vec } from './model'

export const SEAL_RADIUS=108
export const SEAL_SECONDS=4
export const SEAL_CREDIT_SECONDS=1
export const SEAL_STEPS=30
export type StormRoad={
  from:number;town:number
  // Surveyed itinerary at the warning. No live carts, troop positions
  // or information about rival cargo is needed by the map.
  path:Vec[]
  worked:[number,number]
}
export type StormReport={
  kind:'roadStorm';from:number;town:number;expired?:true
  reward?:number;captain?:Side
}
export function sealAt(e:WorldEvent|null|undefined,at:Vec){
  return e?.storm?e.points.findIndex(p=>dist2(p,at)<1):-1
}
export function stormStops(e:WorldEvent|null,from:number,to:number){
  return !!(e?.active&&e.storm?.some(r=>
    r.from===from&&r.town===to||r.town===from&&r.from===to))
}
