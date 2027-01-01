import type { BasinView, Zone } from '../game/content'
import type { FrontierTown, FrontierWagon } from '../game/frontier'
import type { JourneyView } from '../game/journey'
import type { FlagDesign } from '../game/flagDesign'
import type { Frame, Side } from '../game/model'
import type { MountainRoad } from '../game/mountainRoad'

// A server seat never changes with the camera. A visitor also sees blue
// for the host. Keep the AI's red, healing green and enemy warnings distinct.
const blue = {
  seat:0 as const,
  base:'#2874ff', dark:'#153c9f', light:'#89dcff', edge:'#08172b',
  cloth:'#2874ff', shade:'#153c9f', ink:'#89dcff',
}
const yellow = {
  seat:1 as const,
  base:'#ffe42b', dark:'#8a7208', light:'#fff69d', edge:'#17172c',
  cloth:'#ffe42b', shade:'#8a7208', ink:'#ffeb52',
}
export const playerColor = (seat:number) => seat===1 ? yellow : blue
export const localSeat = (f:Frame):Side => f.basin?.journey?.realms?.captain ??
  f.basin?.journey?.people?.seat ?? (f.visiting ? 1 : 0)
export const partnerSeat = (f:Frame):Side => localSeat(f) ? 0 : 1

// Keep the physical owner and unit slot intact for flight and pose tracking.
export function alliedZone(f:Frame,me:Side,z:Zone){
  const realms=f.basin?.journey?.realms
  return z.owner===me && (realms?.mode!=='war'||z.captain===undefined||z.captain===realms.captain)
}

const shared = {base:'#2ee4ae', dark:'#075360', light:'#99ffdb'}
export const effectColor = (captain?:Side) => captain===undefined ? shared : playerColor(captain)

export function kingdomFlag(j:JourneyView|undefined,seat:Side):FlagDesign|undefined {
  return j?.realms&&j.realms.captain!==seat?j.realms.otherFlag:j?.founding?.flag
}

function territory(j:JourneyView|undefined,other:boolean|undefined):Side {
  const seat=j?.realms?.captain??0
  return other ? (seat ? 0 : 1) : seat
}
export function townSeat(t:FrontierTown|undefined,j?:JourneyView):Side|undefined {
  return t?.owner===0 ? territory(j,j?.realms?.otherTowns.includes(t.id)) : undefined
}
export function siteSeat(v:BasinView,index:number):Side|undefined {
  if(v.sites[index]?.owner!==0)return
  const r=v.journey?.realms
  if(!r?.otherSites&&r){
    const town=v.frontier?.towns.find(t=>t.site===index)
    if(town)return townSeat(town,v.journey)
  }
  return territory(v.journey,r?.otherSites?.includes(index))
}
export function postSeat(v:BasinView,index:number):Side|undefined {
  if(v.buildings[index]?.owner===0)return territory(v.journey,v.journey?.realms?.otherPosts.includes(index))
}
export function wildSeat(v:BasinView,index:number):Side|undefined {
  if(v.wilderness?.[index]?.owner===0)return territory(v.journey,v.journey?.realms?.otherWild.includes(index))
}

export type WagonBanner=Side|'enemy'|'shared'

// The supplier owns an ordinary shipment. Hiring an escort, receiving a
// delivery or carrying Winterglass arrows (w.blue) doesn't change its flag.
export function wagonBanner(f:Frame,w:FrontierWagon):WagonBanner|undefined {
  if(w.requestedBy!==undefined)return w.requestedBy
  if(w.convoy)return w.convoy.owner
  if(w.kind==='refugees')return
  const origin='origin' in w&&typeof w.origin==='number'?w.origin:w.returning?w.to:w.from
  const town=f.basin?.frontier?.towns[origin],j=f.basin?.journey
  const seat=w.bannerSeat??townSeat(town,j)
  if(seat===undefined)return town?.owner===1?'enemy':undefined
  return f.partner&&!j?.realms?'shared':seat
}
export function wagonSeat(f:Frame,w:FrontierWagon):Side|undefined {
  const banner=wagonBanner(f,w)
  return banner==='enemy'?undefined:banner==='shared'?0:banner
}
export function wagonFlag(f:Frame,banner?:WagonBanner) {
  if(banner!==undefined&&banner!=='enemy')return kingdomFlag(f.basin?.journey,banner==='shared'?0:banner)
}
export function mountainSeat(f:Frame,r:MountainRoad):Side|undefined {
  return r.convoy?.owner??r.bannerSeat??townSeat(f.basin?.frontier?.towns[r.town],f.basin?.journey)
}
