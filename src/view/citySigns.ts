import { cityRelation } from '../game/cityStates'
import type { FrontierTown } from '../game/frontier'
import type { JourneyView } from '../game/journey'
import type { Frame,Side } from '../game/model'
import { visibility } from '../game/vision'
import { say } from '../i18n'
import { cityStyle } from './cityArt'

export function relations(t:FrontierTown|undefined,j?:JourneyView){
  return cityRelation(t,j?.realms?.captain??0)
}

// A distant ultimatum puts the sender on the map. It does not reveal
// the garrison, roads or terrain that a scout has yet to visit.
export function knownTown(f:Frame,t:FrontierTown,side:Side=0){
  return !!visibility(f,side,t)||(!side&&!!relations(t,f.basin?.journey)?.known)
}

export function cityAlert(t:FrontierTown,j?:JourneyView){
  const status=relations(t,j)?.state
  return status==='neutral'?undefined:status
}

export function civicColor(t:FrontierTown,j?:JourneyView){
  const state=cityAlert(t,j)
  return state==='war'?'#ff8163':state==='claim'?'#ffd45c':cityStyle[t.city!.kind].light
}

export function cityStatus(t:FrontierTown,j?:JourneyView){
  const state=cityAlert(t,j)
  return state==='war'?say('At war','交战中'):state==='claim'?say('Demand for payment','索赔中'):
    say('Independent city','独立城邦')
}

export function cityNews(f:Frame,t:FrontierTown){
  const j=f.basin?.journey,r=relations(t,j)
  if(!r)return
  if(r.state==='claim'){
    const seconds=Math.max(0,Math.ceil((r.until-f.tick)/60))
    return say('Pay '+r.price+' coins within '+seconds+'s or face war',
      seconds+' 秒内赔偿 '+r.price+' 金币，否则开战')
  }
  if(visibility(f,0,t)!==2)return say('Send scouts for news','派斥候查看近况')
  if(r.state==='war')return t.city!.guards?
    say('Defeat guards ×','击败守军 ×')+t.city!.guards:
    say('Hold the flag for 4s','守旗 4 秒')
  return say('At peace · Open to trade','和平往来 · 可通商')
}
