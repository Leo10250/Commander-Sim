import type { LegionView } from '../game/legion'
import type { Frame, Side, Vec } from '../game/model'
import { localSeat, partnerSeat } from './playerColors'

export type FieldStandard = {
  legion:LegionView
  seat?:Side
  bearer?:Vec & {moving?:boolean}
  mirror?:boolean
}

// A co-ruler can recover either banner. The carrier sets the position
// and stride, while the army that earned it keeps its colours. Project
// into each camera only after the heroes and ranks have been smoothed.
export function fieldStandards(f:Frame) {
  const j=f.basin?.journey, hero=f.heroes[0], partner=f.partner
  const place=(legion:LegionView,peer:boolean):FieldStandard=>{
    const seat=partner?(peer?partnerSeat(f):localSeat(f)):undefined
    const holder=peer?!j?.carryingPartnerStandard:!!j?.partnerStandard
    const slot=legion.captain
    const soldier=slot<0?undefined:hero.slot===slot?hero:partner?.slot===slot?partner:f.armies[0][slot]
    const bearer=legion.carried?(holder?partner:hero):legion.fallen??(soldier?.hp?soldier:undefined)
    return {legion,seat,bearer}
  }
  const own=j?.standard&&place(j.standard,false)
  const peer=partner&&!j?.realms&&j?.partnerLegion?place(j.partnerLegion,true):undefined
  // Two dropped banners can occupy the very same tile. Fly the yellow
  // one to the right on both clients, including after a double recovery.
  if(own?.bearer&&peer?.bearer&&Math.abs(own.bearer.x-peer.bearer.x)<58&&
      Math.abs(own.bearer.y-peer.bearer.y)<96){
    const right=own.bearer.x===peer.bearer.x?own.seat===1:own.bearer.x>peer.bearer.x
    if(right)own.mirror=true
    else peer.mirror=true
  }
  return {own,peer}
}
