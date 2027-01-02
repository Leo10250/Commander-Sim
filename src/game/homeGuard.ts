import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES } from './content'
import { hasAlarm } from './kingdom'
import { CAMPS, dist2, foe, type Side, type Vec } from './model'

/** Home Guard is a posting for real units. It gets no extra slots and
 * consumes none of the commander's three squad orders. */
export const HOME_SHARE = [5, 25, 50] as const
// The outer workshops sit up to 449 units from camp. Cover attackers
// at their doors while staying inside the homeland's sight range.
export const HOME_RADIUS = 510

export function staffHomeGuard(b: Basin, s: Side, explicit = false) {
  if (b.kingsford || b.wandering(s)) return
  if (!s && b.journey?.banners) {
    if (explicit) b.journey.banners.setCampWatch()
    return
  }
  const team = b.teams[s], army = b.units(s), camp = CAMPS[s]
  const hero = b.game.heroes[s]
  let living = Number(hero.hp > 0 && hero.slot >= 0), assigned = 0
  for (const u of army) {
    if (u.hp) living++
    if (!u.guard) continue
    // Borrowing a sentry to build at home never opens a second post.
    if (u.duty && hasAlarm(team, b.game.tick)) b.land.releaseSoldier(u)
    if (!u.hp || u.group || TYPES[u.kind].major ||
        u.slot === team.crew || u.slot === team.assetSlot) u.guard = false
    else assigned++
  }
  const target = Math.min(Math.max(0, living - 1), Math.round(living * HOME_SHARE[team.policy ?? 1] / 100))
  if (assigned === target) return
  const reinforce = assigned < target
  // A loss in the field mustn't draw guards away from an ongoing siege.
  // The commander can still choose to release them by changing policy.
  if (!reinforce && !explicit && hasAlarm(team, b.game.tick)) return
  const candidates = army.filter(u => {
    if (!reinforce) return u.guard && (explicit || (!u.recovering && !u.swing && !u.hurt))
    return !u.guard && !u.duty && u.hp && b.land.available(u, undefined, true)
  })
  // Take nearby recruits first. Reversing a policy releases distant
  // soldiers on their way home before disturbing established defenders.
  // Prefer sentries over nearby scouts or engineers, while still taking a
  // local hunter before pulling an entire expedition across the map.
  const cost = (u: Infantry) => {
    if (u.duty) return -1
    const job = TYPES[u.kind].job
    return dist2(u, camp) + (job === 'raid' || job === 'engineer' ? 250 ** 2 : 0)
  }
  candidates.sort((a, c) => (reinforce ? 1 : -1) * (cost(a) - cost(c)))
  for (const u of candidates.slice(0, Math.abs(target - assigned))) {
    u.guard = reinforce
    u.rotation = undefined
  }
}

/** Raise one local alarm for the whole ring, even when the attack comes
 * from the far side of camp. Don't run out the gates to chase a decoy. */
export function homeAlarm(b: Basin, s: Side, camp:Vec=CAMPS[s], radius=HOME_RADIUS) {
  const enemy = foe(s)
  let distance = radius ** 2, threat: Vec | undefined
  const consider = (v: Vec & { hp: number }) => {
    const d = dist2(v, camp)
    if (!v.hp || d >= distance || !b.survey[s].live(v) || b.navigation.cuts(camp, v, s)) return
    distance = d
    threat = v
  }
  consider(b.game.heroes[enemy])
  b.game.army.nearby(camp, radius, u => {
    if (!TYPES[u.kind].air) consider(u)
  }, enemy)
  for (const v of b.targets.at(camp, radius, b.creatures)) consider(v)
  return threat
}

export function guardPost(u: Infantry, threat?: Vec, camp:Vec=CAMPS[u.side]): Vec {
  if (threat) {
    // Keep archers behind the interception line.
    const reach = TYPES[u.kind].reach
    const gap = Math.max(0, 1 - (reach >= 100 ? reach * .65 : 10) / Math.max(1, Math.sqrt(dist2(camp, threat))))
    return { x: camp.x + (threat.x - camp.x) * gap, y: camp.y + (threat.y - camp.y) * gap }
  }
  // Stable staggered rings. Existing sentries keep their positions as
  // reinforcements arrive, regardless of the commander's facing.
  const angle = u.slot * 2.39996
  const radius = 90 + (u.slot % 3) * 24
  return { x: camp.x + Math.cos(angle) * radius, y: camp.y + Math.sin(angle) * radius }
}
