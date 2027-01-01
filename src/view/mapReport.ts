import { TYPES, type Dispatch } from '../game/content'
import { FERRY_SITE, landingPost } from '../game/ferry'
import { hasCamp, PIERS } from '../game/map'
import { type MissionPreview, retreatWarning } from '../game/mission'
import { CAMP_HP, CAMPS, MID, SIDES, dist2, foe, type Frame, type Side, type Vec } from '../game/model'
import { t } from '../i18n'
import { visibility } from '../game/vision'
import { objectiveText } from './objectiveText'
import { stormLink, stormTime } from './stormText'
import { sealAt } from '../game/stormRules'
import { townName } from './frontierText'
import { impactText, raidText } from './disruption'
import { aftermathText } from './aftermath'
import { fieldName, localActivity, objective, ownerText, reward } from './expedition'
import { join, pct, say } from './insight'
import { missionName, retreatText, squadNews, squadState, squadTarget } from './squadHud'
import { sec } from './routeText'

export function commandName(p: MissionPreview) {
  if (p.order.op === 'reinforce') return say('Reinforce', '增援')
  if (p.order.op === 'recall') return say('Recall', '召回')
  if (p.requirement) return say('Rally','集结')
  if (p.goal.site >= 0 && p.goal.mission !== 'guard') return say('Capture', '占领')
  if (
    p.goal.site < 0 &&
    p.goal.post < 0 &&
    p.goal.mission === 'guard' &&
    CAMPS.every((c) => dist2(p.goal, c) > 1)
  )
    return say('March & hold', '行军驻守')
  return missionName(p.goal.mission)
}
export function commitment(p: MissionPreview) {
  if (p.order.op === 'recall') return say('Recall squad ', '召回小队 ') + p.id
  if (p.order.op === 'retarget')
    return p.route === 'ferry'
      ? say('Ferry squad ' + p.id, '小队 ' + p.id + ' 渡河')
      : say('Redirect squad ', '改派小队 ') + p.id
  const n = p.units.length
  if (p.route === 'ferry') return say('Send ' + n + ' by ferry', '派船运送 ' + n + ' 人')
  return (
    (p.order.op === 'reinforce' ? say('Add ', '增援 ') : say('Send ', '派出 ')) +
    n +
    say(n === 1 ? ' troop' : ' troops', ' 人')
  )
}
export function manpower(p: MissionPreview) {
  const n = p.units.length
  const squad =
    p.existing && p.order.op !== 'reinforce'
      ? say(n + ' assigned', '已编 ' + n + ' 人')
      : say(n + ' leaving', '出发 ' + n + ' 人')
  return join(
    squad,
    say(p.remaining + ' at main force', '主力剩 ' + p.remaining + ' 人'),
    p.needed > p.ground
      ? say('Short ' + (p.needed - p.ground) + ' ground', '缺 ' + (p.needed - p.ground) + ' 名地面兵')
      : say(p.ground + ' ground', '地面兵 ' + p.ground),
  )
}

function nearby(f: Frame, p: Vec, s: Side) {
  const v = f.basin!
  let label = '',
    best = Infinity
  for (const [i, a] of v.sites.entries()) {
    if (!visibility(f, s, a)) continue
    const d = dist2(p, a)
    if (d < best) {
      best = d
      label = fieldName(v, i)
    }
  }
  for (const i of SIDES) {
    const a = CAMPS[i]
    if (!hasCamp(v, i) || !visibility(f, s, a)) continue
    const d = dist2(p, a)
    if (d < best) {
      best = d
      label = i === s ? say('Our camp', '我方主营') : say('Enemy camp', '敌方主营')
    }
  }
  const keep = v.frontier?.towns.find(t => t.royalCamp)
  if (keep && visibility(f,s,keep) && dist2(p,keep) < best) {
    best = dist2(p,keep)
    label = townName(keep)
  }
  return label && best < 650 ** 2 ? say('Near ' + label, '靠近' + label) : ''
}

export function eventAdvice(f: Frame, s: Side, point: Vec) {
  const e = f.basin!.event
  if (!e) return ''
  if(e.storm){
    if(!e.storm.length)return stormTime(e)
    const i=sealAt(e,point)
    const roads=e.storm.filter((_,n)=>n!==i).map(r=>stormLink(f,r))
    return join(roads.join(' · '),i<0&&stormTime(e),i<0?say('Click a lightning marker to send ground troops.',
      '点击闪电标记可派地面兵封印。'):roads.length>0&&say('Click the storm above to switch roads.','点上方风暴切换商路。'))
  }
  const moon=f.basin!.journey?.afterlife?.moon
  if(moon)return townName(f.basin!.frontier!.towns[moon.town])+' · '+
    say('Kill the dead or hold the square until dawn.','歼灭亡军，或守住广场直至黎明。')
  const here = e.points.find((p) => dist2(p, point) < 1)
  const p = here ?? e.points[s] ?? e.points[0]
  if (!p) return objectiveText(e)
  const side =
    p.x < MID.x ? say('West bank', '西岸') : p.x > MID.x ? say('East bank', '东岸') : say('River', '河道')
  const road =
    Math.abs(p.y - MID.y) < 200
      ? say('Center', '中路')
      : p.y < MID.y
        ? say('North', '北路')
        : say('South', '南路')
  return join(
    e.points.length > 1 && say('Click again to cycle targets', '再次点击切换目标'),
    side + ' · ' + road,
    nearby(f, p, s),
    objectiveText(e),
  )
}

export function positionReport(f: Frame, s: Side, p: MissionPreview) {
  const v = f.basin!,
    q = p.goal,
    site = v.sites[q.site],
    b = v.buildings[q.post]
  if (site && visibility(f, s, site)) {
    const bonus = reward(f, s, q.site)
    return {
      label: join(
        ownerText(f, s, q.site),
        objective(f, s, q.site),
        localActivity(f, s, q.site),
        site.inside &&
          site.owner === s &&
          say('Ground here ' + site.inside[s], '圈内地面兵 ' + site.inside[s]),
        !!site.inside?.[foe(s)] &&
          say('Enemy ground ' + site.inside[foe(s)], '敌方地面兵 ' + site.inside[foe(s)]),
      ),
      benefit: join(bonus.benefit, bonus.facts),
      note:
        q.site === FERRY_SITE
          ? site.owner === s
            ? say('B · Ferry to guard the landing. Scout enemy production to raid it.', '按 B 选择渡口可派兵驻守对岸。侦察敌方兵源建筑后可突袭。')
            : say('Take the flag to unlock Ferry raid', '占领渡口后可派队渡河突袭')
          : bonus.production,
    }
  }
  if (b && visibility(f, s, b)) {
    const impact = impactText(f, q.post)
    const risk =
      v.creatures.some((m) => m.hp && m.mark === q.post) ||
      v.teams[foe(b.owner)].squads.some(
        (group) =>
          group?.mission === 'raid' &&
          group.post === q.post &&
          group.postSerial === b.serial &&
          dist2(group.center, b) < 590 ** 2,
      )
    return {
      label: join(
        t('hp') + ' ' + Math.ceil(b.hp) + '/' + b.max,
        risk && say('Raiders closing', '袭击者接近'),
        localActivity(f, b.owner, b.site),
      ),
      benefit: impact ? join(say('If disabled now', '若现在停用'), impact) : '',
      note: impact ? say('Based on current production', '按当前产能估算') : '',
    }
  }
  for (const i of [s, foe(s)])
    if (hasCamp(v, i) && visibility(f, s, CAMPS[i]) && dist2(q, CAMPS[i]) < 1)
      return {
        label: join(
          visibility(f, s, CAMPS[i]) === 2 ? join(t('hp') + ' ' + pct(f.camps[i] / CAMP_HP),
            f.exposed[i] ? say('Exposed', '已暴露') : say('Protected', '受保护'),
            localActivity(f, i, -1)) : say('Last seen camp', '已探明主营'),
        ),
        benefit:
          s === i
            ? say('The bastion lets your camp fire volleys in every direction.', '堡垒可让主营向四周齐射。')
            : v.journey?.opening
              ? say('Breach the camp or destroy its bastion to stop volleys. The campaign continues after this camp falls.', '突入主营或摧毁堡垒可阻止齐射。攻破敌国主营后可继续玩。')
              : say('Breach the camp or destroy its bastion to silence volleys. Destroy the camp to win.', '突入主营或摧毁堡垒可阻止齐射，摧毁主营获胜。'),
        note: '',
      }
  if (q.mission === 'return')
    return {
      label: '',
      benefit: say('The squad will follow your fighter back', '小队将返回你的角色身边'),
      note: '',
    }
  const pier = PIERS.findIndex((x) => dist2(x, q) < 90 ** 2)
  return {
    label: nearby(f, q, s),
    benefit:
      pier >= 0
        ? v.sites[FERRY_SITE].owner === s
          ? say('Send to guard here · Choose Ferry raid to board', '派队驻守此处 · 选择渡河突袭可登船')
          : say('Guard this pier · Capture Reed Ferry to sail', '驻守码头 · 占领芦苇渡口后可登船')
        : say('On arrival, hold this position and fight nearby enemies', '抵达后守住此处并迎击附近敌人'),
    note: '',
  }
}
export function assignmentStatus(f: Frame, s: Side, id: number, q: Dispatch) {
  const v = f.basin!,
    team = v.teams[s],
    sailing = team.sailing === id
  if (sailing) {
    const b = landingPost(v, s, q)
    return join(
      team.ferry > 0 ? say('Boarding ', '登船 ') + sec(team.ferry) : say('Gathering at pier', '码头集结'),
      b ? say('Raid ', '突袭 ') + t(b.kind) : say('Guard landing', '驻守对岸'),
    )
  }
  return join(squadState(q.state), squadTarget(f, s, q))
}
export function latestReport(f: Frame, s: Side) {
  const v = f.basin!,
    team = v.teams[s],
    news = team.squadNews
  const low = team.squads.findIndex((q) => q && retreatWarning(q, f.tick))
  if (low >= 0) return join(t('squad') + ' ' + (low + 1), retreatText(team.squads[low]!))
  if (news && f.tick - news.at < 480) return squadNews(f, s, news)
  const last = (side: Side) => {
    const receipt = v.teams[side].raids?.[0]
    return receipt?.ended ?? receipt?.razedAt ?? receipt?.at ?? -1
  }
  const enemy = foe(s),
    i = last(s) >= last(enemy) ? s : enemy
  if ((team.aftermath?.at ?? -1) > last(i)) return aftermathText(f, s)
  return raidText(f, i)
}
export function fighterText(f: Frame, s: Side) {
  const h = f.heroes[s]
  return join(
    h.kind ? t(h.kind) : h.slot < 0 ? say('Commander', '统帅') : say('Soldier', '士兵'),
    h.hp > 0 ? '♥ ' + Math.ceil(h.hp) + (h.kind ? '/' + TYPES[h.kind].hp : '') : '',
    h.back > 0 ? say('Return ', '回归 ') + sec(h.back) : '',
  )
}
