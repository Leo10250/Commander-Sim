import type { Frame } from '../game/model'
import type { RoadRecord } from '../game/roadRecord'
import type { ProjectKind } from '../game/opening'
import { roadPower } from '../game/roadCombat'
import { say,t } from '../i18n'
import { miniFigure } from './basinArt'
import { dashPerk,rankLabel,sourceName } from './combatCard'
import { projectArt } from './firstTown'
import { districtName,townName,traditionName } from './frontierText'
import { deedText,royalOrder } from './foundingText'
import { traditionSeal } from './kingdomStories'
import { icon } from './icons'
import { kinName,kinSkill,lessonName,teacherName,stationed } from './kinNames'
import { kinArt } from './kinFigures'
import { blessing, godName, relicName } from './godNames'
import { godImage } from './godFigures'
import { teacherArt } from './diasporaArt'
import { RoadFeed } from './roadFeed'
import { itemIcon } from './treasureArt'
import { itemName,description } from './treasureText'
import { goodName } from './wealthNames'
import { citadelNotice } from './citadelText'
import { moonNotice } from './moonText'
import { warNotice } from './conquestText'

export const roadFeed=new RoadFeed()
export const building = (kind:ProjectKind) => ({
  tower:say('Watchtower','箭塔'), barracks:say('Barracks','兵营'), infirmary:say('Infirmary','医馆'),
})[kind]
const time=(at:number)=>Math.floor(at/3600)+':'+String(Math.floor(at/60)%60).padStart(2,'0')
type Notice={title:string; detail:string; art?:string; extra?:string; tone?:'gold'|'danger'}

export function notice(f:Frame,e:RoadRecord):Notice {
  const town='town'in e&&e.town!==undefined&&e.town>=0?townName(f.basin!.frontier!.towns[e.town]):''
  const renown=say(' renown',' 声望')
  switch(e.kind){
    case 'muster':{
      const name=town||say('Royal camp','王营')
      const heading=e.captain?e.captain+' · '+name:name
      if(e.state==='army')return {title:say('A hundred under your banner','百人之师'),tone:'gold',art:icon('horn'),
        detail:e.count+say(' soldiers assembled',' 名士兵已集结'),extra:say('1 Follow · 2 Hold · 3 Charge','1 跟随 · 2 坚守 · 3 冲锋')}
      if(e.state==='arrived')return {title:heading+say(' has arrived',' 已抵达'),tone:'gold',art:icon('hold'),
        detail:e.count+(e.flag?say(' soldiers at the rally flag',' 人已抵达集结点'):say(' soldiers joined you in the field',' 人已与你会合'))}
      return {title:heading+say(' trained ',' 训练了 ')+e.count+say(' soldiers',' 名士兵'),art:icon('people'),
        detail:say('They guard their town until you call.','他们会驻守家乡，等待召集。'),
        extra:say('Tab → Army · Call the banners','Tab → 军队 · 召集各军')}
    }
    case 'citadel':return citadelNotice(e,town)
    case 'moon':return moonNotice(e,town)
    case 'territory':case 'front':case 'siege':return warNotice(f,e)
    case 'guards':return {title:e.names.join(' & ')+say(' joined your party','加入队伍'),
      detail:say('Wagon saved','救下马车')+' · +'+e.gain+renown,
      extra:say('1 Follow · 2 Hold · 3 Charge','1 跟随 · 2 坚守 · 3 冲锋'),art:icon('people')}
    case 'missed':return {title:say('The guards are gone','未能救下护卫'),tone:'danger',
      detail:say('You can still win a town and recruit a volunteer.','仍可夺取城镇，招募志愿兵。')}
    case 'duel':
      if(e.relic==='blades')return {title:say('Crown of Blades equipped','已戴上万剑王冠'),tone:'gold',art:icon('solo'),
        detail:say('Tap J to throw three swords. Hold J for a wide fan.','轻按 J 射出三剑，长按 J 扇形齐射。'),
        extra:say('Fall in battle and the Crown drops.','战败时王冠会掉落。')}
      return {title:relicName(e.relic),tone:'gold',art:godImage(e.relic),
        detail:godName(e.relic)+' · +15'+renown+(e.healed?' · +'+e.healed+say(' HP',' 生命'):''),
        extra:blessing(e.relic)}
    case 'ally':return {title:e.name+say(' joined your party','加入队伍'),art:miniFigure('mage'),
      detail:say('Fought beside you · Chain lightning','曾与你并肩作战 · 连锁闪电')}
    case 'changed':return {title:say('Action unavailable','条件已改变'),tone:'danger',
      detail:say('Check your distance, supplies and room for recruits.','请查看距离、物资与队伍空位。')}
    case 'horn':return {title:say('Horn refilled','号角已充满'),detail:e.crown?
      say('The graves remain for a Crown rite.','可用王冠仪式唤醒亡者。'):say('Seek the Eternal Crown to raise the dead.','获得永恒王冠后可唤醒亡者。')}
    case 'crown':return {title:say('Eternal Crown awakened','永恒王冠已觉醒'),tone:'gold',
      detail:say('Use F by a grave to raise the fallen or release a soul.','在坟墓旁按 F 唤起亡者或释放灵魂。'),art:icon('horn')}
    case 'promotion':{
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
      detail:town+' · +'+e.renown+renown+' · +'+e.price+(e.banked?say(' civilization banked',' 文明点已存入'):say(' civilization',' 文明点')),
      extra:(e.closed?say('Merchant kept the cargo. ','货物仍归商人。'):'')+
        (e.gift?itemName(e.gift)+(e.equipped?say(' equipped · ',' 已装备 · '):say(' stored · ',' 已收下 · '))+description(e.gift):
          e.closed?'':say('Goods delivered. The merchant keeps the sale proceeds.','货物已送达，货款归商人。')),
      art:e.gift?itemIcon(e.gift):icon('check'),tone:'gold'}
    case 'failed':return {title:e.name+say(' · Contract ended',' · 合约结束'),tone:'danger',
      detail:town+' · '+(e.reason==='distance'?say('Stay close on the road and at the gate.','途中和抵达时都要守在车旁。'):
        e.reason==='fallen'?say('You fell. No soldier was with the cart at the gate.','你倒下了，商车抵达时身边没有护卫。'):
        e.reason==='lost'?say('The thieves escaped with the cargo.','货物已被劫走。'):say('No buyer could take the cargo.','找不到能接收货物的买家。'))}
    case 'pledge':return {title:town+say(' pledged to you','向你效忠'),tone:'gold',art:icon('hold'),
      detail:say('Towns held · ','已控制城镇 · ')+e.count+(e.school?say('   Learned · ','   学会 · ')+t(e.school):''),
      extra:e.first?say('The town will fund your first building.','城镇将出资修建首座建筑。'):
        e.count<2?say('Secure a second pledge for the council.','争取第二座城镇的效忠，召集议会。'):
        say('Defend your first town and hold both flags for the envoy.','守住首城和两面旗帜，等待信使抵达。')}
    case 'volunteer':return {title:town+say(' sent a volunteer','派出志愿兵'),detail:t(e.role)+' → '+stationed(e.squad)}
    case 'build':return {title:town,detail:say('Building ','正在修建')+building(e.project),art:projectArt(e.project)}
    case 'defense':{
      const result={safe:say('Road secure','道路安全'),lost:say('Occupied','失守'),saved:say('Defense held','守城成功'),
        reclaimed:say('Reclaimed','已收复'),intercepted:say('Raid intercepted','击退来袭敌军')}[e.result]
      const help=building(e.project)+' · '+({
        tower:say('Shots fired','射击次数'), barracks:say('Wardens posted','派驻卫士'), infirmary:say('HP restored','恢复生命')
      })[e.project]+' × '+e.contribution
      return {title:town+' · '+result,art:e.reward?miniFigure(e.reward):icon('hold'),tone:e.result==='lost'?'danger':'gold',
        detail:e.result==='lost'?say('Defeat the occupiers and reclaim the square.','击败占领者并收复广场。'):
          e.reward?t(e.reward)+say(' joined your party','加入队伍'):say('First town secured','首城已稳固'),
        extra:e.result==='safe'?say('No raiders reached the town.','没有敌军抵达。'):e.contribution?help:undefined}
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
      return {title:town+' · '+what+(e.state==='ready'?say(' complete','建造完成'):''),detail,art:projectArt(e.project),
        tone:e.state==='paused'?'danger':e.state==='ready'?'gold':undefined}
    }
    case 'shipment':return {title:goodName(e.cargo)+' · '+townName(f.basin!.frontier!.towns[e.from])+' → '+town,
      art:e.role?kinArt(e.role):undefined,
      detail:{sent:say('Supply wagon on the road. Guard the load.','补给马车已出发。保护货物。'),
        lost:say('Supply wagon robbed · Order again in Towns','物资被劫 · 在城镇重新订购'),
        returned:say('Gates closed · The wagon turned back.','城门关闭 · 马车折返。'),
        delivered:e.role?say('Enough supplies to equip ','物资已足够训练')+kinName(e.role)+say(' · F in town',' · 在城镇按 F'):
          say('The supply wagon reached the square.','补给马车已抵达广场。')}[e.state],
      tone:e.state==='lost'||e.state==='returned'?'danger':undefined}
    case 'hire':return {title:kinName(e.role)+' → '+stationed(e.squad,e.posted),art:kinArt(e.role),
      detail:town+say(' workshop','工坊')+(e.name?' · '+e.name:'')+(e.cost?' · −1 '+goodName(e.cost):''),
      extra:e.craft?lessonName(e.craft)+' · '+kinSkill(e.role,f.basin!.journey!.afterlife?.crown.stage??0):undefined}
    case 'teacher':return {title:(e.name??teacherName(e.craft))+(e.guiding?say(' · Following you',' · 跟随中'):(' → '+town)),art:teacherArt(e.craft),
      detail:e.guiding?say('Civilian wagon · F in town to teach. P → Workshops to reroute.','平民马车 · 到城镇按 F 授艺。按 P 在工坊选择路线。'):
        say('Traveling independently. Teaching starts on arrival.','工匠自行上路，抵达后传授技艺。'),
      extra:e.role?town+' · '+lessonName(e.craft)+' → '+kinName(e.role):undefined}
    case 'lesson':{
      const who=e.name??teacherName(e.craft), role=kinName(e.role)
      const craft=lessonName(e.craft)+' → '+role
      const school=town+' · '+craft
      const art=teacherArt(e.craft)
      switch(e.step){
        case 'offered':return {title:say('Optional · Meet ','支线 · 会见')+who+say(' the Dragon Tamer','驯龙师'),detail:school,art,
          extra:say('F by the wagon in ','在马车旁按 F · ')+townName(f.basin!.frontier!.towns[e.from!])+say(' · P → Workshops',' · P → 工坊')}
        case 'ambushed':return {title:who+say(' is under attack!','遭到袭击！'),detail:say('Protect the wagon to ','保护马车前往')+town,art,tone:'danger'}
        case 'lost':return {title:who+say(' · Wagon lost',' · 马车失守'),detail:town+say(' missed the lesson. Guide another teacher.','未学到技艺，另寻工匠。'),art,tone:'danger'}
        case 'diverted':return {title:who+say(' changed course','改变路线'),detail:school,art}
        case 'held':return {title:who+say(' stopped outside ','停在城外 · ')+town,detail:say('New rulers · F at the wagon to choose again','城主已变 · 在马车旁按 F 重新选择'),art,tone:'danger'}
        case 'arrived':return {title:who+say(' reached ','抵达')+town,detail:craft,art,
          extra:e.known?say('This craft is already taught here.','此地已传授这门技艺。'):e.previous&&e.previous!==e.role?
            say('Replaces ','替换')+kinName(e.previous)+say(' for new hires. Veterans keep their gear.','。老兵保留原有装备。'):
            e.hostile?say('Enemy workshop','敌方工坊'):say('See the workshop in P → Workshops.','按 P 在工坊查看详情。')}
        case 'ready':return {title:town+' · '+role+say(' workshop ready','工坊开张'),art:kinArt(e.role),tone:'gold',
          detail:(e.name?e.name+' · ':'')+craft,extra:e.hostile?say('The enemy can field this soldier.','敌方可派出此兵种。'):
            f.basin!.frontier!.towns[e.town].owner===0?say('F in the square to recruit.','在广场按 F 招募。'):
            say('Secure the town to recruit here.','控制城镇后可招募。')}
      }
    }
    case 'piercing':return {title:town+say(' · Forgewing fired',' · 铸翼龙开火'),art:kinArt('ironwing'),tone:'gold',
      detail:say('Railgun · ','电磁炮 · ')+e.hits+say(' hit in a line. Draw enemies into a column.',' 个目标被贯穿。将敌人引成一列。')}
    case 'gear':return {title:e.stored?say('Stored · U to equip','已收下 · U 装备'):say('Gear equipped','装备已穿戴'),
      detail:e.items.map(itemName).join(' · '),extra:e.items.length===1?description(e.items[0]):say('U · Inspect your gear','U · 查看装备'),
      art:itemIcon(e.items[0]),tone:'gold'}
    case 'deed':return {title:traditionName(e.oath)+say(' · Tradition earned',' · 已解锁传统'),tone:'gold',art:traditionSeal(e.oath),
      detail:deedText(e.oath,true,town),extra:say('A choice when you found your kingdom.','建国时可选择这项传统。')}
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
      extra:royalOrder(e.oath).name+' · '+royalOrder(e.oath).tip}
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
  const rows=roadFeed.entries.slice().reverse().map(e=>{
    const n=notice(f,e)
    return '<div class="road-entry" data-tone="'+(n.tone??'')+'"><time>'+time(e.at)+'</time><span>'+noticeBody(n)+'</span></div>'
  })
  return '<div class="road-history"><strong>'+say('Journey history','旅途记录')+'</strong>'+
    (rows.join('')||'<p>'+say('Your allies, rewards and decisions will appear here.','在此回顾旅伴、奖励与决定。')+'</p>')+'</div>'
}
