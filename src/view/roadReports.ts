import type { Frame } from '../game/model'
import type { Kind } from '../game/content'
import type { RoadRecord } from '../game/roadRecord'
import type { ProjectKind } from '../game/opening'
import { ESCORT_SHARE } from '../game/escortPay'
import { highwayNews } from './highwayStatus'
import { roadPower } from '../game/roadCombat'
import { ADVENTURE_RANKS } from '../game/skillRules'
import { healthCap, staminaCap } from '../game/vitals'
import { say,t } from '../i18n'
import { miniFigure } from './basinArt'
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
import { kinName,kinSkill,stationed } from './kinNames'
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
    case 'robbery':case 'reprisal':return highwayNews(f,e,town)
    case 'request':case 'family':case 'rescueTalent':return peopleNews(e,town)
    case 'defenseReward':return {...estateNotice(e,town),title:say('Defended ','成功保卫')+town,tone:'gold',art:icon('hold')}
    case 'supplyCrew':return {...estateNotice(e,town),tone:e.phase==='failed'||e.phase==='full'?'danger':'gold'}
    case 'caravanTrade':case 'market':case 'upgrade':case 'farm':case 'forage':
      return {...estateNotice(e,town),tone:e.kind==='forage'&&e.full?'danger':'gold'}
    case 'mountainRoad':return {art:icon('hold'),tone:e.event==='blocked'?'danger':'gold',...roadNews(e,town)}
    case 'passSighted':return {art:icon('hold'),tone:'gold',title:say('A fire in the mountains','山中的火光'),
      detail:say('Scouts saw smoke rising from a frozen fortress. The mountain pass is open.','斥候发现冰封堡垒升起浓烟。通往北方的山隘已开放。'),
      extra:say('P · Track Beyond the Mountain Pass','P · 追踪「越过山隘」')}
    case 'pass':return e.result==='forge'?{art:icon('hold'),tone:'gold',
      title:town+say(' · Ancient forge',' · 远古锻炉'),
      detail:say('Local soldiers refitted in heavy armor · ','已换装重甲的士兵 · ')+e.count,
      extra:f.partner?say('F at the forge or pass · Travel or trade','在锻炉或山隘按 F · 旅行或贸易'):say('F at the forge or pass · Visit Frosthaven to open trade','在锻炉或山隘按 F · 重返霜港村开通商路')}:
      {art:icon('hold'),tone:'gold',title:say('Beyond the Mountain Pass','越过山隘'),
        detail:e.result==='won'?say('Forgeheart · Perfect guard empowers your next strike.','熔炉之心 · 完美格挡强化下一击。'):
          e.result==='lost'?say('Defeated · Regroup and try again.','战败 · 重整旗鼓再出发。'):say('Withdrew from the pass','撤出山隘'),
        extra:f.partner?say('F at the gate · Choose a forge town','在山门按 F · 选择锻炉城镇'):e.count+say(' came home · ',' 人归来 · ')+e.losses+say(' fell',' 人阵亡')}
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
        detail:e.count+(e.flag?say(' soldiers at the rally flag',' 人已抵达集结点'):say(' soldiers joined you in the field',' 人已与你会合'))}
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
      return {title:say('Eternal Crown unlocked','已解锁永恒王冠'),tone:'gold',art:crown,
        detail:(source?source+' · ':'')+say('F at graves to raise allies or release souls for a single heal.','靠近遗骸按 F，唤起亡者参战或安息并治疗一次。'),
        extra:say('Both earn 1 soul per grave. P → Trails for progress.','两种仪式每具遗骸都得 1 魂。按 P 在「线索」查看进度。')}
    }
    case 'firstRite':return {title:say('Eternal Crown · ','永恒王冠 · ')+
      (e.mercy?say('Souls released','亡者安息'):e.assisted?say('Ally raised the dead','友军自动唤起亡者'):say('Fallen raised','唤起亡者')),
      tone:'gold',art:crown,
      detail:(e.mercy?say('Healed once','一次性治疗'):say('Undead allies +','亡军 +')+e.count)+
        say(' · Souls +',' · 王冠魂数 +')+e.count,
      extra:e.mercy?say('No undead joined. You can choose again at other graves.','本次没有亡者入队。遇到其他遗骸时可重新选择。'):
        say('Undead follow orders and take no army slots. You can still release other souls.','亡军听从军令，不占名额。仍可让其他亡魂安息。')}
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
      const forge=e.from<0||e.cargo==='steel'&&f.basin!.journey?.pass?.forge?.town===e.town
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
      extra:kinSkill(e.role,f.basin!.journey!.afterlife?.crown.stage??0)}
    case 'lesson':return {title:town+say(' now trains ','改训')+kinName(e.role),art:kinArt(e.role),
      detail:kinSkill(e.role,f.basin!.journey!.afterlife?.crown.stage??0),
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
  const rows=roadFeed.entries.slice().reverse().map(e=>{
    const n=e.kind==='reinforce'?reinforcement(f,e):notice(f,e)
    return '<div class="road-entry" data-tone="'+(n.tone??'')+'"><time>'+time(e.at)+'</time><span>'+noticeBody(n)+'</span></div>'
  })
  return '<div class="road-history">'+path+'<strong>'+say('Journey history','旅途记录')+'</strong>'+
    (rows.join('')||'<p>'+say('Your allies, rewards and decisions will appear here.','在此回顾旅伴、奖励与决定。')+'</p>')+'</div>'
}
