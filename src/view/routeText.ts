import { seats } from '../game/ferry'
import { atlas, CROSSINGS, FROST } from '../game/atlas'
import type { MissionPreview } from '../game/mission'
import { MID, type Frame } from '../game/model'
import type { Leg, PassageReason, RouteChoice } from '../game/routes'
import { t } from '../i18n'
import { join, say } from './insight'

export const sec = (n: number) => Math.ceil(n) + t('sec')
const eta = (n?: number, r?: [number, number]) =>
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

function crossing(leg: Leg) {
  const path = crossingName(leg)
  return join(
    path,
    leg.risk === 'army' && say('Enemy army on route', '沿途有敌军'),
    leg.risk === 'hostiles' && say('Hostiles on road', '沿途有敌情'),
    leg.detour && say('Detour', '绕行'),
  )
}
function crossingName(leg: Leg) {
  if (leg.risk === 'breach') return say('Breach needed', '需要破门')
  if (leg.risk === 'blocked') return say('Blocked route', '路线不通')
  if (leg.risk === 'thaw') return say('Ice may thaw', '河面将解冻')
  const y = leg.crossing
  if (y !== undefined) {
    if (y === FROST || leg.frostLeft !== undefined)
      return join(y === FROST ? say('Frozen crossing', '冰面捷径') : say('Winterglass ford', '冰川渡口'),
        leg.frostLeft !== undefined && sec(leg.frostLeft))
    // The survey adds timber bridges on either side of the causeway.
    if (y === MID.y) return say('Central bridge', '中央桥')
    if (y === atlas.sites[2]?.y) return say('Keep bridge', '王堡桥')
    if (y === atlas.sites[3]?.y) return say('Reed bridge', '芦苇桥')
    if (y === CROSSINGS[0]) return say('North ford', '北浅滩')
    if (y === CROSSINGS.at(-1)) return say('South ford', '南浅滩')
    return y < MID.y ? say('Upper timber bridge', '上游木桥') : say('Lower timber bridge', '下游木桥')
  }
  return leg.detour ? '' : say('Overland', '陆路')
}
function waterWarning(leg: Leg) {
  if (leg.risk === 'army') return say('Enemy army', '敌军')
  if (leg.risk === 'hostiles') return say('Hostiles', '有敌情')
  return leg.risk || leg.crossing !== undefined ? crossingName(leg) : ''
}
export function waterRoute(gather: Leg, onward: Leg) {
  // Either march can be on foot. Describe the hazard on the correct
  // bank without renaming the selected ferry route "Overland".
  const before = waterWarning(gather),
    after = waterWarning(onward)
  const hazard =
    before && before === after
      ? join(say('Both banks', '两岸'), before)
      : join(
          before && join(say('To pier', '登船前'), before),
          after && join(say('After landing', '登陆后'), after),
        )
  return join(say('By water', '水路'), hazard, (gather.detour || onward.detour) && say('Detour', '绕行'))
}
export function compareRoutes(f: Frame, p: MissionPreview, r: RouteChoice) {
  const boat = r.ferry,
    v = f.basin!,
    e = v.event
  const viaBoat = p.route === 'ferry'
  const when = viaBoat ? (boat?.range?.[1] ?? boat?.total) : (r.walk.range?.[1] ?? r.walk.seconds)
  const closed = viaBoat
    ? !boat || boat.gather.risk === 'blocked' || boat.onward.risk === 'blocked'
    : r.walk.risk === 'blocked'
  const conflict =
    e && !e.active && when !== undefined && e.left <= when
      ? t(e.name) + say(' may arrive first', '可能先抵达')
      : ''
  return {
    walk: join(say('Walk', '步行'), eta(r.walk.seconds, r.walk.range)),
    ferry: boat ? join(t('ferry'), eta(boat.total, boat.range)) : '',
    way: join(
      viaBoat && boat ? waterRoute(boat.gather, boat.onward) : crossing(r.walk),
      conflict,
      boat?.recommended === true &&
        !viaBoat &&
        (r.walk.seconds === undefined
          ? say('Ferry bypass', '可乘船绕行')
          : say('Ferry is faster', '渡河更快')),
    ),
    stages:
      boat && p.passage
        ? join(
            p.passage.pier === 0 ? say('West → East', '西岸 → 东岸') : say('East → West', '东岸 → 西岸'),
            (boat.gather.seconds === 0
              ? say('At pier', '已到码头')
              : say('Gather ', '集结 ') + eta(boat.gather.seconds, boat.gather.range)) +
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
          say('At pier ', '码头已有 ') + boat.waiting + say('', ' 人'),
          say('Need ', '满 ') + boat.quorum + say(' to board (55% min)', ' 人登船（至少 55%）'),
          seats + say(' seats', ' 个船位'),
          say(
            'You stay ashore · Late troops walk · Contested flag → return · Lost target → guard landing',
            '你留在岸上 · 迟到者步行 · 渡口遭争夺时撤回 · 目标失效则守对岸',
          ),
        )
      : '',
    risk: closed ? say('Route unavailable · Wait or recall', '路线不可用 · 等待或召回') : '',
  }
}
