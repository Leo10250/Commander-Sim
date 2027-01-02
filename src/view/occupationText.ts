import type { Frame } from '../game/model'
import type { Occupation, OccupationReport } from '../game/occupation'
import { say } from '../i18n'
import { companyBadge,companyName } from './companyIdentity'
import { postName } from './reinforcementText'
import type { Notice } from './roadReports'

function tally(o:Occupation|OccupationReport){
  const losses=o.survivors+o.joined-o.left
  if(losses>0)return say(o.survivors+' survived · '+o.joined+' joined · '+losses+' lost · '+o.left+' left',
    o.survivors+' 人幸存 · 新增 '+o.joined+' 人 · 减员 '+losses+' 人 · 余 '+o.left+' 人')
  return say(o.survivors+' survivors · '+o.joined+' joined · '+o.left+' standing',
    o.survivors+' 人幸存 · '+o.joined+' 人入队 · '+o.left+' 人在阵')
}

export function occupationNotice(f:Frame,o:OccupationReport):Notice{
  const {name,event,resident,rival=say('The enemy','敌军'),color}=o,art=companyBadge(color)
  const town=postName(f,o.town),home=postName(f,o.home)
  const detail=o.recalled?say('Guard recalled','守军已召回'):tally(o)
  switch(event){
    case 'post':return {art,title:say(name+' holds '+town,name+' 驻守'+town),detail,
      extra:resident?say('“Can you stay if they come back?” — '+resident,'“要是他们回来，你们还会在吗？” —— '+resident):undefined}
    case 'sent':return {art,title:say(home+' sends relief',home+' 派出援军'),
      detail:say(o.sent+' recruits carrying supplies to '+town,o.sent+' 名新兵带着物资前往'+town)}
    case 'cut':return {art,tone:'danger',title:say('Relief cut off','增援受阻'),detail:home+' → '+town}
    case 'arrived':return {art,title:say(o.joined+' joined the '+companyName(color),o.joined+' 人加入'+companyName(color)),
      detail:say('Supplies reached '+town+' · Wounded treated','物资送达'+town+' · 已救治伤员'),extra:detail}
    case 'repaired':return {art,title:say(town+' rebuilt its defenses',town+' 修复了城防'),
      detail:resident?say('“We used the timber you sent.” — '+resident,'“你们送来的木料派上用场了。” —— '+resident):home+' → '+town}
    case 'warning':return {art,tone:'danger',title:say(town+' expects a counterattack',town+' 预警 · 敌军可能反攻'),detail,
      extra:say('Ride to the flag now or watch the defense.','立即赶往军旗增援，或观战守城。')}
    case 'attack':return {art,tone:'danger',title:say(rival+' attacks '+town,rival+' 反攻'+town),detail,
      extra:say('Ride to the flag or watch from the Legion page.','赶往军旗处增援，或在军团页观战。')}
    case 'recall':return {art,title:say('Guard recalled','守军已召回'),detail:say(town+' must hold on its own.',town+' 必须独自防守。')}
    case 'lost':return {art,tone:'danger',title:say(town+' fell',town+' 失守'),detail}
    case 'held':return {art,tone:'gold',title:say(town+' held',town+' 守住了'),detail,
      extra:o.firstSeen&&o.rival&&o.firstSeen!==o.rival?
        o.firstSeen+' → '+o.rival+say(' · Counterattack repelled',' · 反攻被击退'):
        say(rival+'’s counterattack failed.',rival+' 的反攻失败了。')}
    case 'withdrew':return {art,title:say(rival+' withdrew',rival+' 已撤军'),detail:town+' · '+detail}
    case 'secured':return {art,title:say(town+' secured',town+' 已站稳脚跟'),detail}
  }
}

// The field camera, objective and order book describe the same phase.
// A scout's warning never reveals enemy positions or unseen casualties.
export function occupationView(f:Frame,o:Occupation){
  const town=postName(f,o.town),home=postName(f,o.home),r=o.counter
  const hold=say('Hold ','守卫')+town
  if(o.outcome){
    const result=occupationNotice(f,{...o,kind:'occupation',event:o.outcome})
    return {action:result.title,detail:result.detail,news:result.extra??say('Survivors resume their orders','幸存者返回原岗位')}
  }
  const leader=o.rival??say('The enemy','敌军')
  if(r?.phase==='battle')return {action:say(leader+' attacks '+town,leader+' 反攻'+town),
    detail:o.recalled?say('Guard recalled','守军已召回'):tally(o),news:say('Counterattack · Defend the flag','敌军反攻 · 守住军旗')}
  if(o.recalled)return {action:town,detail:say('Guard recalled','守军已召回'),news:say('The town must hold alone','城镇将独自防守')}
  const warning=r?say(leader+' may return',leader+' 可能反攻'):say('Secure the town','巩固防线')
  if(r?.phase==='march')return {action:hold,detail:tally(o),news:r.seen!==undefined&&f.tick-r.seen<3*60?
    say(leader+' spotted · Strike now or defend the flag',leader+' 已现身 · 立即出击或坚守军旗'):
    say('Prepare for a counterattack','准备迎击反攻')}
  if(o.cut)return {action:hold,detail:say('Relief cut off','增援受阻'),news:warning}
  if(o.delivered){
    const news=o.repaired?o.resident?say('“The defenses are ready.” — '+o.resident,'“城防修好了。” —— '+o.resident):say('Defenses restored','城防已修复'):
      o.fort===undefined?warning:o.work>=720?say('Waiting for a safe moment to repair','等待安全时机修复城防'):
      say('Rebuilding defenses · '+Math.floor(o.work/7.2)+'%','修复城防 · '+Math.floor(o.work/7.2)+'%')
    return {action:hold,detail:tally(o),news,progress:o.fort!==undefined&&!o.repaired?Math.min(1,o.work/720):undefined}
  }
  if(o.relief){
    const p=f.basin!.teams[0].squads[o.relief.group-1]?.center
    const t=f.basin!.frontier!.towns[o.town],a=f.basin!.frontier!.towns[o.home]
    const distance=p?Math.hypot(t.x-p.x,t.y-p.y):undefined
    return {action:home+' → '+town,detail:say(o.sent+' recruits carrying supplies',o.sent+' 名新兵护送物资'),
      news:say(o.name+' holds with '+o.left+' soldiers',o.name+' 率 '+o.left+' 名士兵坚守'),
      progress:distance===undefined?undefined:Math.max(0,1-distance/Math.max(1,Math.hypot(t.x-a.x,t.y-a.y)))}
  }
  return {action:hold,detail:say(o.left+' soldiers · '+warning,o.left+' 名士兵 · '+warning),
    news:o.survivors>=24?say('Guard at full strength','守军兵力充足'):
      o.elapsed<=30*60?say('Calling for aid from ','请求增援 · ')+home:say('No relief available','暂无援军')}
}

export function defenseOrders(f:Frame,o:Occupation){
  const view=occupationView(f,o)
  const recall=!o.outcome&&!o.recalled?`<div class="siege-actions"><button data-banner="siege" data-siege="recallGuard" data-at="${o.at}">
    <b>${say('Recall the Guard','召回守军')}</b><small>${say('Leave the town to defend itself','让城镇独自防守')}</small></button></div>`:''
  return `<div class="siege-orders"><div class="siege-heading">${companyName(o.color)} · ${view.action}</div>
    <div class="siege-hint">${view.detail}<br>${view.news}</div>${recall}</div>`
}
