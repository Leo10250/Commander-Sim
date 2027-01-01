import { cityRelation, independentCity } from './cityStates'
import type { Basin } from './basin'
import type { BasinView } from './content'
import type { FrontierTown } from './frontier'

export type FlagRequirement = 'locked' | 'claim' | 'pledge' | 'transfer' | 'peace' | 'commander'

// Marching to a flag is always allowed. Only an automatic claim has a
// soldier quota. Keep the same distinction on the host and both maps.
export function flagRequirement(v:BasinView, target:number | FrontierTown):FlagRequirement | undefined {
  const j=v.journey
  if(!j)return
  const town=typeof target==='number'?v.frontier?.towns.find(t=>t.site===target):target
  const site=typeof target==='number'?target:target.site
  const owner=site>=0?v.sites[site]?.owner:town && v.wilderness?.[town.wild]?.owner
  if(owner===undefined)return
  const host='game' in v?v as Basin:undefined
  const mode=host?.game.kingdoms??j.realms?.mode
  if(owner===0){
    if(town && (host?.realms ? !host.realms.held(town) : j.realms?.otherTowns.includes(town.id)))
      return mode==='war'?'transfer':'peace'
    return
  }
  if(owner===-1&&independentCity(town)){
    const realm=host?.realms?host.game.seatId:j.realms?.captain??0
    return cityRelation(town,realm)?.state==='war'?undefined:'peace'
  }
  if(town && owner===-1){
    if(mode)return 'claim'
    if(!j.founded)return 'pledge'
  }
  // A company in split kingdoms can retake an AI stockade before coronation.
  if(!j.founded && !(mode && site<0 && owner===1))return 'locked'
}
// A flying detachment can escort the commander but never stand in for one.
export function marchRequirement(v:BasinView, site:number, ground:number) {
  if(!v.journey || site<0)return
  return flagRequirement(v,site) ?? (!ground && v.sites[site]?.owner!==0 ? 'commander' : undefined)
}
