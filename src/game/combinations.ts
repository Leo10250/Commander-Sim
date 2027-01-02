import type { Family } from './content'

// Times in simulation ticks. The UI and the combat worker share the same
// intervals, including for an observer who joins an attack in progress.
export const SIEGE_DELAY = 60
export const ECHO_DELAY = 90
export const CRY_DURATION = 360
export const CRY_RADIUS = 250
export const TOWER_STUN = 0.65

const labels = {
  industry: ['Siege burst', '破城炮击'],
  arcane: ['Echo', '奥术回响'],
  savage: ['War cry', '战吼'],
}
const synergy = {
  industry: ['Bombard troops and buildings after 1s', '1 秒后炮击敌军与建筑'],
  arcane: ['Repeat the first pulse after 1.5s', '1.5 秒后重放首次冲击'],
  savage: ['Speed up nearby troops’ attacks for 6s', '周围友军攻击加速 6 秒'],
}
const towers = {
  industry: ['Wide cannon blasts', '大范围炮击'],
  arcane: ['Stun enemy troops', '魔弹眩晕敌军'],
  savage: ['Rapid volleys', '快速连射'],
}
export const synergyLabel = (family: Family, chinese: boolean) => labels[family][chinese ? 1 : 0]
export const synergyText = (family: Family, chinese: boolean) => synergy[family][chinese ? 1 : 0]
export const towerText = (family: Family, chinese: boolean) => towers[family][chinese ? 1 : 0]
