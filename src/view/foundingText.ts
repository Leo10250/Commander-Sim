import type {Kind} from '../game/content'
import type {Tradition} from '../game/founding'
import type {Frame, Side} from '../game/model'
import {say} from '../i18n'

// The comparison, oath, R tooltip and journal describe the same command.
export function royalOrder(kind:Kind){
  switch(kind){
    case 'graveKnight':return {
      name:say('Soul call','还魂'),
      effect:say('Restore 32 HP to nearby soldiers and summons of the Undying Court.','附近的不死士兵与召唤亡军恢复 32 点生命。'),
      tip:say('Regroup wounded soldiers and sound R.','集结受伤的亡军，按 R。')}
    case 'orcHunter':return {
      name:say('Pursuit','追猎'),
      effect:say('Mark the weakest wounded foe nearby. Hunters fire for 4s and hit harder below half health.','标记附近伤势最重的敌人。猎手连射 4 秒，对半血以下敌人伤害更高。'),
      tip:say('Wound a foe, then sound R.','先击伤敌人，再按 R。')}
    case 'healer':return {
      name:say('Recovery','复苏'),
      effect:say('Nearby healers and supplied medics restore allies to full health. You gain a shield even alone.','附近治疗师和备药的医师为友军回满生命。独自行动时也能获得护盾。'),
      tip:say('Regroup near a healer, then sound R.','在治疗师身旁集结，按 R。')}
    case 'wolfRider':return {
      name:say('Hunt','围猎'),
      effect:say('Call nearby wolf packs away from the roads to join your hunt.','召集附近在路上巡逻的狼群，与你一同围猎。'),
      tip:say('Sound R near a hunting pack.','在狼群附近按 R。')}
    case 'fireDrake':return {
      name:say('Skycall','天袭'),
      effect:say('Call available dragons into a three-strike dive. Dragons carrying wagons finish their flight first.','召集空闲飞龙，连续俯冲三次。运送马车的飞龙优先完成运输。'),
      tip:say('Sound R when your dragons are free.','飞龙空闲时按 R。')}
    default:return {
      name:say('Horn','号角'),
      effect:say('Keep the war horn. Sound it to speed up attacks across your army.','保留战斗号角。吹响时提升全军攻击速度。'),
      tip:say('Sound R to speed up your army’s attacks.','按 R 提升全军攻击速度。')}
  }
}

export function currentOrder(f:Frame,side:Side){
  const j=f.basin?.journey,kind=j?.heart?.coronation?.kind
  if(side===0&&j?.founding?.undying)return royalOrder('graveKnight')
  if(side===0&&j?.opening&&j.founded&&kind)return royalOrder(kind)
}

export function homeland(kind:Tradition){
  switch(kind){
    case 'graveKnight':return say('All soldiers rise as undead. Summons share the army limit.','所有新兵都以亡者之身参战，召唤也占用兵额。')
    case 'orcHunter':return say('Sunsteel fuels a crushing defense at the gate.','日钢驱动城门重击，粉碎来敌。')
    case 'healer':return say('Moonfruit supplies medicine for the roads.','用月果制药，救治沿途伤员。')
    case 'wolfRider':return say('Packs guard wagons and hunt giants.','狼群守护商车，猎杀巨人。')
    case 'fireDrake':return say('Dragons fly wagons over broken bridges.','飞龙载着马车飞越断桥。')
    case 'pike':return say('Sunsteel arms the watch to repel attackers.','用日钢武装守军，击退来敌。')
  }
}

export function deedText(kind:Kind,earned:boolean,town='',split=false){
  if(kind==='graveKnight')return say('Accepted the Eternal Crown','已接受永恒王冠')
  // Separate kingdoms can earn the charter by raising a flag, even if
  // another captain did the fighting or no refugee wagon ever set out.
  if(split){
    if(kind==='pike')return say('Held two towns under your flag','控制两座城镇')
    if(kind==='orcHunter')return earned?say('Orc clan support','兽人部族支持')+(town?' · '+town:''):
      say('Claim an orc clan town.','占领一座兽人部族城镇。')
    if(kind==='healer')return earned?say('Orchard support','果园村民支持')+(town?' · '+town:''):
      say('Claim an orchard town or escort its families.','占领果园村镇，或护送果园村民脱险。')
  }
  switch(kind){
    case 'orcHunter':return !earned?say('Liberate an orc-held town.','解放一座兽人占领的城镇。'):
      town?say('Freed '+town+' from the orcs','从兽人手中解放了'+town):say('Freed an orc-held town','解放了兽人占领的城镇')
    case 'healer':return !earned?say('Guide orchard families to safety.','护送果园村民脱险。'):
      say('Saved orchard families','救下果园村民')+(town?' · '+town:'')
    case 'wolfRider':return earned?say('Claimed a wolf den','占领了狼穴'):say('Clear and claim a wolf den.','清剿并占领一处狼穴。')
    case 'fireDrake':return earned?say('Raised a dragon to adulthood','养大了一条飞龙'):say('Raise a dragon to adulthood.','将一条飞龙养大。')
    default:return say('Defended your first town and held two towns','守住了首城并控制两座城镇')
  }
}
