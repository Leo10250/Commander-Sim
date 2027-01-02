import type { Fighter } from '../game/model'
import { bladeBonus, weapons, type Blade, type Find } from '../game/treasures'
import { say } from '../i18n'

// The action to try is as important as the name of the find.
const items: Record<Find, [string,string,string,string]> = {
  vein:['Goldwake','金脉裂镐','Crack open a line of stunning amber spires. Hold to launch enemies.','劈出琥珀尖峰，击晕路径上的敌人。蓄力击飞。'],
  mooncap:['Mooncap','月荧菇衣','Dodge to sow glowcaps. Their bloom stuns enemies and heals allies.','闪避种下荧菇。盛放时击晕敌人，治愈友军。'],
  magpie:['King’s Magpie','寻宝喜鹊','Points to unopened caches. Its killing blows earn 3 civilization points.','指向未开启的宝箱。灵宠击杀获得 3 文明点。'],
  sunfall:['Sunfall','落日巨剑','Slash to send a piercing wave of sunlight. Hold for a wider beam.','挥剑放出贯穿敌阵的日光。蓄力扩大光刃。'],
  conduit:['Stormcaller','引雷三叉戟','Thrust to chain lightning through four enemies. Hold for seven.','突刺引雷，连锁攻击 4 敌。蓄力可连击 7 敌。'],
  glacier:['Winterglass','冰川长弓','Fire three freezing arrows in a fan. Hold for five.','扇射 3 支冰箭使敌人僵直。蓄力射出 5 支。'],
  caldera:['Cratermaker','熔火重锤','Every swing erupts underfoot. A heavy hit launches a crowd.','重锤引发熔岩喷发。蓄力击飞周围敌人。'],
  harvest:['Red Harvest','绯红月镰','Reap in a full circle. Each enemy struck restores 12 HP, up to 60.','环身收割。每击中一敌恢复 12 生命，最多 60。'],
  vortex:['Twin Tides','漩涡双斧','Swing to drag enemies into the next cut. Hold to pull from farther away.','挥斧将敌人卷到身前。蓄力扩大牵引范围。'],
  phoenix:['Phoenix Plate','不死鸟战甲','A fatal blow releases a firestorm. Return with 240 HP once per minute.','致命一击时浴火重生，恢复 240 生命。每分钟一次。'],
  thorn:['Briar Crown','荆棘魔铠','When hit, erupt in thorns that knock attackers back.','受击时爆发荆棘，击退并刺伤周围敌人。'],
  ghost:['Nightveil','幽影斗篷','Dash with Space to strike and stun foes where you land.','空格闪避，落地时释放影袭，震晕周围敌人。'],
  tide:['Leviathan','深海重铠','Bash with Q to send a tidal wave through the crowd.','Q 盾击掀起巨浪，震晕并推开四周敌人。'],
  gale:['Skyguard','天翼羽衣','Rush with E to unfurl golden wings. Invulnerable for 1.6 seconds.','E 突进展开金翼，获得 1.6 秒无敌。'],
  grove:['Greenwarden','森灵圣衣','A living canopy heals you and nearby soldiers every 2.5 seconds.','每 2.5 秒唤醒树灵，治疗自己与附近士兵。'],
  wasp:['Clockwork Wasp','发条黄蜂','Rapidly shoots the closest enemy.','连续发射尾针，追击最近的敌人。'],
  fox:['Cinder Fox','余烬灵狐','Sets off a fireburst inside the nearest enemy group.','在最近的敌人脚下点燃一团爆炎。'],
  bat:['Ruby Bat','血月蝙蝠','Drinks enemy blood to restore 23 HP per bite.','吸取敌人的鲜血，每次为你恢复 23 生命。'],
  moth:['Jade Moth','流萤玉蛾','Strikes restore stamina and shorten your dash cooldown.','玉蛾命中时恢复体力，加快闪避冷却。'],
  wisp:['Frost Wisp','寒光精灵','Fires an ice bolt that interrupts enemies.','发射冰弹，打断敌人的进攻。'],
  drumling:['Marching Chick','战鼓小鸡','In battle, beats a rally and charges your horn every 5 seconds.','战斗中每 5 秒击鼓激励你，并补充号角。'],
}
export const itemName=(id:Find)=>say(items[id][0],items[id][1])

const road: Partial<Record<Find,[string,string]>> = {
  vein:['Split the ground in a line. Hold to stun and launch foes.','劈地升起一排尖峰。蓄力击晕并击飞敌人。'],
  conduit:['Chain lightning through two foes. Hold for four.','引雷连击 2 敌。蓄力可连击 4 敌。'],
  glacier:['Fire a freezing arrow. Hold for a fan of three.','射出冰箭。蓄力扇射 3 支。'],
  harvest:['Reap in a circle. Hold to heal 1% per foe, up to 3%.','环身收割。蓄力每击中一敌恢复 1% 生命，最多 3%。'],
  mooncap:['Dash to plant a glowcap once every 3s. Its bloom stuns foes and heals allies.','闪避种下荧菇，每 3 秒一次。盛放时击晕敌人，治愈友军。'],
  ghost:['Dash to stun and strike nearby foes once every 3s.','闪避时震晕并伤害周围敌人，每 3 秒一次。'],
  phoenix:['Survive a fatal blow with 25% HP and a firestorm once per minute.','致命一击时浴火重生，恢复 25% 生命。每分钟一次。'],
  thorn:['Taking damage knocks nearby foes back with thorns once every 1.5s.','受击时爆发荆棘，击退并刺伤周围敌人，每 1.5 秒一次。'],
  gale:['Rush with E to spread your wings and gain 0.8s of invulnerability.','E 突进展开金翼，获得 0.8 秒无敌。'],
  grove:['Every 2.5s restore 2% of your HP and heal nearby soldiers.','每 2.5 秒为自己恢复 2% 生命并治疗附近士兵。'],
  bat:['Each bite restores 1% of your maximum HP.','每次吸血为你恢复 1% 生命。'],
  moth:['Hits restore 10 stamina and shorten your dash cooldown by 0.3s.','玉蛾命中时恢复 10 体力，闪避冷却缩短 0.3 秒。'],
}
export function description(id:Find,h:Fighter) {
  const usual=say(items[id][2],items[id][3])
  if(h.growth===undefined)return usual
  const copy=road[id]
  const effect=copy?say(...copy):usual
  if(!(id in weapons))return effect
  const tap=bladeBonus(id as Blade,false,true,h.growth), hold=bladeBonus(id as Blade,true,true,h.growth)
  return effect+say(` Tap +${tap} magic · Hold +${hold}`,` 法伤 轻击 +${tap} · 蓄力 +${hold}`)
}
