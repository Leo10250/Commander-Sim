import type { BasinView } from '../game/content'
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

// Only carts sent by players fly player colours. A neutral trader selling
// to a player, a refugee and a hired escort don't change the cart's owner.
export function wagonSeat(f:Frame,w:FrontierWagon):Side|undefined {
  if(w.requestedBy!==undefined)return w.requestedBy
  if(w.convoy)return w.convoy.owner
  if(w.kind==='refugees')return
  if(w.bannerSeat!==undefined)return w.bannerSeat
  const origin='origin' in w&&typeof w.origin==='number'?w.origin:w.returning?w.to:w.from
  return townSeat(f.basin?.frontier?.towns[origin],f.basin?.journey)??(w.blue?0:undefined)
}
export function mountainSeat(f:Frame,r:MountainRoad):Side|undefined {
  return r.convoy?.owner??r.bannerSeat??townSeat(f.basin?.frontier?.towns[r.town],f.basin?.journey)
}
