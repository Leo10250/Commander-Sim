import type { Legend } from '../game/content'
import { say } from './insight'

export function details(id: Legend) {
  switch (id) {
    case 'phoenix':
      return {
        name: say('Phoenix Dynasty', '凤凰王朝'),
        trait: say('Drops firebombs', '凌空投下燃烧弹'),
        power: say('Dawnfire', '破晓之火'),
        short: say('Dawn', '破晓'),
        effect: say(
          'Blast nearby foes. Heal allies and ward off bites for 5s.',
          '轰击身边的敌人，治疗友军，驱散感染并提供 5 秒防护。',
        ),
      }
    case 'storm':
      return {
        name: say('Tempest Armada', '雷霆舰国'),
        trait: say('Chains shots between soldiers', '闪电在敌兵之间跳跃'),
        power: say('Skyfall', '天雷轰顶'),
        short: say('Storm', '天雷'),
        effect: say(
          'Call five lightning strikes on a nearby enemy group.',
          '自动锁定附近敌群，连续降下五道雷击。',
        ),
      }
    case 'grave':
      return {
        name: say('Hollow Crown', '冥冠王国'),
        trait: say('Drains life from soldiers', '吸取敌兵生命'),
        power: say('Soul Harvest', '灵魂收割'),
        short: say('Reap', '收割'),
        effect: say(
          'Drain nearby foes for 4s to heal your commander and troops.',
          '持续 4 秒吸取身边敌人的生命，治疗统帅和友军。',
        ),
      }
    case 'frost':
      return {
        name: say('Winter Court', '凛冬王庭'),
        trait: say('Slows soldiers on hit', '使敌兵减速'),
        power: say('Absolute Zero', '绝对零度'),
        short: say('Freeze', '冰封'),
        effect: say(
          'Damage nearby foes and freeze enemy soldiers for 3s.',
          '重创身边的敌人，冰封敌军士兵 3 秒。',
        ),
      }
  }
}
