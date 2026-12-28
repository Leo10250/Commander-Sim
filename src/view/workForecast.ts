import { BUILDER_RATE, TYPES, type Building, type Structure } from '../game/content'
import { hasAlarm } from '../game/kingdom'
import { buildingRadius, buildTime, waypoint } from '../game/map'
import { CAMPS, dist2, type Frame, type Side, type Unit, type Vec } from '../game/model'
import { t } from '../i18n'
import { join, say } from './insight'

// Before dispatch, estimate the quickest likely crew, using the same
// distance + job-time tradeoff as Construction.work. Private base speed,
// collisions and later reassignment can change this. Never use an estimate
// to decide legality. After dispatch always measure the assigned soldier.
const travel = (u: Unit, target: Vec, reach: number, freeze: boolean) => {
  const crossing = waypoint(u, target, freeze)
  const distance = Math.sqrt(dist2(u, crossing)) + Math.sqrt(dist2(crossing, target))
  const speed = 74 * (u.kind ? TYPES[u.kind].speed : 1)
  return Math.max(0, distance - reach) / speed
}

export function forecast(
  f: Frame,
  s: Side,
  point: Vec,
  kind: Building,
  project?: Structure,
  replacing?: Structure,
) {
  const v = f.basin!,
    team = v.teams[s],
    units = f.armies[s]
  const post = 'kind' in point && 'worker' in point ? (point as Structure) : undefined
  const home = post ? post.site === -1 : 'target' in point && point.target === -1
  const alarm = home && hasAlarm(team, f.tick)
  const reach = buildingRadius(project?.kind ?? post?.kind ?? kind) + 30
  const base = buildTime(kind)
  const progress = project ? (project.work ?? project.progress) : (post?.work ?? 0)
  let worker = project && units[project.worker]?.hp ? units[project.worker] : undefined
  if (!project && (team.available || replacing)) {
    let best = Infinity
    for (let i = 0; i < units.length; i++) {
      const u = units[i]
      const lend = u.guard && home && !alarm && !v.buildings.some(p => p.owner === s && p.worker === i && p !== replacing)
      if (
        !u.hp ||
        !u.kind ||
        u.recovering ||
        u.group ||
        (u.busy && !lend && replacing?.worker !== i) ||
        (alarm && (u.guard || dist2(u, CAMPS[s]) > 630 ** 2)) ||
        f.heroes[s].slot === i ||
        i === team.assetSlot ||
        i === team.crew
      )
        continue
      const spec = TYPES[u.kind]
      if (spec.air || spec.major || (!lend && team.pin && spec.job === 'support')) continue
      const estimate =
        Math.sqrt(dist2(u, point)) / (74 * spec.speed) + base / (u.kind === 'builder' ? BUILDER_RATE : 1)
      if (estimate < best) {
        worker = u
        best = estimate
      }
    }
  }
  const trip = worker && Math.ceil(travel(worker, point, reach, v.freeze))
  const skilled = worker?.kind === 'builder'
  const work = Math.ceil(((1 - progress) * base) / (skilled ? BUILDER_RATE : 1))
  const travelLabel =
    trip === undefined
      ? say('Travel pending', '等候出发')
      : trip
        ? say('Travel ~', '路程约 ') + trip + t('sec')
        : project?.stalled
          ? say('Interrupted', '受阻')
          : project
            ? say('On site', '已抵达')
            : say('Nearby', '附近')
  return join(
    skilled ? say('1 builder', '1 工兵') : worker ? say('1 crew', '1 人') : say('Need 1', '需 1 人'),
    travelLabel,
    say('Work ', '施工 ') + work + t('sec'),
    say('No charge', '免费'),
  )
}
