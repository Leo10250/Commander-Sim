import { worksite, type Ware } from '../game/estateRules'
import type { Frame } from '../game/model'
import { say, zh } from '../i18n'
import type { FieldAction } from './fieldActions'
import { locality, regionName } from './regions'
import { requestSupply, supplyTrail } from './supplyRoutes'
import { goodName } from './wealthNames'

// A regional hint is useful even before the first deposit is discovered.
// It is deliberately not a pin to an unseen cell or an unvisited market.
export function sourceTip(g:Ware){
  const area={glass:'taiga',storm:'copper',spores:'fen',fruit:'orchard'} as const
  switch(g){
    case 'timber':return say('Chop a tree','靠近树木伐木')
    case 'steel':return say('Mine a rock','靠近岩石采矿')
    case 'scale':return say('Buy salvaged drake scales','到城镇购买回收的龙鳞')
    case 'scrap':return say('Buy metal salvaged from wrecks','残骸回收 · 到城镇购买')
    default:return say('Explore ','探索')+regionName(area[g],zh)
  }
}

export type MaterialGuide={town?:number;source:string;action?:FieldAction}

// A town that needs stock cannot solve its shortage by selling that stock
// to the player. Bring back a carried unit before sending the player to gather more.
export function materialGuide(f:Frame,g:Ware,town?:number):MaterialGuide{
  const b=f.basin!,t=town===undefined?undefined:b.frontier!.towns[town]
  const farm=t&&b.journey!.opening?.estate?.farms.find(q=>q.town===t.id)
  const home=t&&!worksite(f.heroes[0],t,farm)?supplyTrail(f,'supply/return/'+town+'/'+g):undefined
  const offer=home?{path:home,label:say('Return to ','返回')+home.mark}:requestSupply(f,g,undefined,town)
  const path=offer.path
  if(!path?.target)return {town,source:offer.unknown?sourceTip(g):offer.label}
  const source=home?offer.label:path.target.includes('/tree/')?say('Chop a tree','树木 · 伐木'):
    path.target.includes('/rock/')?say('Mine a rock','岩石 · 采矿'):
    path.target.includes('/field/')&&path.place?locality(path.place,zh)+say(' · Gather',' · 采集'):offer.label
  return {town,source,action:{id:'findSupply',label:offer.label,track:path.target}}
}

export function guideMarkup(g:Ware,guide:MaterialGuide,row=false){
  const {town,source,action}=guide
  if(!action)return '<span class="material-hint">'+source+'</span>'
  const label=say('Guide','引路'),name=label+' · '+goodName(g)+' · '+source
  const dest=town===undefined?'':' data-guide-town="'+town+'"'
  return '<button data-guide="'+g+'"'+dest+' aria-label="'+name+'" title="'+name+'">'+
    (row?'<span>'+source+'</span>':'')+'<b>'+label+' ↗</b></button>'
}

export const guideButton=(f:Frame,g:Ware,town?:number)=>guideMarkup(g,materialGuide(f,g,town))
