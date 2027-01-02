import { care, RESCUE_THRESHOLD, routineCare, towerStats, wardens, type Upgrade, type EstateNews, type SupplyPause } from '../game/estateRules'
import { say } from '../i18n'
import { goodName } from './wealthNames'

const names:Record<Upgrade,[string,string]>={
  tower:['Guard tower','守望塔'],marksman:['Eagle eye','鹰眼塔'],volley:['Volley tower','连弩塔'],
  barracks:['Garrison','卫戍营'],bastion:['Iron guard','重甲营'],muster:['Vanguard','先锋营'],
  infirmary:['Clinic','诊疗所'],hospice:['Sanctuary','济世堂'],rescue:['Trauma ward','急救所'],
  farm:['Farmstead','大农庄'],orchard:['Orchard','丰收园'],hatchery:['Henhouse','养鸡场']
}
export const upgradeName=(id:Upgrade)=>say(...names[id])
// Each row uses the same metric order in both choices. The cards and the
// completion notice use the exact same stats as the town simulation.
export function benefitLines(id:Upgrade):string[]{
  switch(id){
    case 'tower':case 'marksman':case 'volley':{
      const s=towerStats[id]
      const style=id==='marksman'?say('Targets highest HP','优先攻击高生命敌人'):
        id==='volley'?say('Up to 3 targets','最多攻击 3 个目标'):say('Faster bolts','射速提升')
      return [say('Range '+s.range+' · '+s.damage+' damage','射程 '+s.range+' · 伤害 '+s.damage),
        say('Every '+Math.round(s.cooldown/6)/10+'s · ','每 '+Math.round(s.cooldown/6)/10+' 秒 · ')+style]
    }
    case 'barracks':case 'bastion':case 'muster':{
      const s=wardens[id]
      return [say(s.count+' guards · '+s.hp+' HP each',s.count+' 名卫士 · 每人 '+s.hp+' 生命'),
        say('Reinforce every '+s.replace+'s','每 '+s.replace+' 秒补员')]
    }
    case 'infirmary':case 'rescue':case 'hospice':{
      const s=care[id],rescue=id==='rescue'
      const cycle=say('Radius '+s.radius+' · Every '+s.period/60+'s','半径 '+s.radius+' · 每 '+s.period/60+' 秒')
      const amount=rescue?routineCare(s.amount):s.amount
      const threshold=(RESCUE_THRESHOLD*100)+'%'
      const wounded=rescue?say(' · +'+s.amount+' at ≤'+threshold+' HP',' · 生命 ≤'+threshold+' 时 +'+s.amount):''
      return [cycle,say('Troops +'+amount+' HP','士兵 +'+amount)+wounded]
    }
    case 'farm':return [say('Crop time −25%','种植用时 −25%'),say('Laying time −20%','产蛋用时 −20%')]
    case 'orchard':return [say('Double harvests','收成翻倍'),say('Greens 10s · Moonfruit 18s','蔬菜 10 秒 · 月果 18 秒')]
    case 'hatchery':return [say('Two eggs per feeding','每次喂食产 2 枚蛋'),say('Adult hens lay every 10s','母鸡每 10 秒产蛋')]
  }
}
export const benefit=(id:Upgrade)=>benefitLines(id).join(' · ')
export function supplyPauses():Record<SupplyPause,string>{
  return {
    bridge:say('Route blocked · Repair the bridge to resume','道路中断，修好桥梁后继续'),
    reserved:say('Reserved for the Sun Gate · Light it first','物资已预留，先点亮太阳门'),
    budget:say('Over budget · Scout or stop and raise the cap','超过预算，探索免费来源或停止后提高上限'),
    coins:say('Treasury low · Trade for coins or gather by hand','国库不足，先贸易赚取金币或手动采集'),
    unknown:say('Scout a source or deposit supplies in town','暂无来源，探索产地或回城交存物资'),
    embargo:say('Trade blocked · Lift the embargo or gather by hand','贸易受阻，解除禁运或手动采集'),
    incoming:say('Already on the road · Waiting for delivery','已有物资在途，等待入库'),
  }
}
export function estateNotice(e:EstateNews,town:string){
  switch(e.kind){
    case 'caravanTrade':return {title:e.name+' · '+say('Caravan','商会马车'),
      detail:goodName(e.good)+(e.sold?' −1 · +':' +1 · −')+e.price+say(e.price===1?' coin':' coins',' 金币')}
    case 'supplyCrew':{
      const name=goodName(e.good)+(e.count?' ×'+e.count:'')
      const detail={...supplyPauses(),
        sent:say('Crew sent','已派人出发'),loaded:e.paid?say('Purchased · −'+e.paid+' coins','已买到 · 金币 −'+e.paid):say('Collected · Returning','已采集，正在运回'),
        delivered:say('Stores +','库存 +')+(e.count??1),failed:say('Source unavailable · No charge','未能取到，未扣款'),
        lost:say('Town lost · Restart supply after recapture','城镇易主，收复后可重新安排备料'),
        full:say('Stores full · Waiting to unload','库存已满，等待入库')}[e.phase]
      const rest=e.remaining?say(' · Still need ×',' · 仍缺 ×')+e.remaining+
        (e.phase==='delivered'||e.phase==='failed'?say(' · B → Supplies',' · B → 物资查看来源'):''):''
      return {title:town+' · '+name,detail:detail+rest}
    }
    case 'defenseReward':return {title:town+say(' defended','守住了'),detail:say('+'+e.points+' civilization points','文明点 +'+e.points)}
    case 'forage':return {
      title:e.full?say('No change','未获得物资'):goodName(e.good)+' +1',
      detail:say('Pack ','行囊 ')+e.count+say(' · B → Supplies to deposit',' · 回城按 B → 物资')}
    case 'market':return {title:town,detail:e.good?goodName(e.good)+' +1 · −'+e.paid+say(' coins',' 金币'):
      say('Deposited '+e.count+' items','已入库 '+e.count+' 件物资')}
    case 'upgrade':return {title:town+' · '+upgradeName(e.target),detail:e.ready?benefit(e.target):
      say('Upgrading · Current building stays active','升级中，原建筑继续工作')}
    case 'farm':{
      const collect=e.crop==='fruit'?say('Moonfruit','月果'):say('Greens','蔬菜')
      const notes={
        place:say('Building a farm · 6s','修建农庄 · 6 秒'),
        ready:!e.amount?say('Farm ready · Residents are growing greens','农庄建成 · 居民开始种菜'):
          (e.crop?collect:say('Eggs','鸡蛋'))+say(' ready for collection','已成熟'),
        greens:say('Greens take priority','优先种蔬菜'),fruit:say('Moonfruit takes priority','优先种月果'),
        henhouse:say('Coop built · Residents feed hens and collect eggs','鸡舍建成 · 居民自动喂鸡、收蛋'),
        pick:collect+' +'+e.amount,raise:say('Chick fed · Greens −1','已喂养小鸡 · 蔬菜 −1'),
        feed:say('Hen fed · Greens −1','已喂养母鸡 · 蔬菜 −1'),
        eggs:say('Eggs +','鸡蛋 +')+e.amount,sell:say('Coins +','金币 +')+e.amount,
        meal:say('Omelet · HP +','蔬菜煎蛋 · 生命 +')+e.amount,
      }
      return {title:town+say(' · Farm',' · 农庄'),detail:notes[e.task]}
    }
  }
}
