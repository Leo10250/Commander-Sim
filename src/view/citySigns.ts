import { cityRelation, independentCity } from '../game/cityStates'
import type { FrontierTown } from '../game/frontier'
import type { Mob } from '../game/content'
import type { JourneyView } from '../game/journey'
import { TILT, type Frame, type Side } from '../game/model'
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
  if(!independentCity(t))return ''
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

// Civil colours stay on the shield. Red points belong only to guards
// whom the local commander can actually fight, even on a shared map.
export function cityGuardTell(g:CanvasRenderingContext2D,f:Frame,m:Mob,x=m.x,y=m.y*TILT){
  const town=m.cityGuard===undefined?undefined:f.basin?.frontier?.towns[m.cityGuard]
  if(!independentCity(town))return
  if(cityAlert(town,f.basin?.journey)!=='war')return cityStyle[town.city.kind].light
  g.save()
  g.translate(x,y)
  g.beginPath()
  g.moveTo(-5,4);g.lineTo(0,9);g.lineTo(5,4)
  g.lineJoin='round'
  g.lineWidth=5;g.strokeStyle='#271832';g.stroke()
  g.lineWidth=2.5;g.strokeStyle='#ff5950';g.stroke()
  if(m.citySwing!==undefined&&m.citySwing>f.tick){
    // Same cone and reach as the server's locked spear thrust.
    g.scale(1,TILT)
    const half=Math.acos(.18),start=m.dir-half,end=m.dir+half
    g.beginPath();g.arc(0,0,76,start,end)
    g.lineWidth=5;g.strokeStyle='#280e2488';g.stroke()
    g.lineWidth=2;g.strokeStyle='#ff6852';g.stroke()
    g.beginPath();g.arc(0,0,76,start,end-(m.citySwing-f.tick)*2*half/24)
    g.strokeStyle='#ffdf89';g.stroke()
  }
  g.restore()
}
