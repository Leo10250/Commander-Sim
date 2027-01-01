import type { DeedSource } from '../game/content'
import type { Merchant } from '../game/princes'
import { say } from '../i18n'

export function deedName(source: DeedSource) {
  switch(source) {
    case 'quest': return say('Quest complete','完成任务')
    case 'battle': return say('Four foes defeated','击败 4 名敌人')
    case 'cache': return say('Treasure found','开启宝箱')
    case 'roadRescue': return say('Road rescue','救援旅人')
    case 'tradeRun': return say('Trade route protected','护送商队')
    case 'stronghold': return say('Stronghold cleared','清剿据点')
    case 'hunt': return say('Boss defeated','击败首领')
    case 'defense': return say('Defense won','守城胜利')
    case 'victory': return say('Battle won','赢得战役')
    case 'settlement': return say('Town pledged','城镇效忠')
    case 'kingdom': return say('Kingdom founded','王国成立')
  }
}

export function escortEstimate(q:NonNullable<Merchant['quote']>) {
  const reward = q.deed === undefined ? '+'+q.price+say(' renown · ',' 声望 · ') :
    q.deed ? say('+1 deed · ','+1 功绩 · ') : ''
  return reward + say('Est. +','预计 +') + q.price + say(' civilization',' 文明点')
}
