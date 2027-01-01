import type { SiegeFront, SiegeReport } from '../game/captainSiege'
import { dist2, type Frame } from '../game/model'
import { say } from '../i18n'
import { townName } from './frontierText'
import type { Notice } from './roadReports'
import { companyName } from './companyIdentity'
import { occupationView } from './occupationText'

const history=()=>say('P → History · Siege report','P → 历程 · 攻城战报')
const orders=()=>say('P → Rival · Siege orders','P → 敌情 · 攻城军令')
const losses=(e:SiegeReport)=>e.event==='fallen'?
  say(e.left+' of '+e.sent+' still standing when the captain fell','队长倒下时，'+e.sent+' 人中还有 '+e.left+' 人在战斗'):
  say(e.left+' survived · '+(e.sent-e.left)+' lost','生还 '+e.left+' 人 · 损失 '+(e.sent-e.left)+' 人')

// Use confirmed events for both the receipt and its journal entry. In
// particular, a waiting order is not proof that the diversion succeeded.
export function siegeNotice(f:Frame,e:SiegeReport,archived=false):Notice {
  const towns=f.basin!.frontier!.towns,t=towns[e.town],town=townName(t)
  const {name,rival}=e
  const count=name+' · '+e.left+'/'+e.sent
  const lure=e.diversion!==undefined?townName(towns[e.diversion]):undefined
  const trial=f.basin!.journey?.conquest?.rival?.siege
  const bait=trial?.trial&&trial.diversion!==undefined?townName(towns[trial.diversion]):undefined
  const cancel=archived?undefined:say('Send aid or recall '+name+' · P → Rival','增援或召回 '+name+' · P → 敌情')
  switch(e.event){
    case 'rally':return {tone:'danger',title:say(name+' fell at '+town,name+' 倒在'+town),
      detail:say((e.lieutenant?.name??'The guard')+' is moving to recover the banner.',(e.lieutenant?.name??'近卫')+' 正赶去拾起军旗。'),
      extra:say(e.left+' of '+e.sent+' remain',e.sent+' 人中还有 '+e.left+' 人')}
    case 'succeeded':return {tone:'gold',title:say(name+' took command',name+' 接过指挥权'),
      detail:e.company!==undefined?companyName(e.company)+' · '+e.predecessor+' → '+name+' · '+town:
        say(name+' raised '+e.predecessor+'’s banner at '+town+'.',name+' 在'+town+'举起了 '+e.predecessor+' 的军旗。'),
      extra:e.decision==='withdraw'?say('“We’re too exposed. Get them out!”','“这样打太危险，掩护大家撤退！”'):
        e.decision==='regroup'?say('“Shields together! Then we advance.”','“靠拢举盾，随后推进！”'):
          say('“Hold the square. Finish the siege!”','“守住广场，拿下这座城！”')}
    case 'waiting':return {title:name+say(' · Awaiting the signal',' · 等待信号'),
      detail:say(e.sent+' ready to attack '+town,e.sent+' 人准备进攻'+town),
      extra:archived?undefined:bait?say('Scouts will signal when Rurik leaves.','侦察兵发现 Rurik 离城后会发信号。'):
        say('Draw out the guard or watch the convoy route.','引守军离城或侦察车队路线。')}
    case 'march':return rival?{title:bait&&lure?say('Your diversion worked','调虎离山成功'):say('The guard is away','守军已离城'),tone:'gold',
      detail:say(rival+' spotted '+(lure?'near '+lure:'on the road')+'. '+name+' marches on '+town+'.',
        '在'+(lure?lure+'附近':'商道上')+'发现 '+rival+'。'+name+' 向'+town+'进军。')}:
      {title:name+say(' marches on ',' 进攻')+town,detail:say(e.sent+' troops · Attacking immediately',e.sent+' 人 · 立即进攻')}
    case 'breach':return {title:name+say(' attacks the defenses',' 进攻城防'),
      detail:town+' · '+e.left+'/'+e.sent+say(' troops',' 人')}
    case 'capture':return {title:name+say(' reached the flag',' 已攻至旗帜下'),
      detail:say('Securing '+town+' · '+e.left+'/'+e.sent,'正占领'+town+' · '+e.left+'/'+e.sent+' 人')}
    case 'returning':return {tone:'danger',title:rival?say(rival+' is coming back',rival+' 正在回防'):say('Enemy relief spotted','发现敌方援军'),
      detail:town+' · '+count,extra:cancel}
    case 'danger':return {tone:'danger',title:name+say(' needs help at ',' 急需支援 · ')+town,
      detail:e.wounded!==undefined?say(name+' has '+e.wounded+' HP left · '+e.left+' troops',name+' 仅剩 '+e.wounded+' 生命 · '+e.left+' 人在战斗'):
        say(e.left+' of '+e.sent+' still fighting',e.sent+' 人出征，'+e.left+' 人仍在战斗'),extra:cancel}
    case 'retreat':return {tone:'danger',title:name+say(' is falling back',' 正在撤退'),
      detail:e.defender?say(e.defender+' held the line at '+town,e.defender+' 守住了'+town):town+' · '+count}
    case 'taken':return e.company!==undefined?{tone:'gold',title:companyName(e.company)+say(' took ',' 攻下')+town,
      detail:losses(e),extra:e.predecessor?say(name+' now leads '+e.predecessor+'’s survivors.',name+' 接过军旗，率领 '+e.predecessor+' 的旧部。'):
        say('Led by ','指挥官 · ')+name+(e.assisted?say(' with your help',' · 你参与了战斗'):'')}:
      {tone:'gold',title:(e.assisted?say('You and ','你与'):'')+name+say(' took ',' 攻下')+town,
      detail:losses(e),extra:e.predecessor?say(name+' finished the siege '+e.predecessor+' began.',name+' 完成了 '+e.predecessor+' 发起的围攻。'):
        t.culture==='forge'?say('The enemy can no longer ship iron from here.','敌军无法再从这里运出铁料。'):
        say('This town no longer supplies the enemy.','这座城镇已停止为敌军提供补给。')}
    case 'withdraw':return {tone:'danger',title:name+say(' withdrew from ',' 撤出')+town,
      detail:losses(e),extra:e.defender?say(e.defender+' was there to defend the town.',e.defender+' 亲自率军守城。'):
        say('The siege ended before the flag fell.','旗帜尚未夺下，攻城部队已撤退。')}
    case 'fallen':return {tone:'danger',title:name+say(' fell at ',' 战死于')+town,detail:losses(e)}
    case 'recalled':return {title:name+say(' recalled',' 已召回'),detail:town+' · '+losses(e)}
    case 'overridden':return {title:name+say(' has new orders',' 改派任务'),detail:say('Siege of '+town+' cancelled','已取消对'+town+'的围攻')}
    case 'closed':return {title:name+say(' stood down',' 已停止进攻'),detail:town+say(' is no longer a target',' 已不再是目标'),extra:losses(e)}
  }
}

// Only the trial starts with a designated second town. In Solo the player
// can make a different choice, so never replace a pin to an unrelated front.
export function siegeCard(f:Frame,s:SiegeFront,target?:string){
  const a=s.active,goal=a?.town??s.last?.town??s.target
  if(goal===undefined)return
  const trial=s.trial&&s.diversion!==undefined
  if(target!=='rival/'+goal&&!(trial&&(target==='conquest'||target==='rival/'+s.diversion)))return
  const towns=f.basin!.frontier!.towns,town=townName(towns[goal])
  const card=(head:string,title:string,detail:string,status:string,alarm=false)=>
    `<span class="rival-head" data-siege-front="${goal}">${head}<kbd>P</kbd></span><strong>${title}</strong>
      <small>${detail}</small><small class="war-status${alarm?' alarm':''}">${status}</small>`
  if(!a){
    const o=s.occupation
    if(o&&(!o.ended||f.tick-o.ended<12*60)){
      const view=occupationView(f,o)
      return card(companyName(o.color),view.action,view.detail,view.news,o.counter?.phase==='battle'||o.outcome==='lost')
    }
    if(s.last&&(s.brothers||trial||f.tick-s.last.at<600)){
      const result=siegeNotice(f,s.last)
      const outcome=s.last.event==='fallen'&&towns[goal].owner===0?
        say('Your troops secured the flag','你的部队夺下了旗帜'):s.last.event==='overridden'?result.detail:losses(s.last)
      return card(s.last.company!==undefined?companyName(s.last.company):say('Siege report','攻城战报'),result.title,outcome,s.brothers?say('P · Company records','P · 军团战史'):history())
    }
    if(s.brothers)return card(s.stags?say('Banners of the Enemy','敌军战旗'):s.price?say('The Price of Victory','胜利的代价'):s.eyes?say('Through Their Eyes','身临其境'):s.remembrance?say('In Their Memory','铭记英魂'):say('Brothers in Arms','并肩作战'),town,
      say('D · Ride east   3 · Charge','D · 向东行军   3 · 冲锋'),say('All troops · Pick a company','全军 · 选择战团'))
    if(trial)return card(say('Two fronts','两线作战'),say('Give '+s.name+' orders','向 '+s.name+' 下令'),
      say('Target · ','目标 · ')+town,orders())
    return
  }
  const head=a.name+' · '+a.left+'/'+a.sent
  if(a.handoff!==undefined)return card(head,say('Banner down','军旗倒下'),town,
    say('Rallying to '+a.lieutenant?.name,'正在向 '+a.lieutenant?.name+' 集结'),true)
  if(a.regroupUntil!==undefined&&a.decision==='regroup')return card(head,say('Regrouping','重新集结'),town,
    say('Shield line forming','正在组成盾墙'))
  if(a.phase==='retreat')return card(head,say('Falling back','撤退中'),town,
    a.defender?say(a.defender+' held the line',a.defender+' 守住了防线'):orders(),true)
  const lure=trial?towns[s.diversion!]:undefined
  let action=say('Attack another rival town','进攻另一座敌城')
  if(lure){
    const place=townName(lure),hero=f.heroes[0]
    const dx=lure.x-hero.x,dy=lure.y-hero.y
    const key=Math.abs(dx)>Math.abs(dy)?dx>0?'D':'A':dy>0?'S':'W'
    action=lure.owner===0?place+say(' is yours',' 已占领'):
      hero.order==='charge'&&dist2(hero,lure)<420**2?say('Fight the guards','迎战守军'):
      dist2(hero,lure)<310**2?say('3 · Charge the guards','3 · 冲击守军'):
      key==='S'?say('S · Ride south to '+place,'S · 南下前往'+place):key+say(' · Ride to ',' · 前往')+place
  }
  if(a.phase==='waiting'){
    const title=lure?(lure.owner===0?say('No signal yet','尚无信号'):say('Attack ','进攻')+townName(lure)):
      say('Draw out the guard','引开守军')
    const stalled=f.tick-a.since>30*60||lure?.owner===0
    const tip=stalled?say('P → Rival · 2 Strike now','P → 敌情 · 2 立即进攻'):
      trial?say('Draw Rurik out of ','引 Rurik 离开')+town:orders()
    return card(head+say(' waiting',' 待命'),title,action,tip)
  }
  const phase=a.phase==='march'?say('March on ','进军')+town:a.phase==='breach'?
    say('Breaching ','强攻')+town:town+' · '+Math.floor((a.progress??0)*100)+'%'
  const alert=a.returning!==undefined||a.warned!==undefined
  const note=a.returning!==undefined&&a.rival?say(a.rival+' is returning',a.rival+' 正在回防'):
    a.predecessor?say('Carrying '+a.predecessor+'’s banner','接过 '+a.predecessor+' 的军旗'):
    a.warned!==undefined?say('Siege force in danger','攻城部队告急'):
    a.rival?(trial?say('You drew out ','你已引开 ')+a.rival:say(a.rival+' left the town',a.rival+' 已离城')):say('Immediate assault','立即进攻')
  const status=alert?say('P → Rival · Recall ','P → 敌情 · 召回 ')+a.name:
    a.phase==='capture'?say('Securing the flag','正在夺旗'):
    lure&&lure.owner!==0&&a.rival?say('Keep fighting or 1 to regroup','继续战斗或按 1 重新集结'):lure?action:orders()
  return card(head,phase,note,status,alert)
}
