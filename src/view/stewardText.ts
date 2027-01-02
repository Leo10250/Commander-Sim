import type { Companion } from '../game/fellowship'
import type { Frame, Side } from '../game/model'
import type { StewardView } from '../game/stewards'
import type { TownMemory } from '../game/townMemory'
import { say } from '../i18n'
import { companyFigure } from './basinArt'
import { townName } from './frontierText'
import { duration } from './memoryText'

type Gift = StewardView['gift']

export function captainFigure(gift: Gift, seat?:Side) {
  return companyFigure(gift === 'oath' ? 'knight' : gift === 'volley' ? 'horseBow' : 'mage',seat)
}

export function hallName(gift: Gift) {
  if (gift === 'oath') return say('Healing Lodge', '疗愈所')
  if (gift === 'volley') return say('Archery Yard', '弓术场')
  return say('Storm Study', '风暴学堂')
}

export function hallPurpose(gift: Gift) {
  if (gift === 'oath') return say('Heals wounded allies near the town.', '治疗城镇附近的伤员。')
  if (gift === 'volley') return say('Fires arrows at attackers.', '向来犯敌军齐射箭矢。')
  return say('Strikes attackers with lightning.', '以闪电击退来犯敌军。')
}

export function hallTraining(gift: Gift) {
  if (gift === 'oath') return say('Train healers', '训练医师')
  if (gift === 'volley') return say('Train archers', '训练弓手')
  return say('Train mages', '训练法师')
}

export function captainStatus(site: StewardView) {
  switch (site.state) {
    case 'travel': return say('On the way to town', '正前往城镇')
    case 'defending': return say('Defending the town', '正在守城')
    case 'wounded': return say('Recovering from wounds', '正在养伤')
    case 'away': return say('Away with the army', '随军出征')
    case 'vacant': return site.line?.inherited!==undefined?
      say(site.line.heir.name+' runs the '+hallName(site.gift),site.line.heir.name+'管理'+hallName(site.gift)):
      site.line?say('Lessons paused · ','暂停授课 · ')+site.line.heir.name:say('No captain', '队长空缺')
    case 'lost': return say('Town lost', '城镇失守')
    case 'working': return site.line ? (site.line.inherited!==undefined?
      say('Trained ','已培养')+site.line.heir.name:say('Teaching ','教导')+site.line.heir.name):
      site.stage === 3 ? (site.slow ? hallName(site.gift)+say(' expanded','已扩建') : say('Town expanded', '城镇已扩建')) :
      site.stage === 2 ? (site.slow ? say('Expanding ','正在扩建')+hallName(site.gift) : say('Expanding the town', '正在扩建城镇')) :
      site.stage === 1 ? say('Preparing to train recruits', '正在准备训练新兵') :
      say('Building ', '正在建造') + hallName(site.gift)
  }
}

export function captainResults(site: StewardView) {
  return [
    site.residents && '+' + site.residents + say(' residents', ' 居民'),
    site.prosperity && '+' + site.prosperity + say(' prosperity', ' 繁荣度'),
    site.trained && site.trained + say(' trained', ' 人受训'),
    site.healed && site.healed + say(' HP healed', ' 生命已恢复'),
    site.damage && Math.round(site.damage) + say(' damage dealt', ' 伤害'),
    site.defenses && site.defenses + say(site.defenses === 1 ? ' defense won' : ' defenses won', ' 次守城胜利'),
  ].filter(Boolean).join(' · ')
}

export function captainTask(site: StewardView, memory?:TownMemory) {
  const local=memory?.town===site.town && site.gift==='oath'?memory:undefined
  if(local?.successor && site.state!=='defending' && site.state!=='lost')
    return say(local.successor+' runs the lodge',local.successor+'管理疗愈所')
  const status=local && site.state==='working' && site.stage>0 ?
    local.apprentice?say('Teaching ','教导')+local.apprentice:say('Preparing lessons','准备授课'):
    captainStatus(site)
  return status + (site.state === 'working' && site.stage < 3 ?
    ' · ' + (site.slow?duration(site.seconds):Math.ceil(site.seconds)+say('s', '秒')) : '')
}

export type Candidate = {
  companion: Companion
  serving: boolean
  origin?: string
  blocked?: string
  role: string
  action: string
}

// The appointment rules and copy should be the same from either the town
// desk or the Army panel. A captain remains recallable while recovering.
export function candidates(f: Frame, town: number): Candidate[] {
  const b = f.basin!, j = b.journey!, posts = j.banners?.posts ?? []
  const choices = (b.frontier!.fellowship ?? []).map(companion => {
    const { index, name, gift } = companion
    const unit = f.armies[0][index], post = posts.find(p => p.captainSlot === index)
    const serving = post?.town === town
    const origin = post && !serving ? townName(b.frontier!.towns[post.town]) : undefined
    const role = gift === 'oath' ? say('Healing ward', '治疗守护') :
      gift === 'volley' ? say('Arrow volley', '箭雨') : say('Chain lightning', '连锁闪电')
    // Unit.busy also includes everyone stationed at a town. Only a squad
    // or a separate duty from Banners.unavailable prevents a transfer.
    const blocked = serving ? undefined :
      companion.down || !unit?.hp || unit.recovering ? say('Wounded', '受伤') :
      unit.group || j.unavailable?.includes(index) ? say('On another order', '另有任务') : undefined
    const action = serving ? say('Recall ' + name + ' to party', '召回' + name + '入队') :
      origin ? say('Transfer ' + name, '调任' + name) : say('Appoint ' + name, '任命' + name)
    return { companion, serving, origin, blocked, action, role }
  })
  // Inspect the incumbent first, then available party members.
  const priority = (p: Candidate) => p.serving ? 0 : p.blocked ? 3 : p.origin ? 2 : 1
  return choices.sort((a,b) => priority(a) - priority(b))
}
