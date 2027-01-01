import { BANK } from './atlas'
import { FLIGHT_SPEED } from './dragonRider'
import type { JourneyView } from './journey'
import { isWater } from './map'
import { MID, RUN_SPEED, dist2, type Vec } from './model'

// All free escorts match the captain on the march. Leave unit-specific
// combat speeds, terrain and path finding to the caller.
export function escortPace(mount:number, moving:boolean, catchingUp:boolean){
  const speed=Math.max(RUN_SPEED,mount)
  return catchingUp?speed*1.45:moving?speed*(mount?1.08:1.1):0
}

// These views already account for which commander is in the saddle.
export function mountedSpeed(j?:Pick<JourneyView,'dragon'|'walking'|'harvest'>){
  return j?.dragon.mounted || j?.harvest?.flight!==undefined ? FLIGHT_SPEED :
    j?.walking?.aboard ? 149 : 0
}

// A flying rider may hover between bridges. Foot soldiers wait on their
// own bank until there is an actual destination across the river.
export function bankMeeting(u:Vec,rider:Vec){
  return {x:MID.x+(u.x<MID.x?-1:1)*(BANK+26),y:rider.y}
}
export function besideRider(u:Vec,h:Vec,freeze:boolean,radius=206,gaps?:readonly {y:number}[]){
  if(dist2(u,h)>radius**2)return false
  if(Math.abs(h.x-MID.x)>radius+BANK||(u.x-MID.x)*(h.x-MID.x)>=0)return true
  return !isWater({x:MID.x,y:h.y},freeze)&&!gaps?.some(g=>Math.abs(g.y-h.y)<64)
}
