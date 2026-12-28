import { TYPES, type Dispatch } from '../game/content'
import { FERRY_SITE, landingPost, seats } from '../game/ferry'
import { CROSSINGS, FROST } from '../game/map'
import { type MissionPreview, retreatWarning } from '../game/mission'
import { CAMP_HP, CAMPS, dist2, foe, type Frame, type Side } from '../game/model'
import { type Leg, type PassageReason, type RouteChoice } from '../game/routes'
import { t } from '../i18n'
import { impactText, raidText } from './disruption'
import { aftermathText } from './aftermath'
import { localActivity, objective, ownerText, reward } from './expedition'
import { join, pct, say } from './insight'
import { missionName, missionOutcome, retreatText, squadNews, squadState, squadTarget } from './squadHud'

const sec = (n: number) => Math.ceil(n) + t('sec')
export const eta = (n?: number, r?: [number, number]) =>
  r
    ? Math.floor(r[0]) + '–' + sec(r[1])
    : n === undefined
      ? say('Unknown', '未知')
      : n === 0
        ? say('Now', '已到')
        : '≈' + sec(n)

const reason: Record<PassageReason, [string, string]> = {
  target: ['Ferry serves a different producer', '渡船目标是另一座生产设施'],
  claim: ['Capture Reed Ferry to cross', '占领芦苇渡口后可渡河'],
  contested: ['Secure the contested ferry', '先稳住渡口'],
  busy: ['Ferry in use', '渡船使用中'],
  slots: ['No free squad for crossing', '没有空闲小队渡河'],
  empty: ['No eligible ground troops on this bank', '本岸缺少可登船的地面兵'],
  share: ['Ferry requires the 15% group', '渡船仅供 15% 编队'],
  party: ['Different pier squad · Walk only', '码头小队不同 · 只能步行'],
  capacity: ['Over 20 seats · Walk only', '超过 20 个船位 · 只能步行'],
}
export function blockage(p: MissionPreview) {
  switch (p.blocked) {
    case 'slot':
      return say('All three squads out · Choose one in More', '三队已出发 · 在更多中选队')
    case 'empty':
      return say('No free troops · Check pin and crews', '无空闲士兵 · 查看留守和工人')
    case 'producer':
      return say('Producer offline · Pick another target', '设施停运 · 请重选目标')
    case 'changed':
      return say('Assignment changed · Review again', '任务已变更 · 请重新确认')
    case 'crossing':
      return p.passage?.reason ? say(...reason[p.passage.reason]) : say('Crossing changed', '渡河条件已改变')
    case 'returning':
      return say('Already returning', '正在归队')
    default:
      return ''
  }
}
export function commandName(p: MissionPreview) {
  if (p.order.op === 'reinforce') return say('Reinforce', '增援')
  if (p.order.op === 'recall') return say('Recall', '召回')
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
  if (p.order.op === 'retarget') return say('Redirect squad ', '改派小队 ') + p.id
  const n = p.units.length
  return (
    (p.order.op === 'reinforce'
      ? say('Add ', '增援 ')
      : p.route === 'ferry'
        ? say('Send by ferry ', '派船运送 ')
        : say('Send ', '派出 ')) +
    n +
    say(' troops', ' 人')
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

function crossing(leg: Leg) {
  const path = crossingName(leg)
  return join(
    path,
    leg.risk === 'hostiles' && say('Hostiles on road', '沿途有敌情'),
    leg.detour && say('Detour', '绕行'),
  )
}
function crossingName(leg: Leg) {
  if (leg.risk === 'breach') return say('Breach needed', '需要破门')
  if (leg.risk === 'blocked') return say('Blocked route', '路线不通')
  if (leg.risk === 'thaw') return say('Ice may thaw', '河面将解冻')
  if (leg.crossing === FROST)
    return join(say('Frozen crossing', '冰面捷径'), leg.frostLeft !== undefined && sec(leg.frostLeft))
  if (leg.crossing !== undefined) {
    const names: [string, string][] = [
      ['North ford', '北浅滩'],
      ['Keep bridge', '王堡桥'],
      ['Central bridge', '中央桥'],
      ['Reed bridge', '芦苇桥'],
      ['South ford', '南浅滩'],
    ]
    const name = names[CROSSINGS.indexOf(leg.crossing)]
    if (name) return say(...name)
  }
  return leg.detour ? '' : say('Overland', '陆路')
}
export function compareRoutes(f: Frame, p: MissionPreview, r: RouteChoice) {
  const boat = r.ferry,
    v = f.basin!,
    e = v.event
  const viaBoat = p.route === 'ferry'
  const when = viaBoat ? (boat?.range?.[1] ?? boat?.total) : (r.walk.range?.[1] ?? r.walk.seconds)
  const leg = viaBoat && boat ? (boat.gather.risk ? boat.gather : boat.onward) : r.walk
  const conflict =
    e && !e.active && when !== undefined && e.left <= when
      ? t(e.name) + say(' may arrive first', '可能先抵达')
      : ''
  return {
    walk: join(say('Walk', '步行'), eta(r.walk.seconds, r.walk.range)),
    ferry: boat ? join(t('ferry'), eta(boat.total, boat.range)) : '',
    way: join(crossing(leg), conflict, boat?.recommended === true && say('Ferry is faster', '渡河更快')),
    stages:
      boat && p.passage
        ? join(
            p.passage.pier === 0 ? say('West → East', '西岸 → 东岸') : say('East → West', '东岸 → 西岸'),
            say('Gather ', '集结 ') +
              eta(boat.gather.seconds, boat.gather.range) +
              ' + ' +
              say('board ', '登船 ') +
              sec(boat.board) +
              ' + ' +
              say('walk ', '行军 ') +
              eta(boat.onward.seconds, boat.onward.range),
          )
        : p.passage?.reason
          ? say(...reason[p.passage.reason])
          : '',
    loading: boat
      ? join(
          say('At pier ', '已到码头 ') + boat.waiting,
          say('Need ', '至少 ') + boat.quorum,
          say('55% to start', '55% 开始登船'),
          seats + say(' seats', ' 个船位'),
          say(
            'Late troops walk · Hold ferry or return · Lost target → guard landing',
            '迟到者步行 · 渡口失守则归队 · 目标失效则守对岸',
          ),
        )
      : '',
    risk:
      leg.risk === 'blocked' || (viaBoat && !boat)
        ? say('Route unavailable · Wait or recall', '路线不可用 · 等待或召回')
        : '',
  }
}

export function positionReport(f: Frame, s: Side, p: MissionPreview) {
  const v = f.basin!,
    q = p.goal,
    site = v.sites[q.site],
    b = v.buildings[q.post]
  if (site) {
    const bonus = reward(f, s, q.site)
    return {
      label: join(ownerText(site, s), objective(f, s, q.site), localActivity(f, s, q.site)),
      benefit: join(bonus.benefit, bonus.facts),
      note:
        q.site === FERRY_SITE
          ? say(
              'Use either pier or B · Compare a producer raid below',
              '可在两岸码头或 B 面板登船 · 下方可比较突袭路线',
            )
          : '',
    }
  }
  if (b) {
    const impact = impactText(f, q.post)
    const risk = v.creatures.some((m) => m.hp && m.mark === q.post)
    return {
      label: join(
        t('hp') + ' ' + Math.ceil(b.hp) + '/' + b.max,
        risk && say('Raiders closing', '袭击者接近'),
      ),
      benefit: impact ? join(say('If disabled now', '若现在停用'), impact) : '',
      note: impact
        ? say('Estimate assumes clear routes and current production', '预计路线畅通并维持当前生产')
        : '',
    }
  }
  for (const i of [s, foe(s)])
    if (dist2(q, CAMPS[i]) < 1)
      return {
        label: join(
          t('hp') + ' ' + pct(f.camps[i] / CAMP_HP),
          f.exposed[i] ? say('Exposed', '已暴露') : say('Protected', '受保护'),
        ),
        benefit:
          i === s
            ? say('Hold your camp and recruitment line', '守住主营和征募线')
            : say('Destroy this camp to win', '摧毁这座主营获胜'),
        note: '',
      }
  return { label: '', benefit: missionOutcome(p), note: '' }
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
