import type { InitiativeReport, ResponseReason } from '../game/initiativeTypes'
import type { Frame } from '../game/model'
import { say } from '../i18n'
import { postName } from './reinforcementText'
import { guardPlan } from './rivalryText'
import type { Notice } from './roadReports'

export function responseReason(reason:ResponseReason){
  switch(reason){
    case 'watch':return say('No troops to spare','守军不足，无法分兵')
    case 'busy':return say('Already on a mission','正在执行其他任务')
    case 'late':return say('Too far to reach in time','路程太远，来不及支援')
    case 'outnumbered':return say('Outnumbered','敌众我寡')
    case 'home':return say('Home under attack','驻地遇袭')
    case 'orders':return say('Holding by order','奉命坚守')
    case 'safe':return say('Threat passed','危机已解除')
  }
}

// Use the snapshot taken by the scouts. Never look up the rival's current
// orders, unobserved reinforcements or surviving strength for a report.
export function initiativeNotice(f:Frame,e:InitiativeReport,result?:'held'|'lost'):Notice {
  const town=postName(f,e.town)
  const site=e.crisis==='town'?town:town+say(' road','商道')
  const name=e.name
  if(e.side===1){
    const title=say('Rival · ','敌军 · ')+name
    if(e.event==='succession'&&e.handoff){
      const from=e.handoff.from
      return {title:say(from+' fell · '+name+' leads',from+' 倒下 · '+name+' 接任'),tone:'danger',
        detail:e.handoff.decision==='withdraw'?say('The watch is falling back from '+site,'守军正在撤离'+site):
          e.crisis==='convoy'?say('The watch is moving to cover the wagon','守军正在掩护车队'):
          say('The watch fights on at '+site,'守军继续驰援'+site)}
    }
    if(e.event==='missing'){
      const age=Math.max(1,Math.floor((f.tick-(e.lastSeenAt??e.at))/60))
      return {title:title+say(' out of sight',' 已离开视野'),
        detail:say('Last seen near '+site+' · '+age+'s ago',age+' 秒前最后目击于'+site+'附近')}
    }
    if(e.event==='withdraw'||e.event==='wounded'||e.event==='lost')return {
      title:title+(e.event==='wounded'?say(' wounded',' 负伤'):e.event==='lost'?say(' defeated',' 败退'):say(' withdrew',' 撤退')),detail:site}
    if(e.event==='held')return {title:title+(e.crisis==='convoy'?say(' saved the convoy',' 保住车队'):say(' held the line',' 守住阵地')),detail:site}
    if(e.event==='sighted'&&e.lesson)return {title:title+say(' spotted',' 现身'),tone:'danger',
      detail:site+' · '+guardPlan(e.lesson),
      extra:e.raider?say(name+' remembers '+e.raider+'’s raids · P → Rival',name+' 还记得 '+e.raider+' 的伏击 · P → 敌情'):undefined}
    return {title:title+say(' spotted',' 现身'),tone:'danger',
      detail:site+(e.crisis==='convoy'?say(' · Reinforcing the escort',' · 敌军增援车队'):'')}
  }
  const home=postName(f,e.home)
  const reason=e.reason?responseReason(e.reason):undefined
  const opposition=e.foes===undefined?'':say(' · '+e.foes+(e.foes===1?' enemy':' enemies'),' · 敌军 '+e.foes+' 人')
  const loss=e.sent-e.left
  const reassigned=e.reassigned??(e.event==='overridden'?e.left:0)
  const returning=e.left-reassigned
  const cost=say(loss+' lost · '+returning+' returning','损失 '+loss+' 人 · '+returning+' 人归队')+
    (reassigned?say(' · '+reassigned+' reassigned',' · '+reassigned+' 人改派'):'')
  const who=(e.assisted?say('You and ','你与'):'')+name
  const secured=e.crisis==='road'?say('Reinforcements can pass','援军可通行'):say('Town secured','城镇安全')
  const outcome=result==='held'?secured:result==='lost'?say('Town lost','城镇失守'):undefined
  switch(e.event){
    case 'sent':return {title:name+(e.crisis==='road'?say(' to clear ',' 疏通'):say(' to defend ',' 增援'))+site,
      detail:say(e.sent+' from '+home,home+' 派出 '+e.sent+' 人')+
        (e.eta===undefined?'':say(' · ETA '+e.eta+'s',' · 预计 '+e.eta+' 秒后抵达'))}
    case 'declined':return {title:name+say(' stayed in ',' 留守')+home,detail:site+' · '+(reason??responseReason('watch'))}
    case 'contact':return {title:name+say(' fighting at ',' 交战于')+site,detail:e.left+'/'+e.sent+say(' standing',' 人在战')+opposition}
    case 'danger':return {title:name+say(' needs help at ',' 急需支援 · ')+site,tone:'danger',
      detail:e.left+'/'+e.sent+say(' still standing',' 人仍在战斗')+opposition,extra:say('Tab → Command','Tab → 指挥')}
    case 'held':return {title:who+say(' held ',' 守住了')+site,detail:cost,tone:'gold',extra:secured}
    case 'lost':return {title:name+' · '+site+say(' lost',' 失守'),detail:cost,tone:'danger'}
    case 'withdraw':return {title:name+say(' withdrew from ',' 撤出')+site,detail:cost,
      extra:[reason,outcome].filter(Boolean).join(' · ')}
    case 'recalled':return {title:say(name+' recalled from '+site,name+' 已从'+site+'召回'),detail:cost}
    case 'overridden':return {title:name+say(' · New orders',' · 改派任务'),detail:site+' · '+cost}
    case 'fallen':return {title:name+say(' fell at ',' 阵亡于')+site,detail:cost,tone:'danger',extra:outcome}
    case 'wounded':return {title:name+say(' wounded at ',' 负伤于')+site,detail:cost,tone:'danger',extra:outcome}
    case 'sighted':
    case 'succession':
    case 'missing':return {title:name,detail:site}
  }
}
