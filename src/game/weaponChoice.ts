import type { Blade, Hoard } from './treasures'

export type WeaponOffer={id:Blade;at:number}
export type WeaponDecision=WeaponOffer & {
  type:'weaponChoice';round:number;action:'equip'|'keep'|'later'
}
export const choiceTicks=15*60

// Every new weapon is safely in the bag before the view offers a swap.
// A timeout or a second find just leaves the previous one marked for later.
export function offerWeapon(v:Hoard,id:Blade,at:number) {
  v.offer={id,at}
  const pending=v.pending??=[]
  if(!pending.includes(id))pending.push(id)
}

export function reviewed(v:Hoard,id:Blade) {
  if(v.offer?.id===id)delete v.offer
  if(v.pending){
    v.pending=v.pending.filter(b=>b!==id)
    if(!v.pending.length)delete v.pending
  }
}

// Never apply a delayed click to another find or another captain's bag.
export function acceptsChoice(v:Hoard,m:WeaponDecision,tick:number) {
  const offer=v.offer
  return !!offer && m.id===offer.id && m.at===offer.at && tick>=offer.at &&
    tick-offer.at<choiceTicks && v.found.includes(offer.id) &&
    (m.action==='equip'||m.action==='keep'||m.action==='later')
}
