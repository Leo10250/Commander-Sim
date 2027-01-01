import type { Offensive } from '../game/offensive'
import { dist2, type Frame } from '../game/model'
import { say } from '../i18n'
import { postName } from './reinforcementText'

export function wingStatus(f:Frame,o:Offensive){
  if(o.wing==='lost')return say('Wing lost','援军战败')
  if(o.wing==='overridden')return say('Reassigned','已改派')
  if(o.wing==='return')return say('Returning','正在归队')
  if(o.wing==='holding')return say('Holding the line','坚守阵地')
  if(o.wing==='engaged')return say('In combat','交战中')
  if(o.screening)return say('Moving to intercept','正前往拦截')
  return say('March to ','行军至')+postName(f,o.main)
}

export function flankStatus(f:Frame,o:Offensive){
  const siege=f.basin!.journey!.conquest!.rival!.siege
  if(o.flankTaken)return say('Taken','已占领')
  if(o.flankEnded)return say('Attack ended','进攻结束')
  const d=siege?.active
  if(d?.town===o.flank){
    if(d.handoff!==undefined)return say('Banner down','军旗倒下')
    if(d.phase==='retreat')return say('Falling back','撤退中')
    if(d.phase==='capture')return say('Taking flag','占领中')+' '+Math.floor((d.progress??0)*100)+'%'
    if(d.phase==='breach')return say('At the walls','攻城中')
  }
  return say('Attack ','进攻')+postName(f,o.flank)
}

export function mainStatus(f:Frame,o:Offensive){
  const target=f.basin!.frontier!.towns[o.main],name=postName(f,o.main)
  if(o.mainTaken)return name+say(' taken',' 已占领')
  const h=f.heroes[0],dx=target.x-h.x,dy=target.y-h.y
  const key=Math.abs(dx)>Math.abs(dy)?dx>0?'D':'A':dy>0?'S':'W'
  if(dist2(target,h)>430**2)return key+say(' · Ride to ',' · 前往')+name
  const site=target.site>=0?f.basin!.sites[target.site]:f.basin!.wilderness?.[target.wild]
  const claim=site&&('raising' in site?site.raising:site.claim)===0?Math.floor(site.progress*100):0
  if(claim)return say('Hold the flag','坚守旗帜')+' · '+claim+'%'
  return h.order==='charge'?say('Take the flag','夺取旗帜'):say('3 · Charge at ','3 · 冲击')+name
}

export function reliefStatus(f:Frame,o:Offensive){
  const town=postName(f,o.reliefTown??o.main)
  const contact=o.interceptedBy&&o.engagedSeconds?say(
    o.interceptedBy+' fought the reserve for '+o.engagedSeconds+'s.',
    o.interceptedBy+' 与敌方援军交战 '+o.engagedSeconds+' 秒。'):''
  if(o.phase==='ended'){
    const support=o.joined?say(o.joined+' reached your line.',o.joined+' 名援军抵达主力阵地。'):''
    if(contact||support)return [contact,support].filter(Boolean).join(' ')
  }
  switch(o.relief){
    case 'spotted':return say('Enemy relief heading for '+town,'敌军正增援'+town)
    case 'blocked':return o.engaging?say('Fighting on the road to '+town,'正在通往'+town+'的道路上交战')+' · '+o.engagedSeconds+'s':contact
    case 'arrived':return [contact,say('Enemy relief reached '+town,'敌军已增援'+town)].filter(Boolean).join(' ')
    case 'repelled':return say('Enemy relief driven back','敌方援军已被击退')
  }
  return ''
}

export function offensiveResult(o:Offensive){
  switch(o.result){
    case 'victory':return say('Both towns taken','两城皆克')
    case 'partial':return say('One town taken','攻下一城')
    case 'cancelled':return say('Offensive called off','攻势已取消')
    default:return say('Offensive repelled','攻势受挫')
  }
}
