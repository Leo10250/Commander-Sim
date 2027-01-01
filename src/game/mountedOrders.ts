import { BANK } from './atlas'
import { FLIGHT_SPEED } from './dragonRider'
import type { JourneyView } from './journey'
import { isWater } from './map'
import { MID, dist2, type Vec } from './model'

// Fill the rear arc in pairs, then widen the next rank by two places.
// The same captain's first few troops always keep the same slots as the
// company grows. Aiming without walking never rotates the formation.
const followers: (Vec & { radius: number })[] = []
export function summonSlot(index: number) {
  if (followers[index]) return followers[index]
  let row = 0, seats = 8, position = index
  while (position >= seats) {
    position -= seats
    seats += 2
    row++
  }
  const angle = ((position >> 1) + .5) * Math.PI / seats * (position % 2 ? -1 : 1)
  const radius = 84 + 26 * row
  return followers[index] = { x: -Math.cos(angle)*radius, y: Math.sin(angle)*radius, radius }
}
export function summonStation(center: Vec, direction: Vec, index: number) {
  const slot = summonSlot(index)
  const length = Math.hypot(direction.x,direction.y)
  const x = length ? direction.x / length : 1, y = length ? direction.y / length : 0
  return { x:center.x + x*slot.x - y*slot.y, y:center.y + x*slot.y + y*slot.x }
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
