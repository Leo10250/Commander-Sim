import { say } from '../i18n'
import type { Hybrid } from '../game/diaspora'
import type { Frame } from '../game/model'
import { assists } from '../game/sorties'

export const stationed=(group:number,posted=false)=>group?say('Squad '+group,'小队 '+group):
  posted?say('Garrison','驻军'):say('Party','队伍')
const types:Record<Hybrid,[string,string,string,string,string]>={
  skyaxe:['Orc Dragonrider','兽人龙骑士','#ff915f','Throws a fan of burning axes from dragonback.','从龙背掷出三把燃烧的飞斧。'],
  ironwolf:['Ironwolf Knight','铁狼骑士','#91dfff','Charges through the line and shields the pack.','冲破战线，为狼群披甲。'],
  mercy:['Grave Medic','引魂医师','#89ffcb','Calls an ally back from a fresh grave or heals the wounded.','从新坟唤回阵亡的战友，或治疗伤员。'],
  blink:['Rift Outrider','裂隙游骑','#f19bff','Blinks behind an enemy and fires into the rear.','闪现至敌后，背袭射击。'],
  ironwing:['Forgewing','铸翼龙','#50eaff','Fires a railgun through an entire column.','用电磁炮贯穿整列敌军。'],
  steam:['Siege Giant','蒸汽攻城巨人','#ffbf67','Rams enemy walls and scatters defenders.','冲撞城墙，震散守军。'],
  relic:['Bell Knight','鸣钟骑士','#cdb1ff','Rings a death knell that drains nearby foes.','敲响丧钟，汲取周围敌人的生命。'],
  warden:['Rampart Guard','壁垒卫士','#ffe691','Raises a ward that shelters nearby allies.','展开光盾，庇护周围的友军。'],
  garden:['Grove Titan','林地泰坦','#b2f17a','Roots nearby enemies and heals allies beneath its canopy.','用树根缠住敌军，治疗树荫下的友军。'],
  thunder:['Stormfang','雷牙狼骑','#88e6ff','Leaps between enemies in a chain of lightning.','化为闪电在敌阵间跳跃。'],
  glass:['Mirrorblade','镜刃武士','#ffb1d8','Attacks from both sides with a mirror twin.','召唤镜像，从两侧夹击。'],
  bolt:['Sun Gunner','烈日炮手','#ffd676','Focuses sunlight into a searing blast.','汇聚日光，灼烧目标区域。']
}
export const kinName=(kind:Hybrid)=>say(types[kind][0],types[kind][1])
export function revivalStage(f:Frame){
  const j=f.basin!.journey!,c=j.afterlife?.crown
  return j.opening?c?.path==='undying'&&j.founding?.undying?c.stage:0:undefined
}
export function kinSkill(kind:Hybrid,crownStage?:number){
  if(kind==='mercy'&&crownStage!==undefined)return crownStage
    ?say('Heals allies or raises a fallen ally if there is a free army slot.','治疗友军，有空余兵额时可借王冠唤回一名战友。')
    :say('Heals allies. Revival requires the Undying path and a free army slot.','治疗友军。接受王冠的不死之力且有空余兵额时可唤回战友。')
  return say(types[kind][3],types[kind][4])
}
export function teamwork(kind:Hybrid,crownStage?:number){
  const lead=assists[kind]?kind:(Object.keys(assists) as Hybrid[]).find(k=>assists[k]===kind)!
  const partner=lead===kind?assists[lead]!:lead
  const move={
    skyaxe:say('Pierce the axe target with a railgun.','电磁炮贯穿飞斧目标。'),
    ironwolf:say('Lightning bursts from a charging wolf.','铁狼冲锋时迸发闪电。'),
    relic:crownStage===0?say('The bell heals nearby allies.','钟声治疗附近的友军。'):
      say('The bell raises a fallen ally or heals the living.','钟声唤回战友或治疗生者。'),
    steam:say('Sunfire erupts where the giant lands.','巨人撞击处爆发日炎。'),
    garden:say('Shield allies among the roots.','保护树根中的友军。'),
    blink:say('A mirror twin strikes at the departure point.','镜像在闪现起点突袭。')
  }
  return say('Near ','靠近')+kinName(partner)+' · '+move[lead as keyof typeof move]
}
export const kinColor=Object.fromEntries(Object.entries(types).map(([k,v])=>[k,v[2]])) as Record<Hybrid,string>
