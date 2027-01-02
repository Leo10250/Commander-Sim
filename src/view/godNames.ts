import type { God } from '../game/forgotten'
import { say } from '../i18n'

export const godColor:Record<God,string>={
  mirror:'#ffa7db',architect:'#b7f98b',storm:'#6deaff',sorcerer:'#da9fff',overlord:'#ff9864'
}
export const godName=(kind:God)=>({
  mirror:say('Mirror Knight','镜之骑士'),architect:say('Stone Architect','磐石造物主'),
  storm:say('Storm Sovereign','风暴君王'),sorcerer:say('Veil Magus','幻幕法师'),overlord:say('World Overlord','世界霸主')
})[kind]
export const relicName=(kind:God)=>({
  mirror:say('Mirror Mantle','镜影披风'),architect:say('Mason’s Heart','石匠之心'),
  storm:say('Storm Halo','雷霆光环'),sorcerer:say('Veil Mask','幻幕面具'),overlord:say('Worldseal','世界之印')
})[kind]
export const blessing=(kind:God)=>({
  mirror:say('An echo repeats your strikes.','镜像会复现你的攻击。'),
  architect:say('R raises two towers and mends nearby walls.','按 R 升起两座哨塔，修复附近的城墙。'),
  storm:say('E sends lightning through enemy ranks.','按 E 冲锋，释放连锁闪电。'),
  sorcerer:say('Space leaves a double that fights for you.','按空格闪避，留下协助战斗的分身。'),
  overlord:say('R calls down stars on enemy armies.','按 R 召唤群星陨落，轰击敌阵。')
})[kind]
