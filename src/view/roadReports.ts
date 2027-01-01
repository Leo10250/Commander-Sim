import type { Frame } from '../game/model'
import type { Kind } from '../game/content'
import type { RoadRecord } from '../game/roadRecord'
import { occupationNotice } from './occupationText'
import { stormReport } from './stormText'
import { convoySpoils } from './convoyIntel'
import { enemyNotice } from './enemyBook'
import type { ProjectKind } from '../game/opening'
import { ESCORT_SHARE } from '../game/escortPay'
import { highwayNews } from './highwayStatus'
import { roadPower } from '../game/roadCombat'
import { ADVENTURE_RANKS } from '../game/skillRules'
import { healthCap, staminaCap } from '../game/vitals'
import { say,t } from '../i18n'
import { miniFigure } from './basinArt'
import { companyBadge,companyName } from './companyIdentity'
import { dashPerk,rankLabel,sourceName } from './combatCard'
import { homeland, projectArt } from './estateArt'
import { districtName,townName,townRank,traditionName } from './frontierText'
import { memoryNotice } from './memoryReports'
import { settlementPortrait, workerPortrait } from './settlementArt'
import { benefitText, localQuote, reasonText, roleName, useText, workName } from './settlementText'
import { firstService, legacyBenefit, legacyUse, teachingQuote } from './successionText'
import { duration } from './memoryText'
import { deedText,royalOrder } from './foundingText'
import { traditionSeal } from './kingdomStories'
import { crown, icon } from './icons'
import { hornUse } from './crownChoices'
import { kinName,kinSkill,revivalStage,stationed } from './kinNames'
import { kinArt } from './kinFigures'
import { blessing, godName, relicName } from './godNames'
import { godImage } from './godFigures'
import { hireReason, specialistSkill } from './recruitment'
import { RoadFeed } from './roadFeed'
import { actionHint } from './actionFeedback'
import { postName, supplyNote, unitSummary } from './reinforcementText'
import { itemIcon } from './treasureArt'
import { itemName,description } from './treasureText'
import { goodName } from './wealthNames'
import { peopleNews } from './peopleText'
import { estateNotice } from './estateText'
import { roadNews } from './mountainRoadText'
import { citadelNotice } from './citadelText'
import { moonNotice } from './moonText'
import { warNotice } from './conquestText'
import { marshalNotice } from './marshalText'
import { initiativeNotice } from './initiativeText'
import { siegeNotice } from './siegeReports'
import { bendName } from './raidOrders'
import { captainFigure, hallName, hallPurpose, hallTraining } from './stewardText'
import type { CaptainReport } from '../game/stewards'

export const roadFeed=new RoadFeed()
export const building = (kind:ProjectKind) => ({
  tower:say('Watchtower','箭塔'), barracks:say('Barracks','兵营'), infirmary:say('Infirmary','医馆'),
})[kind]
const time=(at:number)=>Math.floor(at/3600)+':'+String(Math.floor(at/60)%60).padStart(2,'0')
export type Notice={title:string; detail:string; art?:string; extra?:string; tone?:'gold'|'danger'}

export function notice(f:Frame,e:RoadRecord):Notice {
  const n=outcome(f,e)
  if(e.kind==='reinforce'&&e.state==='blocked'){
    const block=f.basin?.journey?.banners?.support?.blocks.find(b=>b.town===e.town)
    n.extra=block?.canPatrol?say('Tab → Army → Dispatch patrol','Tab → 军队 → 派出巡逻队'):
      say('Tab → Army · Find the road and clear it yourself','Tab → 军队 · 查看位置，亲自扫清道路')
  }
  if(e.credit) n.detail+=say(' · +1 deed',' · +1 功绩')+' ('+deedStep(e.credit)+')'
  return n
}

// Only the field copy counts down. The journal keeps the captain's original
// estimate, even if other dispatches delayed this one on screen.
export function dispatchNotice(f:Frame,e:RoadRecord):Notice {
  if(e.kind==='initiative'&&e.event==='sent'&&e.eta!==undefined){
    const eta=Math.max(1,e.eta-Math.floor((f.tick-e.at)/60))
    return notice(f,{...e,eta})
  }
  return notice(f,e)
}

function reinforcement(f:Frame,e:Extract<RoadRecord,{kind:'reinforce'}>):Notice{
  const town=postName(f,e.town),n=e.count
  const waiting=say(n+(n===1?' soldier waiting':' soldiers waiting'),n+' 名援军待命')
  if(e.state==='blocked')return {title:town+say(' · Road blocked',' · 道路受阻'),
    detail:waiting,art:icon('charge'),tone:'danger'}
  if(e.state==='patrol')return {title:town+say(' · Patrol dispatched',' · 巡逻队已出发'),
    detail:say(n+(n===1?' soldier is':' soldiers are')+' clearing the road.',n+' 名士兵正在清理道路。'),art:icon('hold')}
  if(e.state==='clear')return {title:town+say(' · Road clear',' · 道路畅通'),
    detail:e.patrol?say('Patrol finished. Troops resume their orders.','巡逻结束，士兵恢复原任务。'):
      say('Reinforcements can march again.','援军可以继续行军。'),art:icon('check'),tone:'gold',
    extra:e.losses?say(e.losses+(e.losses===1?' soldier lost on patrol':' soldiers lost on patrol'),'巡逻队损失 '+e.losses+' 人'):undefined}
  const units=unitSummary(e.units)
  if(e.state==='lost')return {title:town+(e.patrol?say(' · Patrol lost',' · 巡逻队覆没'):say(' · Reinforcements lost',' · 援军覆没')),
    detail:units||say('Lost on the road','在路上阵亡'),art:icon('charge'),tone:'danger'}
  const arrived=e.state==='joined'
  const heading=arrived?(e.flag?say(' at the flag',' 已到达集结点'):say(' joined you',' 已与你会合')):
    e.flag?say(' marching to the flag',' 正赶往集结点'):say(' on the way',' 正赶来支援')
  const supplies=e.medicine&&arrived?(e.teacher?supplyNote(e):say('Medicine delivered','药品已送达'))+
    (e.healed?' · +'+e.healed+say(' HP',' 生命'):''):supplyNote(e)
  const first=(Object.keys(e.units) as Kind[]).sort((x,y)=>e.units[y]!-e.units[x]!)[0]
  return {title:town+' · '+n+heading,detail:units,
    art:first?miniFigure(first):icon('people'),tone:arrived?'gold':undefined,
    extra:supplies}
}
function deedStep(total:number) {
  return total+'/'+ADVENTURE_RANKS.find(goal=>goal>=total)
}
function captainNotice(e:CaptainReport,town:string,local:boolean):Notice {
  const {name,gift,before,after}=e,hall=hallName(gift),art=captainFigure(gift)
  const title=name+' · '+town
  if(e.event==='appointed')return {art,title:name+say(' now leads ','开始管理')+town,
    detail:hall+' · '+hallPurpose(gift),extra:say('Leave town · B → Captain to check in','离开城镇 · 按 B → 队长查看进展')}
  if(e.event==='recalled'&&local&&e.gift==='oath'&&e.stage>0)return {art,title:name+say(' recalled','已召回'),
    detail:town+' · '+(e.successor?say(e.successor+' runs the Healing Lodge.',e.successor+'接管了疗愈所。'):
      e.apprentice?say(e.apprentice+' still needs a teacher.',e.apprentice+'还需要老师。'):say('The Healing Lodge stays open.','疗愈所继续开放。')),
    extra:e.successor?say('Care and construction continue.','疗愈和建设继续。'):
      say('Basic care continues. Reappoint '+name+' to finish training.','基础治疗继续。重新任命'+name+'以完成培训。')}
  if(e.event==='recalled'&&e.successor)return {art,title:name+say(' recalled','已召回'),
    detail:town+' · '+say(e.successor+' keeps the '+hall+' open.',e.successor+'继续管理'+hall+'。'),
    extra:hallPurpose(gift)}
  if(e.event==='recalled'&&e.apprentice)return {art,title:name+say(' recalled','已召回'),
    detail:town+' · '+say(e.apprentice+' still needs a teacher.',e.apprentice+'还需要老师。'),
    extra:say('Post '+name+' here again to resume lessons.','重新任命'+name+'即可继续教学。')}
  if(e.event==='recalled')return {art,title:name+say(' recalled','已召回'),
    detail:town+' · '+hall+say(' paused','已暂停'),extra:say('Town progress saved','城镇建设进度保留')}
  if(e.event==='held')return {art,title:name+say(' defended ','守住了')+town,
    detail:say('The attack is over. Work resumes.','袭击结束，恢复工作。')}
  if(e.event==='trained')return {art,title,detail:hall+' · '+say('First guard trained','首位守卫已完成训练'),
    extra:hallTraining(gift)}
  if(e.event==='built'&&before)return {art,title,tone:'gold',
    detail:e.stage===1?hall+say(' opened','开张'):e.stage===2?hall+say(' · Training begins',' · 开始训练'):hall+say(' expanded','已扩建'),
    extra:'+'+(after.residents-before.residents)+say(' residents',' 居民')+
      (after.prosperity>before.prosperity?' · +'+(after.prosperity-before.prosperity)+say(' prosperity',' 繁荣度'):'')}
  const since=before??after
  const trained=after.trained-since.trained
  const jobs=[
    after.stage>since.stage && hall+(after.stage===1?say(' opened','开张'):after.stage===2?say(' · Training started',' · 开始训练'):say(' expanded','已扩建')),
    after.residents>since.residents && '+'+(after.residents-since.residents)+say(' residents',' 居民'),
    trained && (gift==='oath'?say('Healers trained ','医师受训 '):gift==='volley'?say('Archers trained ','弓手受训 '):say('Mages trained ','法师受训 '))+trained,
    after.defenses>since.defenses && (after.defenses-since.defenses)+say(' defenses won',' 次守城胜利'),
    after.healed>since.healed && (after.healed-since.healed)+say(' HP healed',' 生命已恢复'),
    after.damage>since.damage && (after.damage-since.damage)+say(' damage dealt',' 伤害')
  ].filter(Boolean)
  return {art,tone:'gold',title:say('Welcome back to ','欢迎回到')+town,
    detail:name+' · '+(jobs.join(' · ')||(after.stage?hall:hall+say(' under construction','建设中'))),
    extra:say('Population ','人口 ')+since.population+' → '+after.population+'　'+say('Guards ','守卫 ')+since.guards+' → '+after.guards}
}
function outcome(f:Frame,e:RoadRecord):Notice {
  const town='town'in e&&e.town!==undefined&&e.town>=0?townName(f.basin!.frontier!.towns[e.town]):''
  const renown=say(' renown',' 声望')
  const adventurer=f.basin?.teams[0].adventurer
  switch(e.kind){
    case 'diplomacy':{
      const actor=f.partner?(e.actor+1)+'P · ':'',log=say('P → W · Diplomacy','P → W · 城邦外交')
      const art=icon('hold')
      if(e.action==='discovered')return {art,title:town+say(' · Free city',' · 独立城邦'),
        detail:say('Trade with its caravans or escort them for pay.','可与商队交易，也可护送商队赚取报酬。'),extra:log}
      if(e.action==='captured')return {art,title:actor+town+say(' captured',' 已归顺'),tone:'gold',
        detail:say('The garrison stands down. Manage local work and stores in B.','城防军解散，按 B 查看当地建设与仓库。')}
      if(e.action==='claim')return {art,title:town+say(' demands compensation',' 要求赔偿'),tone:'danger',
        detail:actor+say('Caravan raided · Pay ','劫掠商队 · 支付 ')+e.amount+
          say(' coins within 60s to avoid war.',' 金币，60 秒内未赔偿将开战。'),extra:log}
      if(e.action==='poor'||e.action==='changed')return {art,tone:'danger',title:town+say(' · Treaty unchanged',' · 交涉未生效'),
        detail:e.action==='poor'?say('Sell supplies to earn '+e.amount+' more coins.','还缺 '+e.amount+' 金币，可出售物资。'):
          say('Terms changed. Review the current offer.','条款已变，查看最新条件后再决定。'),extra:log}
      if(e.action==='truce'||e.action==='pay')return {art,title:actor+town+(e.action==='truce'?say(' · Peace',' · 已议和'):say(' · Claim settled',' · 已赔偿')),tone:'gold',
        detail:say('Trade open · ','可继续通商 · ')+e.amount+say(' coins paid',' 金币已支付'),extra:log}
      const reason={declare:say('You declared war','主动宣战'),repeat:say('Repeated raids','再次劫商'),refuse:say('Payment refused','拒绝赔偿'),expired:say('Demand expired','赔偿逾期')}[e.action]
      return {art,tone:'danger',title:town+say(' · At war',' · 开战'),
        detail:(e.action==='expired'?'':actor)+reason+say(' · Trade cut off. Expect a counterattack.',' · 停止通商，准备迎击报复队。'),extra:log}
    }
    case 'roadStorm':return {...stormReport(f,e),tone:e.reward===undefined?undefined:'gold',art:icon('hold')}
    case 'robbery':case 'reprisal':return highwayNews(f,e,town)
    case 'request':case 'family':case 'rescueTalent':return peopleNews(e,town)
    case 'defenseReward':return {...estateNotice(e,town),title:say('Defended ','成功保卫')+town,tone:'gold',art:icon('hold')}
    case 'supplyCrew':return {...estateNotice(e,town),tone:['sent','loaded','delivered'].includes(e.phase)?'gold':'danger'}
    case 'caravanTrade':case 'market':case 'upgrade':case 'farm':case 'forage':
      return {...estateNotice(e,town),tone:e.kind==='forage'&&e.full?'danger':'gold'}
    case 'tide':{
      const art=miniFigure('knight',1),who=e.captain??say('Rival army','敌军')
      const base=townName(f.basin!.frontier!.towns[e.base])
      const strength=say(e.veterans+' veterans + '+e.recruits+' recruits',e.veterans+' 名老兵 + '+e.recruits+' 名新兵')
      switch(e.event){
        case 'rally':return {art,title:say('Rivals regroup at ','敌军重整于')+base,
          detail:say('Guard both flags or strike before they march.','守住两城，或在敌人出发前突袭集结地。')}
        case 'draft':return {art,title:say(base+' sends '+e.recruits+' recruits',base+' 派出 '+e.recruits+' 名新兵'),
          detail:who+' · '+strength}
        case 'scouted':return {art,title:say('Enemy scouts at ','敌方侦察兵抵达')+town,detail:say('They saw your defenses.','敌人已探明守军部署。')}
        case 'post':return {art:icon('hold'),title:e.support+say(' → Guard ',' → 守卫')+town,detail:say('P → Legion · Change orders','P → 军团战史 · 调整军令')}
        case 'follow':return {art:icon('charge'),title:e.support+say(' rides with you',' 随你出征'),detail:say('Support company recalled','支援战团已召回')}
        case 'march':return {art,tone:'danger',title:say(who+' marches on '+town,who+' 进攻'+town),
          detail:strength+say(' · '+e.cost+' provisions spent',' · 消耗 '+e.cost+' 份粮草'),extra:say('P → Legion · Send help','P → 军团战史 · 派援军')}
        case 'battle':return {art,tone:'danger',title:say('Defend ','保卫')+town,detail:say(who+' reached the flag with '+e.count+' troops.',who+' 已率 '+e.count+' 人抵达城外。')}
        case 'held':return {art:icon('hold'),tone:'gold',title:town+say(' held',' 守住了'),detail:say('The counterattack broke. '+e.count+' rivals survived.','反攻已被击退，敌方有 '+e.count+' 人幸存。')}
        case 'retaken':return {art,tone:'danger',title:town+say(' fell',' 失守'),detail:say('P → Legion · Rally the survivors','P → 军团战史 · 重新集结幸存者')}
        case 'regroup':return {art:icon('hold'),title:say('Regroup at ','集结于')+town,detail:say('Ride to the flag. Press 1 to lead the survivors.','前往军旗，按 1 率领幸存者。')}
        case 'withdraw':return {art,title:say('Rivals withdrew','敌军撤退'),detail:who+' · '+town}
        case 'broken':return {art:icon('charge'),tone:'gold',title:say('Rally broken at ','集结失败 · ')+base,
          detail:e.blocked==='food'?say('Too little food to march.','粮草不足，无法出征。'):e.blocked==='base'?
            say('The rally point was cut off.','集结地已被切断。'):say('Too few soldiers made it back.','归队的士兵太少。')}
      }
      break
    }
    case 'offensive':{
      const main=townName(f.basin!.frontier!.towns[e.main]),flank=townName(f.basin!.frontier!.towns[e.flank])
      const art=companyBadge(e.supportColor),name=e.support
      const orders=e.plan==='screen'?say(name+' will intercept enemy relief.',name+' 将拦截敌方援军。'):
        say(name+' will reinforce you at '+main+'.',name+' 将赶往'+main+'支援你。')
      switch(e.event){
        case 'launch':return {art,title:say('Lead the attack on ','率军攻打')+main,detail:e.lead+' → '+flank,extra:orders}
        case 'redirect':return {art,title:say('Orders changed','已更改军令'),detail:orders}
        case 'spotted':return {art,tone:'danger',title:say('Enemy relief spotted','发现敌军援兵'),detail:say('Marching on ','正前往')+town}
        case 'blocked':return {art,title:say(name+' intercepted the column',name+' 截住了援军'),detail:say('Fighting on the road to ','正在通往此地的路上交战 · ')+town}
        case 'arrived':return {art,tone:'danger',title:say('Enemy relief reached ','敌方援军抵达')+town,detail:say('Watch the flag.','小心军旗。')}
        case 'repelled':return {art,tone:'gold',title:say('Enemy relief driven back','敌方援军已被击退'),detail:say('Road to ','通往此地的道路 · ')+town}
        case 'joined':return {art,title:say(name+' reached '+main,name+' 已赶到'+main),
          detail:say(e.joined+' troops reached your line',e.joined+' 名战士抵达主力阵地')}
        case 'lost':return {art,tone:'danger',title:say('Support company lost','支援战团覆没'),detail:say('No troops left under '+name,name+' 麾下已无人幸存')}
        case 'flag':return {art,title:say('Your army took ','主力已占领')+main,detail:say('Hold the flag','守住军旗')}
        case 'end':return {art,tone:e.result==='victory'?'gold':e.result==='defeat'?'danger':undefined,
          title:e.result==='victory'?say('Both towns taken','两城皆克'):e.result==='cancelled'?say('Offensive called off','已取消攻势'):
            e.result==='partial'?say('One town taken','攻下一城'):say('Offensive repelled','攻势受挫'),
          detail:main+(e.mainTaken?' ✓':' —')+' · '+flank+(e.flankTaken?' ✓':' —'),
          extra:e.interceptedBy?say(e.interceptedBy+' fought the reserve for '+e.engagedSeconds+'s.',e.interceptedBy+' 与敌军援兵交战 '+e.engagedSeconds+' 秒。'):
            e.joined?say(e.joined+' troops reached your line.',e.joined+' 名战士抵达主力阵地。'):say('P → History · Battle reports','P → 历程 · 战报')}
      }
    }
    case 'occupation':return occupationNotice(f,e)
    case 'enemyCompany':return enemyNotice(f,e)
    case 'memorial':{
      const name=companyName(e.color),art=companyBadge(e.color)
      const fallen=e.captain?(e.count>1?say(e.captain+' and '+(e.count-1)+' others',e.captain+' 和另外 '+(e.count-1)+' 人'):e.captain):
        say(e.count+' fallen',e.count+' 位阵亡者')
      const place=e.battle<0?say('On the road','行军途中'):townName(f.basin!.frontier!.towns[e.battle])
      return e.event==='raised'?{art,title:town+say(' remembers','的思念'),detail:fallen+' · '+place,
        extra:say('Visit the '+name+' memorial in '+town+'.','回到'+town+'，探访'+name+'纪念碑。')}:
        {art,title:say('Flowers for ','献花 · ')+(e.honored??fallen),detail:e.witness?
          say('“I’ll keep them fresh.” — '+e.witness,'“花谢了，我会换上新的。” —— '+e.witness):name+' · '+town}
    }
    case 'marshalMarch':
    case 'marshalBreak':
    case 'marshalResult':return marshalNotice(f,e)
    case 'initiative':return {...initiativeNotice(f,e,roadFeed.consequence(e)),art:miniFigure(e.role,e.side)}
    case 'company':{
      const name=companyName(e.color),art=companyBadge(e.color)
      if(e.event==='lost')return {art,tone:'danger',title:name+say(' fell',' 全军覆没'),
        detail:say('No survivors. Their record remains in the Legion.','无人幸存。军团战史将铭记他们。')}
      const title=e.event==='formed'?say(e.name+' raised the '+name,e.name+' 组建了'+name):
        say(e.name+' now leads the '+name,e.name+' 接掌'+name)
      return {art,title,tone:'gold',detail:(e.previous?e.previous+' → '+e.name:town)+' · '+e.size+say(' troops',' 人'),
        extra:say('All troops → '+name+' · P → Legion', '全军 → '+name+' · P → 军团战史')}
    }
    case 'captainSiege':{
      const news=siegeNotice(f,e),kill=roadFeed.killingCompany(e)
      if(kill){
        const {title,art}=enemyNotice(f,kill)
        return {...news,title,art,extra:town+(news.extra?' · '+news.extra:'')}
      }
      return {...news,art:e.company===undefined?miniFigure(e.role):companyBadge(e.company)}
    }
    case 'captainRaid':{
      const art=e.company===undefined?miniFigure(e.role):companyBadge(e.company),name=e.name
      const count=say(e.left+' of '+e.sent+' still serving',e.sent+' 人出战，仍有 '+e.left+' 人')
      const returns=say((e.sent-e.left)+' lost · '+e.left+' returning','损失 '+(e.sent-e.left)+' 人 · '+e.left+' 人归队')
      const route=town+say(' road','商道')
      switch(e.event){
        case 'rally':return {art,tone:'danger',title:say(name+' fell on the road',name+' 在路上倒下'),detail:route+say(' · Rallying at the banner',' · 正向军旗集结')}
        case 'succeeded':return {art,tone:'gold',title:say(name+' took command',name+' 接过指挥权'),
          detail:e.company!==undefined?companyName(e.company)+' · '+e.predecessor+' → '+name+' · '+route:
            say('Raised '+e.predecessor+'’s banner on the '+route+'.','在'+route+'举起了 '+e.predecessor+' 的军旗。'),
          extra:e.decision==='withdraw'?say('Leading the survivors home','率领幸存者回家'):
            e.decision==='regroup'?say('Regrouping before the next strike','重整阵型，准备再战'):say('Continuing the raid','继续伏击')}
        case 'sent':return {art,title:name+say(' · '+e.sent+' riding out',' · 率 '+e.sent+' 人出击'),
          detail:(e.bend?bendName(e.bend)+' · ':'')+route+say(' · '+e.foes+' guards',' · '+e.foes+' 名护卫'),
          extra:e.standing?say('Raiding this route until recalled · M to watch','持续伏击，直到召回 · M 查看'):say('Intercepting one wagon · M to watch','仅拦截一辆车 · M 查看')}
        case 'recalled':return {art,title:name+say(' recalled',' 已召回'),detail:route+' · '+returns}
        case 'danger':return {art,tone:'danger',title:name+say(' needs help',' 急需支援'),
          detail:e.relief?say(e.relief+' reinforced the wagon · '+e.left+' vs '+e.foes,
            e.relief+' 增援车队 · 我军 '+e.left+' 人，敌军 '+e.foes+' 人'):route+' · '+count,
          extra:say('Tab → Command · P → Rival → 3 to recall','Tab → 指挥 · P → 敌情 → 3 召回')}
        case 'withdraw':return {art,tone:'danger',title:name+say(' withdrew from the road',' 撤出商道'),
          detail:route+' · '+returns,extra:say('Raid ended to save the survivors.','为保全余部，伏击已结束。')}
        case 'fallen':return {art,tone:'danger',title:name+say(' fell in battle',' 战死沙场'),detail:route+' · '+returns}
        case 'missed':return {art,title:name+say(' could not catch the wagon',' 未能赶上车队'),detail:route,
          extra:e.standing?say('Waiting for the next shipment.','等待下一辆车。'):returns}
        case 'claimed':return {art,title:say('The other kingdom took the wagon','另一王国已截获铁料车'),detail:name+' · '+route,
          extra:e.standing?say('Waiting for the next shipment.','等待下一辆车。'):returns}
        case 'avoided':return {art,title:name+say(' let the wagon pass',' 放过了车队'),
          detail:say(e.left+' against '+e.foes+' guards · Waiting for better odds',e.left+' 人面对 '+e.foes+' 名护卫 · 等待良机')}
        case 'closed':return {art,title:name+say(' · Supply route closed',' · 补给线已关闭'),detail:route+' · '+returns}
        case 'defend':return {art,tone:'danger',title:name+say(' broke off the raid',' 中止伏击'),detail:say('Returning to defend home','回师防守家园'),extra:count}
        case 'overridden':return {art,title:name+say(' · Raid ended',' · 伏击结束'),detail:say('New orders take priority.','已改为执行新命令。')}
      }
    }
    case 'ironConvoy':{
      const art=miniFigure('knight',1)
      const dest=e.to<0?say('Rival camp','敌方主营'):townName(f.basin!.frontier!.towns[e.to])
      const route=town+' → '+dest
      const load=e.iron+say(' iron',' 铁料')
      if(e.event==='sighted')return {art,tone:'danger',title:say('Iron convoy spotted','发现敌方铁料车队'),
        detail:route+' · '+load,extra:say('P → Rival · Track the wagon and ambush its guards','P → 敌情 · 追踪车队，伏击护卫')}
      const r=e.raider
      if(e.event==='captured')return {art,tone:'gold',title:!r?say('Convoy seized','成功劫车'):
        (r.assisted?(f.partner&&!f.basin?.journey?.realms?say('A ruler and ','君主与'):say('You and ','你与')):'')+r.name+say(' seized the convoy',' 成功劫车')+' · '+r.left+'/'+r.sent,
        detail:town+' · '+say(load+' seized','截获 '+load)+convoySpoils(f,e),
        extra:e.denied?say('Next draft · Expect '+e.denied+(e.denied===1?' fewer knight':' fewer knights'),'预计敌军下轮少征 '+e.denied+' 名骑士'):
          say('Next draft unchanged · P → Rival','下轮征兵不变 · P → 敌情')}
      return {art,title:e.event==='lost'?say('Depot lost · Cargo abandoned','卸货地失守 · 货物遗失'):say('Rival iron delivered','敌方铁料送达'),
        detail:route+' · '+load}
    }
    case 'rivalDraft':return {art:miniFigure(e.armored?'knight':'pike',1),tone:e.denied?'gold':'danger',
      title:say('Rival army · '+e.army+' troops','敌军现有 '+e.army+' 人'),
      detail:say(e.count+(e.count===1?' recruit':' recruits')+' joined · '+e.armored+(e.armored===1?' knight':' knights'),
        '本轮征兵 '+e.count+' 人，其中骑士 '+e.armored+' 人。'),
      extra:e.denied?say((e.captain?e.captain+'’s':'The')+' ambush cost them '+e.denied+(e.denied===1?' knight':' knights'),
        (e.captain?e.captain+'的':'此次')+'伏击让敌军少征了 '+e.denied+' 名骑士'):
        e.denied===0?say('The raid left this draft unchanged','此次劫车未影响本轮征兵'):
        town?say('Iron from '+town+' · P → Rival','铁料来自'+town+' · P → 敌情'):
        say('P → Rival · Inspect their supplies','P → 敌情 · 查看敌军补给')}
    case 'rivalSupply':{
      const trade=e.iron?say(e.iron+' iron',e.iron+' 铁料'):say(e.food+' provisions',e.food+' 粮草')
      return {art:miniFigure(e.iron?'knight':'archer',1),tone:e.held?'danger':'gold',
        title:town+(e.held?say(' · Rivals took the flag',' · 敌军已占领'):say(' · Rival supply cut',' · 敌军补给已切断')),
        detail:e.iron&&f.basin?.journey?.conquest?.rival?.convoys?
          (e.held?say('Once secure, this forge can send '+trade+' per wagon.','局势稳定后，每车可运送 '+trade+'。'):
            say('New shipments stopped. Wagons on the road keep moving.','停止发车。已出发的车队仍会前进。')):
          e.held?say('Once secure, this town can send '+trade+' per draft.','局势稳定后，每轮可供给敌军 '+trade+'。'):
          say('The rival loses '+trade+' per draft.','敌军每轮少获 '+trade+'。'),
        extra:!e.held&&e.iron?say('Stored iron left · '+e.stock+'  /  P → Rival','敌军库存铁料 '+e.stock+' · P → 敌情'):
          say('P → Rival · Scout their next draft','P → 敌情 · 查看下轮征兵计划')}
    }
    case 'vigil':{
      const art=miniFigure(e.role)
      const losses=e.sent-e.left
      const survivors=e.sent?say(e.left+' of '+e.sent+' survived · '+losses+' fallen',e.sent+' 人出战，'+e.left+' 人生还 · '+losses+' 人阵亡'):undefined
      switch(e.event){
        case 'sent':return {art,title:say(e.name+' took command',e.name+' 领兵出征'),
          detail:say(e.sent+' soldiers sent to meet '+e.foes+' raiders on the Frosthaven road.',
            '率 '+e.sent+' 人前往霜港商道，迎击 '+e.foes+' 名劫掠者。')}
        case 'held':return {art,tone:'gold',title:e.keeper?say(e.name+' · Keeper of the Pass',e.name+' · 守隘者'):
          say('The mountain road held','山道守住了'),
          detail:e.keeper?say(e.name+' drove off the raiders without you.',e.name+' 独自领军击退了敌人。'):
            e.fallen&&e.sent?say(e.name+' fell defending the road.',e.name+' 在守卫山道时阵亡。'):
            e.assisted&&e.sent?say('You joined '+e.name+' on the road.','你和 '+e.name+' 并肩守住了商道。'):
            say('The raiders withdrew. The way to '+town+' is open.','敌军已撤离，通往'+town+'的商道重开。'),extra:survivors}
        case 'lost':return {art,tone:'danger',title:say('Frosthaven cut off','霜港商路中断'),
          detail:say('Drive the raiders off the mountain road to restore trade with '+town+'.','击退山道上的劫掠者，恢复与'+town+'的贸易。'),extra:survivors}
        case 'cleared':return {art:icon('hold'),tone:'gold',title:say('Blockade broken','封锁已解除'),
          detail:say('The Sunsteel wagon can travel to '+town+' again.','日钢商车可继续前往'+town+'。')}
        case 'delivery':return {art:e.keeper?art:icon('hold'),tone:'gold',title:say('Sunsteel reached '+town,'日钢已送达'+town),
          detail:e.keeper?say(e.name+' kept the road open. The wagon arrived safely.',e.name+' 守住了商道，商车平安抵达。'):
            say('The first shipment since the raid arrived safely.','遇袭后的首批货物已安全抵达。')}
      }
    }
    case 'mountainRoad':return {art:icon('hold'),tone:e.event==='blocked'?'danger':'gold',...roadNews(e,town)}
    case 'passSighted':return {art:icon('hold'),tone:'gold',title:say('A fire in the mountains','山中的火光'),
      detail:say('Scouts saw smoke rising from a frozen fortress. The mountain pass is open.','斥候发现冰封堡垒升起浓烟。通往北方的山隘已开放。'),
      extra:say('P · Track Beyond the Mountain Pass','P · 追踪「越过山隘」')}
    case 'pass':return e.result==='trade'?{art:icon('hold'),tone:'gold',
      title:say('Frosthaven welcomes traders','霜港村开放通商'),
      detail:say('The other kingdom landed the final blow and won the forge and Forgeheart.','另一王国打出最后一击，获得锻炉和熔炉之心。'),
      extra:say('F at the pass · Choose a town to trade for Sunsteel','在山隘按 F · 选择一座城镇，设商站运回日钢')}:
      e.result==='post'?{art:icon('hold'),tone:'gold',
      title:town+say(' · Trading post',' · 商站'),
      detail:say('Sunsteel route to Frosthaven unlocked.','已解锁通往霜港村的日钢商路。'),
      extra:say('F at the post or pass · Meet Liv in Frosthaven','在商站或山隘按 F · 去霜港村找莉芙')}:
      e.result==='forge'?{art:icon('hold'),tone:'gold',
      title:town+say(' · Ancient forge',' · 远古锻炉'),
      detail:say('Local soldiers refitted in heavy armor · ','已换装重甲的士兵 · ')+e.count,
      extra:say('F at the forge or pass · Visit Frosthaven to open trade','在锻炉或山隘按 F · 重返霜港村开通商路')}:
      {art:icon('hold'),tone:'gold',title:say('Beyond the Mountain Pass','越过山隘'),
        detail:e.result==='won'?say('Forgeheart · Perfect guard empowers your next strike.','熔炉之心 · 完美格挡强化下一击。'):
          e.result==='lost'?say('Defeated · Regroup and try again.','战败 · 重整旗鼓再出发。'):say('Withdrew from the pass','撤出山隘'),
        extra:e.count+say(' came home · ',' 人归来 · ')+e.losses+say(' fell',' 人阵亡')}
    case 'settlement':{
      if(e.line){
        const line=e.line,{mentor,heir,uses}=line
        const hall=e.gift?hallName(e.gift):workName(e.work)
        const art=workerPortrait(heir.craft)
        const site=e.gift??e.work
        const who=heir.name+' · '+town
        const result=legacyUse(heir.craft,uses)
        const bonus=legacyBenefit(heir.craft)
        if(e.event==='legacy')return {art,tone:'gold',title:who,
          detail:'“'+firstService(heir.craft,line.reason.why,site)+'”',
          extra:hall+' · '+say('Taught by ','师从')+mentor+' · '+result}
        if(line.inherited===undefined){
          const time=duration(line.total-line.seconds)
          return {art,title:town+say(' · New apprentice',' · 新学徒'),
            detail:mentor+' · “'+teachingQuote(f,line,hall,false,site)+'”',
            extra:hall+' · '+(e.gift?say('Keep the captain on duty for '+time+'.','队长还需在岗 '+time+'。'):
              say(time+' of peace needed','还需 '+time+' 平安时间'))}
        }
        return {art,tone:'gold',title:e.event==='home'?say('Welcome back to ','欢迎回到')+town:
          e.gift?heir.name+say(' can stand in · ','可接替队长 · ')+town:
            heir.name+say(' takes charge · ','接手管理 · ')+town,
          detail:heir.name+' · “'+teachingQuote(f,line,hall,true,site)+'”',
          extra:hall+' · '+(uses?result:e.gift?say('Stays open if you recall the captain.','召回队长后仍会运作。'):bonus)}
      }
      const kind=e.work,art=settlementPortrait(kind),work=workName(kind)
      const who=roleName(e.lead.craft)+' '+e.lead.name
      const progress=useText({kind,uses:e.uses})
      if(e.event==='served')return {art,title:town+' · '+work,detail:progress,extra:who}
      if(e.event==='opened')return {art,tone:'gold',title:town+' · '+work+say(' ready','建成'),
        detail:who+' · '+reasonText(f,e.reason),extra:benefitText(kind)}
      const started=e.event==='started'
      const line=localQuote(f,{kind,reason:e.reason,done:started?undefined:e.at})
      return {art,tone:started?undefined:'gold',
        title:started?town+say(' · Building ',' · 正在建造')+work:say('New in ','新建于')+town+' · '+work,
        detail:who+' · “'+line+'”',
        extra:started?say('B → Residents · See the town’s plans','B → 居民 · 查看本地计划'):
          e.uses?progress:benefitText(kind)}
    }
    case 'memory':return memoryNotice(e,town,e.to===undefined?'':townName(f.basin!.frontier!.towns[e.to]))
    case 'townGrowth':{
      const place=f.basin!.frontier!.towns[e.town],rank=(n:number)=>townRank({...place,rank:n})
      return {art:icon('hold'),title:town+say(' has grown','扩建完成'),tone:'gold',
        detail:rank(e.rank-1)+' → '+rank(e.rank),
        extra:say('Room for more families · B to visit Towns','可容纳更多家庭 · B 查看城镇')}
    }
    case 'steward':return captainNotice(e,town,e.town===f.basin!.journey!.memory?.town)
    case 'milestone':{
      const next=ADVENTURE_RANKS.findIndex(goal=>goal>e.total)+1
      return {title:sourceName(e.source)+say(' · +1 deed',' · +1 功绩'),art:icon('check'),
        detail:deedStep(e.total)+' → '+dashPerk(next,true),
        extra:e.source==='roadRescue'?say('Stay with the wagon to meet the guards.','跟随马车，与守卫会合。'):undefined}
    }
    case 'reinforce':return reinforcement(f,e)
    case 'muster':{
      const name=town||say('Royal camp','王营')
      const heading=e.captain?e.captain+' · '+name:name
      if(e.state==='army')return {title:say('A hundred under your banner','百人之师'),tone:'gold',art:icon('horn'),
        detail:e.count+say(' soldiers assembled',' 名士兵已集结'),extra:say('1 Follow · 2 Hold · 3 Charge','1 跟随 · 2 坚守 · 3 冲锋')}
      if(e.state==='arrived')return {title:heading+say(' has arrived',' 已抵达'),tone:'gold',art:icon('hold'),
        detail:e.count+(e.flag?say(' soldiers at the rally flag',' 人已抵达集结点'):
          f.partner&&!f.basin?.journey?.realms?say(' soldiers reached their commander',' 人已与各自的统帅会合'):
          say(' soldiers joined you in the field',' 人已与你会合'))}
      const post=f.basin?.journey?.banners?.posts.find(p=>p.town===e.town)
      if(f.partner&&post?.resting===false)return {title:heading+say(' · Training complete',' · 训练完成'),art:icon('people'),
        detail:say('Surplus troops march when the road is safe.','驻地与道路安全后，富余兵力将自动出发。'),
        extra:say('Army → Check reinforcements','军队 → 查看增援进度')}
      if(f.basin?.journey?.banners?.mode)return {title:heading+say(' · Training complete',' · 训练完成'),art:icon('people'),
        detail:say(e.count+(e.count===1?' new soldier':' new soldiers'),e.count+' 名新兵'),
        extra:say('Tab → Army · Send reinforcements','Tab → 军队 · 持续增援')}
      return {title:heading+say(' trained ',' 训练了 ')+e.count+say(e.count===1?' soldier':' soldiers',' 名士兵'),art:icon('people'),
        detail:say('They guard their town until you call.','他们会驻守家乡，等待召集。'),
        extra:say('Tab → Army · Call the banners','Tab → 军队 · 召集各军')}
    }
    case 'citadel':return citadelNotice(e,town,f.basin?.journey?.walking?.partnerOwned)
    case 'moon':return moonNotice(e,town)
    case 'victory':return {title:say('Rival defeated','敌国已败'),tone:'gold',
      detail:(e.freed?e.freed+say(' towns freed · ',' 座城镇独立 · '):'')+say('Keep exploring or managing your kingdom','可继续探索与经营')}
    case 'territory':case 'front':case 'siege':return warNotice(f,e)
    case 'guards':return {title:e.names.join(' & ')+say(' joined your party','加入队伍'),
      detail:adventurer?e.names.map(name=>name==='Aldric'?say('Aldric heals wounds','奥尔德里克治疗伤员'):say('Mara fires volleys','玛拉齐射')).join(' · '):
        say('Wagon saved','救下马车')+' · +'+e.gain+renown,
      extra:adventurer?say('Earn your next deed by clearing a camp or escorting a merchant.','清剿据点或护送商人，赢得下一份功绩。'):
        say('1 Follow · 2 Hold · 3 Charge','1 跟随 · 2 坚守 · 3 冲锋'),art:icon('people')}
    case 'missed':return {title:say('The guards are gone','未能救下护卫'),tone:'danger',
      detail:say('You can still win a town and recruit a volunteer.','仍可夺取城镇，招募志愿兵。')}
    case 'duel':
      if(e.relic==='blades')return {title:say('Crown of Blades equipped','已戴上万剑王冠'),tone:'gold',art:icon('solo'),
        detail:say('Tap J to throw three swords. Hold J for a wide fan.','轻按 J 射出三剑，长按 J 扇形齐射。'),
        extra:say('Fall in battle and the Crown drops.','战败时王冠会掉落。')}
      return {title:relicName(e.relic),tone:'gold',art:godImage(e.relic),
        detail:godName(e.relic)+(adventurer?'':' · +15'+renown)+(e.healed?' · +'+e.healed+say(' HP',' 生命'):''),
        extra:blessing(e.relic)}
    case 'ally':return {title:e.name+say(' joined your party','加入队伍'),art:miniFigure('mage'),
      detail:say('Fought beside you · Chain lightning','曾与你并肩作战 · 连锁闪电')}
    case 'specialist':return {title:t(e.role)+say(' joined your party','已加入队伍'),tone:'gold',
      art:miniFigure(e.role),detail:e.replaced?t(e.replaced)+say(' left the army',' 已离队'):specialistSkill(e.role)}
    case 'changed':return e.hireIssue?{title:say('Action unavailable','暂时无法执行'),tone:'danger',
      detail:hireReason(f,e.hireIssue)}:{title:say('Action unavailable','条件已改变'),tone:'danger',
      detail:actionHint(e.issue??'changed',e.good)}
    case 'horn':return {title:say('Horn refilled','号角已充满'),detail:hornUse(),
      extra:e.crown?say('Graves remain · F for a Crown rite','遗骸仍在，按 F 选择王冠仪式'):
        say('Claim a Black Bell or take the Hollow King’s crown to use graves.','夺取丧钟或拾取空心王的王冠后可使用遗骸。')}
    case 'crown':{
      const source=e.origin==='king'?say('Recovered from the Hollow King','拾取空心王遗落的王冠'):
        e.origin==='free'?say('Freed the living at a Black Bell','在丧钟旁解放居民'):
        e.origin==='bound'?say('Bound the dead at a Black Bell','在丧钟旁收服亡者'):''
      if(e.origin==='king')return {title:say('Eternal Crown recovered','获得永恒王冠'),tone:'gold',art:crown,
        detail:source,
        extra:f.basin?.journey?.afterlife?.crown.path==='sealed'?
          say('Press F to choose the Undying Court or let the fallen rest.','按 F 选择转为不死王庭，或让亡者安息。'):
          say('P → Trails for Crown progress.','按 P 在「线索」查看王冠进度。')}
      return {title:say('Eternal Crown unlocked','已解锁永恒王冠'),tone:'gold',art:crown,
        detail:(source?source+' · ':'')+say('1 soul per grave','每具遗骸获得 1 魂'),
        extra:(e.origin==='free'&&!f.basin?.journey?.founding?.undying?
          say('Keep your tradition and forgo summoning. F at graves for a single heal.','保留原传统，永久放弃召唤。在遗骸旁按 F 安息并治疗一次。'):
          say('F at graves to summon or heal once. Summons use army slots.','在遗骸旁按 F 召唤或安息治疗一次。召唤占用兵额。'))+say(' P → Trails','P → 线索')}
    }
    case 'immortal':return {title:e.converted?say('The Undying Court','不死王庭'):say('Vow of Rest','安息之誓'),tone:'gold',art:crown,
      detail:e.converted?say(e.troops+' soldiers transformed. New recruits rise as undead.',
        e.troops+' 名士兵已化为亡者，此后新兵都将加入亡军。'):
        say('You kept your tradition and renounced summoning.','你保留了原有传统，永久放弃召唤亡军。'),
      extra:e.converted?say('R restores the undead. Press F at graves to fill vacant army slots.','按 R 修复亡军。在遗骸旁按 F 召唤，需有空余兵额。'):
        say('Press F at graves to heal and strengthen the Crown.','在遗骸旁按 F 安息并治疗，提升王冠阶位。')}
    case 'firstRite':return {title:say('Eternal Crown · ','永恒王冠 · ')+
      (e.mercy?say('Souls released','亡者安息'):e.assisted?say('Ally raised the dead','友军自动唤起亡者'):say('Fallen raised','唤起亡者')),
      tone:'gold',art:crown,
      detail:(e.mercy?say('Healed once','一次性治疗'):say('Undead allies +','亡军 +')+e.count)+
        say(' · Souls +',' · 王冠魂数 +')+e.count,
      extra:e.mercy?say('No undead joined. Each grave can be used only once.','没有亡者入队，每具遗骸只能使用一次。'):
        say('Undead follow orders and each use one army slot. You can still release souls.','亡军听从军令，每名占用一个兵额。仍可让其他亡魂安息。')}
    case 'promotion':{
      if(e.deeds){
        const rank=e.rank
        const tip=[
          say('Dash through enemies with Space. After a parry, tap J to counter.','按空格冲刺斩。招架后按 J 反击。'),
          staminaCap(1)+' → '+staminaCap(2)+say(' stamina. Enough for one more dash.',' 体力。足够多冲刺一次。'),
          say('Tap Space again for a free dash. You can also change Q styles.','再按空格免费冲刺。现可切换 Q 招式。'),
          say('Dash to strike all around you. Sound R, then tap J for a rally strike.','冲刺时横扫四周。按 R 吹号后按 J 发动集结一击。'),
        ][rank-1]
        const team=f.basin!.teams[0]
        const art=miniFigure(team.plan.weapon,0,false,team.era,true,team.plan,rank,team,f.basin!.journey!.hoard.worn,f.heroes[0].look)
        return {title:rankLabel(rank)+' · '+dashPerk(rank,true),tone:'gold',art,
          detail:sourceName(e.source)+' · '+healthCap(rank-1)+' → '+healthCap(rank)+say(' max HP',' 生命上限'),
          extra:say('Skill +1 · U to learn','技能点 +1 · 按 U 学习')+(tip?' · '+tip:'')}
      }
      const gain=Math.round(100*(roadPower(e.rank)/roadPower(e.rank-1)-1))
      return {title:rankLabel(e.rank)+' · '+dashPerk(e.rank),tone:'gold',art:icon('bolt'),
        detail:sourceName(e.source)+' +'+e.gain+renown+' · +'+gain+say('% attack power','% 攻击威力'),
        extra:e.rank===2?say('Press Space again to dash for free.','再次按空格免费冲刺。'):
          say('Press Space to try your new dash.','按空格试试新的冲刺。')}
    }
    case 'contract':return {title:e.name+' → '+town,detail:goodName(e.cargo)+say(' · Escort to the gate',' · 护送至城门')}
    case 'ambush':return {title:e.name+say(' drew out ','引出 ')+e.count+say(' raiders',' 名劫匪'),art:icon('charge'),
      detail:town+say(' has fewer defenders.','守军减少。')}
    case 'escort':return {
      title:e.name+' · '+(e.closed?say('Gate closed · Escort paid','城门关闭 · 已付报酬'):say('Escort complete','护送完成')),
      detail:town+(adventurer?'':' · +'+e.renown+renown)+' · +'+e.price+(e.banked?say(' civilization banked',' 文明点已存入'):say(' civilization',' 文明点')),
      extra:(e.closed?say('Merchant kept the cargo. ','货物仍归商人。'):'')+
        (e.gift?itemName(e.gift)+(e.equipped?say(' equipped · ',' 已装备 · '):say(' stored · ',' 已收下 · '))+description(e.gift,f.heroes[0]):
          e.closed?'':say('Goods delivered. The merchant keeps the sale proceeds.','货物已送达，货款归商人。')),
      art:e.gift?itemIcon(e.gift):icon('check'),tone:'gold'}
    case 'failed':return {title:e.name+say(' · Contract ended',' · 合约结束'),tone:'danger',
      detail:town+' · '+(e.reason==='distance'?say('Stay close on the road and at the gate.','途中和抵达时都要守在车旁。'):
        e.reason==='fallen'?say('You fell. No soldier was with the cart at the gate.','你倒下了，商车抵达时身边没有护卫。'):
        e.reason==='lost'?say('The thieves escaped with the cargo.','货物已被劫走。'):say('No buyer could take the cargo.','找不到能接收货物的买家。'))}
    case 'pledge':{
      const j=f.basin!.journey!,split=j.realms
      const sovereign=j.founded&&e.at>j.foundedAt
      const extra=sovereign?undefined:split?e.count===1?say('Claim one more town to call the council.','再占一城即可召集议会。'):
        e.count===2?say('F in your capital square to choose a tradition.','在首都广场按 F 选择立国传统。'):undefined:
        e.first?say('B · Choose a defense funded by this town.','B · 选择城镇出资的首座防御建筑。'):
        e.count<2?say('Secure a second pledge for the council.','争取第二座城镇的效忠，召集议会。'):
        say('After your first defense, hold both towns for the envoy.','首城防守成功后，守住两城等待信使。')
      return {title:e.first&&!sovereign?say('You became lord of ','成为领主 · ')+town:
        split?say('Claimed ','占领')+town:town+say(' pledged to you','向你效忠'),tone:'gold',art:icon('hold'),
        detail:say('Towns held · ','已控制城镇 · ')+e.count+(e.school?say('   Learned · ','   学会 · ')+t(e.school):''),extra}
    }
    case 'volunteer':return {title:town+say(' sent a volunteer','派出志愿兵'),detail:t(e.role)+' → '+stationed(e.squad)}
    case 'build':return {title:town,detail:say('Building ','正在修建')+building(e.project),art:projectArt(e.project,undefined,homeland(f))}
    case 'defense':{
      const result={safe:say('Road secure','道路安全'),lost:say('Occupied','失守'),saved:say('Defense successful','守城成功'),
        reclaimed:say('Reclaimed','已收复'),intercepted:say('Raid intercepted','击退来袭敌军')}[e.result]
      const help=building(e.project)+' · '+({
        tower:say('Shots fired','射击次数'), barracks:say('Wardens posted','派驻卫士'), infirmary:say('HP restored','恢复生命')
      })[e.project]+' × '+e.contribution
      return {title:town+' · '+result,art:e.reward?miniFigure(e.reward):icon('hold'),tone:e.result==='lost'?'danger':'gold',
        detail:e.result==='lost'?say('Defeat the occupiers and reclaim the square.','击败占领者并收复广场。'):
          e.reward?t(e.reward)+say(' joined your party','加入队伍'):say('First town secured','首城已稳固'),
        extra:e.result==='safe'?say('No raiders reached the town.','没有敌军抵达。'):e.contribution?help:
          e.result!=='lost'&&!f.basin!.journey!.realms?say('First defense complete · P for the next step','首城防守完成 · P 查看下一步'):undefined}
    }
    case 'levy':return {title:town+say(' · Reinforcements',' · 援军'),detail:t(e.role)+' → '+stationed(e.squad)}
    case 'works':{
      const what=building(e.project), cost=goodName(e.cost)
      const detail={
        started:say('Builders at work · −1 ','工匠开工 · −1 ')+cost,
        ready:e.project==='tower'?say('Arrows now cover the square.','箭塔开始掩护广场。'):e.project==='barracks'?
          say('Wardens defend the town. They stay here.','卫士留守城镇。'):say('Nearby allies recover health.','治疗附近友军。'),
        supplied:cost+say(' delivered · Tab → Towns to build',' 已送达 · Tab → 城镇建造'),
        paused:say('Inactive · Retake the square','已停用 · 收复广场'),
        resumed:say('Town control restored.','已收复城镇。')
      }[e.state]
      return {title:town+' · '+what+(e.state==='ready'?say(' complete','建造完成'):''),detail,art:projectArt(e.project,undefined,homeland(f)),
        tone:e.state==='paused'?'danger':e.state==='ready'?'gold':undefined}
    }
    case 'convoy':{
      const cargo=goodName(e.cargo)+' ×'+e.amount
      const title=cargo+' → '+town,share=e.share??0
      const forge=!f.basin!.journey?.pass?.tradeOnly&&(e.from<0||e.cargo==='steel'&&f.basin!.journey?.pass?.forge?.town===e.town)
      const source=e.source!==undefined&&e.source>=0?townName(f.basin!.frontier!.towns[e.source]):say('Enemy camp','敌军大营')
      switch(e.state){
        case 'ride':return {title,detail:e.from<0?say('Meet the wagon at the pass.','到山口接应商车。'):
          say('Meet the wagon within 30s.','30 秒内在出发地与商车会合。')}
        case 'paid':return {title:say('Escort fee · +'+e.coins+' coins','护航报酬 · +'+e.coins+' 金币'),tone:'gold',
          detail:title+say(' · Escorted '+share+'%',' · 跟车 '+share+'%')}
        case 'unpaid':return {title:town+say(' · Delivered without escort pay',' · 货已送达，未获护航报酬'),
          detail:share>=ESCORT_SHARE?say('Arrive beside the wagon to get paid.','需在商车旁一同抵达。'):
            say('Escorted '+share+'%. Meet at departure and guard at least '+ESCORT_SHARE+'%.',
              '跟车 '+share+'%。需在起点会合，跟车至少 '+ESCORT_SHARE+'%。')}
        case 'guard':return {title,detail:e.name+say(' leads '+e.count+' on escort duty.',' 带领 '+e.count+' 人护送商车。')}
        case 'raid':return {title:(forge?say('Forge supplies targeted · ','敌军拦截锻炉物资 · '):say('Enemy intercept · ','敌军劫道 · '))+cargo,tone:'danger',
          detail:source+say(' sent '+e.count+' troops.',' 抽调了 '+e.count+' 人。'),
          extra:say('Defend the wagon or strike their base.','保护商车，或趁机袭击敌军驻地。')}
        case 'saved':return {title,detail:say('The wagon escaped the raid.','商车脱险，货物完好。'),tone:'gold'}
        case 'lost':return {title:town+say(' · Cargo lost',' · 货物被劫'),detail:'−'+cargo,
          extra:e.from<0?say('The next wagon will try again.','下一趟商车会重新运送。'):say('Request another load in Towns.','可在城镇重新订货。'),tone:'danger'}
        case 'released':return {title:say('Escort recalled','护航结束'),detail:say(e.count+' troops heading back.','剩余 '+e.count+' 人正在归队。')}
      }
      break
    }
    case 'shipment':return {title:goodName(e.cargo)+' · '+townName(f.basin!.frontier!.towns[e.from])+' → '+town,
      art:e.role?kinArt(e.role):undefined,
      detail:{sent:say('Supply wagon on the road. Guard the load.','补给马车已出发。保护货物。'),
        lost:'−'+goodName(e.cargo)+' ×1 · '+say('Order again in Towns','在城镇重新订购'),
        returned:say('Gates closed · The wagon turned back.','城门关闭 · 马车折返。'),
        delivered:e.role?say('Enough supplies to equip ','物资已足够训练')+kinName(e.role)+say(' · B → Recruit',' · B → 募兵'):
          say('The supply wagon reached the square.','补给马车已抵达广场。')}[e.state],
      tone:e.state==='lost'||e.state==='returned'?'danger':undefined}
    case 'hire':return {title:kinName(e.role)+' → '+stationed(e.squad,e.posted),art:kinArt(e.role),
      detail:town+say(' workshop','工坊')+(e.name?' · '+e.name:'')+(e.cost?' · −1 '+goodName(e.cost):''),
      extra:kinSkill(e.role,revivalStage(f))}
    case 'sighting':return {title:say('New specialty · ','新见闻 · ')+kinName(e.role),art:kinArt(e.role),tone:'gold',
      detail:kinSkill(e.role,revivalStage(f)),
      extra:f.basin!.journey!.opening?.offers.length?
        say('B → Recruit · Your workshops can now train this unit.','B → 募兵 · 你的工坊现在可以训练这类专兵。'):
        say('Secure a town, then open B → Recruit.','取得城镇后按 B → 募兵，即可训练这类专兵。')}
    case 'lesson':return {title:town+say(' now trains ','改训')+kinName(e.role),art:kinArt(e.role),
      detail:kinSkill(e.role,revivalStage(f)),
      extra:say('Free switch. Current soldiers and recruitment cooldown unchanged.','免费改训，现役士兵和招募冷却不变。')}
    case 'piercing':return {title:town+say(' · Forgewing fired',' · 铸翼龙开火'),art:kinArt('ironwing'),tone:'gold',
      detail:say('Railgun · ','电磁炮 · ')+e.hits+say(' hit in a line. Draw enemies into a column.',' 个目标被贯穿。将敌人引成一列。')}
    case 'gear':return e.entrustedTo?
      {title:say('Entrusted to ','已托付给 ')+e.entrustedTo,detail:itemName(e.items[0]),
        extra:say('Meet them to recover it in U.','与对方会合后按 U 取回。'),art:itemIcon(e.items[0]),tone:'gold'}:
      {title:e.offered?say('Weapon found','获得武器'):e.stored?say('Stored · U to equip','已收下 · U 装备'):say('Gear equipped','装备已穿戴'),
      detail:e.items.map(itemName).join(' · '),extra:e.items.length===1?description(e.items[0],f.heroes[0]):say('U · Inspect your gear','U · 查看装备'),
      art:itemIcon(e.items[0]),tone:'gold'}
    case 'deed':return {title:traditionName(e.oath)+say(' · Tradition earned',' · 已解锁传统'),tone:'gold',art:traditionSeal(e.oath),
      detail:deedText(e.oath,true,town,!!f.basin!.journey!.realms),extra:say('A choice when you found your kingdom.','建国时可选择这项传统。')}
    case 'councilChanged':return {title:say('Council interrupted','议会中断'),tone:'danger',
      detail:say('No oath taken. Hold both towns and return to the safe capital square.','尚未立誓。守住两座城镇，肃清首都广场后返回。')}
    case 'envoy':{
      const origin=townName(f.basin!.frontier!.towns[e.from])
      if(e.state==='arrived')return {title:town+say(' · Council assembled',' · 议会已召集'),tone:'gold',art:icon('people'),
        detail:say('Press F in the safe capital square to compare traditions.','在安全的首都广场内按 F 比较立国传统。')}
      return {title:say('Envoy · ','信使 · ')+origin+' → '+town,art:icon('people'),
        detail:e.state==='sent'?say('Hold both towns until the council meets.','守住两座城镇，等待议会召开。'):
          say('A town fell. Hold two towns again to send a new envoy.','一座城镇失守。重新控制两座城镇，派出新信使。'),
        tone:e.state==='recalled'?'danger':undefined}
    }
    case 'founded':return {title:traditionName(e.oath)+say(' founded','立国'),art:traditionSeal(e.oath),tone:'gold',
      detail:town+' · '+districtName(e.oath)+'\n'+(e.recruit?t(e.recruit)+say(' joined your party','加入了你的队伍'):
        say('Roster full · All troops retained','军队已满 · 保留所有士兵')),
      extra:say('Horn full · ','号角已满 · ')+royalOrder(e.oath).name+' · '+royalOrder(e.oath).tip}
    case 'pursuit':return {title:royalOrder('orcHunter').name+' · '+({
      waiting:say('Hunters ready','猎手就绪'),marked:say('Target marked','已标记目标'),slain:say('Target slain','目标已倒下'),expired:say('Hunt ended','追猎结束')
    }[e.state]),art:icon('horn'),tone:e.state==='slain'?'gold':undefined,
      detail:e.state==='waiting'?say('Wound an enemy within 8s to start the volley.','8 秒内击伤敌人，发动齐射。'):
        e.state==='expired'?say('Stay near your target to keep it in range.','保持在目标附近，确保射程。'):
        (e.hunters?say('Hunters in pursuit · ','参与追猎的猎手 · ')+e.hunters:say('Recruit Orc Hunters for more volleys.','招募兽人猎手，增加齐射次数。'))}
    case 'recovery':return {title:royalOrder('healer').name+(e.healed?' · +'+e.healed+say(' HP',' 生命'):say(' · Shielded',' · 护盾生效')),art:icon('heart'),
      detail:e.medics?say('Medics · ','医师 · ')+e.medics+say('    Healed · ','    治疗 · ')+e.patients+say('    Shields · ','    护盾 · ')+e.shields:
        say('Personal shield · Regroup near a healer for a group heal.','个人护盾 · 在治疗师附近集结可群体治疗。')}
  }
}

export function noticeBody(n:Notice){
  return '<b>'+n.title+'</b><small>'+n.detail+'</small>'+(n.extra?'<small>'+n.extra+'</small>':'')
}

export function levySummary(){
  const troops=roadFeed.levies
  const destination=(e:typeof troops[number])=>stationed(e.squad,e.kind==='hire'&&e.posted)
  return [...new Set(troops.map(destination))].map(place=>{
    const counts=new Map<string,number>()
    for(const e of troops){
      if(destination(e)!==place)continue
      const name=e.kind==='levy'?t(e.role):kinName(e.role)
      counts.set(name,(counts.get(name)??0)+1)
    }
    return [...counts].map(([name,n])=>n>1?name+' ×'+n:name).join(' + ')+' → '+place
  }).join(' · ')
}

export function roadHistory(f:Frame){
  const team=f.basin!.teams[0]
  const path=team.adventurer?'<div class="growth-path"><strong>'+say('Hero growth','英雄成长')+'</strong>'+
    ADVENTURE_RANKS.map((goal,i)=>{
      const state=i<team.mastery?'earned':i===team.mastery?'next':'locked'
      const cost=i<team.mastery?'✓':i===team.mastery?team.renown+'/'+goal:String(goal)
      return '<div class="'+state+'"><b>'+cost+'</b><span>'+dashPerk(i+1,true)+'</span><small>'+
        healthCap(i+1)+say(' HP',' 生命')+' · '+staminaCap(i+1)+say(' stamina',' 体力')+'</small></div>'
    }).join('')+'<p>'+say('Earn a deed for a rescue, a new escort route, a cleared camp, a boss, a town pledge, a defense or founding your kingdom.','救援、开辟护送路线、清剿据点、击败首领、获得城镇效忠、守城或建国均可获得功绩。')+'</p></div>':''
  const entries=roadFeed.entries.slice().reverse()
  const row=(e:RoadRecord)=>{
    const n=e.kind==='reinforce'?reinforcement(f,e):e.kind==='captainSiege'?siegeNotice(f,e,true):notice(f,e)
    return '<div class="road-entry" data-tone="'+(n.tone??'')+'"><time>'+time(e.at)+'</time><span>'+noticeBody(n)+'</span></div>'
  }
  const rival=f.basin!.journey?.conquest?.rival,tide=rival?.tide
  const report=tide?entries.filter(e=>e.kind==='tide'||tide.trial&&e.kind==='enemyCompany'):
    rival?.siege?.trial?entries.filter(e=>e.kind==='captainSiege'||e.kind==='occupation'||e.kind==='enemyCompany'||e.kind==='offensive'):[]
  const title=tide?say('Counteroffensive','反攻战报'):say('Siege report','攻城战报')
  const timeline=report.length?'<strong>'+title+'</strong>'+report.map(row).join(''):''
  const rows=entries.filter(e=>!report.includes(e)).map(row)
  return '<div class="road-history">'+timeline+path+'<strong>'+say('Journey history','旅途记录')+'</strong>'+
    (rows.join('')||'<p>'+say('Your allies, rewards and decisions will appear here.','在此回顾旅伴、奖励与决定。')+'</p>')+'</div>'
}
