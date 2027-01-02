import type { Infantry } from './army'
import type { Basin } from './basin'
import { enemyHeroes, enemyKingdom, enemyTroops, rivalBuilding } from './kingdomCombat'
import { TYPES, type TeamView } from './content'
import {
  bounds,
  CAMPS,
  CAMP_RADIUS,
  SIDES,
  clamp,
  dist2,
  facing,
  foe,
  type Fighter,
  type Unit,
  type Vec,
} from './model'
import { canRallyStrike, hitLimit, SKILLS } from './skillRules'
import { buildingRadius, hasCamp } from './map'
import { attackShape, inShape, segment } from './weapons'

/** Only an actual hostile contact can call this. The interval is half-open
 * so a light released right at the deadline is a normal attack. */
export function primeRiposte(h: Fighter, t: TeamView, tick: number) {
  if (h.hp > 0 && !h.back && h.slot === -1 && t.mastery >= 1) t.riposte = tick + SKILLS.riposteTime * 60
}

export function readyJ(h: Fighter, t: TeamView, tick: number) {
  if (h.back || h.slot !== -1 || h.hp <= 0) return 0
  const riposte = t.mastery >= 1 && (t.riposte ?? 0) > tick
  const rally = canRallyStrike(t) && (t.rallyStrike ?? 0) > tick
  return riposte ? (rally ? 3 : 1) : rally ? 2 : 0
}

export function expireJ(t: TeamView, tick: number) {
  if (t.riposte !== undefined && tick >= t.riposte) t.riposte = undefined
  if (t.rallyStrike !== undefined && tick >= t.rallyStrike) t.rallyStrike = undefined
}

export const frontShield = (u: Infantry, from: Vec, at: Vec & { dir: number } = u) =>
  u.kind === 'shield' && Math.cos(facing(at, from) - at.dir) > 0.05

export function ordinary(u: Infantry, from: Fighter) {
  const k = TYPES[u.kind]
  return !k.major && !k.air && !frontShield(u, from)
}

// Extra displacement follows the swing, even for a grazing hit. Check each
// intermediate position so a wall or a river bank cannot be skipped.
export function pushBack(b: Basin, u: Infantry, dir: number) {
  const edge = bounds(false)
  const dx = Math.cos(dir),
    dy = Math.sin(dir)
  const steps = Math.ceil(SKILLS.ripostePush / 4)
  const distance = SKILLS.ripostePush / steps
  let moved = false
  for (let i = 0; i < steps; i++) {
    const next = {
      x: clamp(u.x + dx * distance, edge.x, edge.right),
      y: clamp(u.y + dy * distance, edge.y, edge.bottom),
    }
    if (b.navigation.cuts(u, next, u.side)) break
    b.constrain(next, u.side)
    if (
      SIDES.some(s => hasCamp(b, s) && dist2(next, CAMPS[s]) < (CAMP_RADIUS + 4) ** 2 &&
        dist2(next, CAMPS[s]) < dist2(u, CAMPS[s])) ||
      (next.x - u.x) * dx + (next.y - u.y) * dy < 0.01 ||
      Math.hypot(next.x - u.x, next.y - u.y) > distance + 0.01
    )
      break
    u.x = next.x
    u.y = next.y
    moved = true
  }
  return moved
}

/** Only the potential extra target uses the larger shape. The base strike,
 * its siege contacts, damage and cap have already been selected separately. */
export function rallyShape(h: Fighter) {
  const spec = attackShape(h, 'light')
  if (h.weapon === 'spear') spec.reach *= SKILLS.rallyScale
  else if (!spec.lane) spec.arc *= SKILLS.rallyScale
  return spec
}

export function clearContact(b: Basin, h: Fighter, victim: Infantry) {
  const enemy = foe(h.side)
  const rival = enemyKingdom(b, h)
  if (
    SIDES.some(s => hasCamp(b, s) && (dist2(victim, CAMPS[s]) <= CAMP_RADIUS ** 2 ||
      segment(CAMPS[s], h, victim, CAMP_RADIUS))) ||
    enemyHeroes(b, h).some(commander => commander.hp && segment(commander, h, victim, 14)) ||
    b.fight.blocked(h, victim, h.side)
  )
    return false
  for (const p of b.buildings)
    if (p.hp && (p.owner === enemy || rivalBuilding(b, p, rival)) &&
        p.span === undefined && segment(p, h, victim, buildingRadius(p.kind)))
      return false
  for (const u of enemyTroops(b, h))
    if (
      u !== victim &&
      u.hp &&
      !TYPES[u.kind].air &&
      (TYPES[u.kind].major || frontShield(u, h)) &&
      segment(u, h, victim, TYPES[u.kind].major ? 17 : 12)
    )
      return false
  return true
}

/** Select before applying displacement. A bow gets only the very next
 * contact in its existing ordered lane, never a search beyond a blocker. */
export function rallyTarget(
  b: Basin,
  h: Fighter,
  shape: ReturnType<typeof rallyShape>,
  direct: readonly Vec[],
  next?: Infantry,
) {
  if (shape.lane) return next && ordinary(next, h) && clearContact(b, h, next) ? next : undefined
  let chosen: Infantry | undefined
  let nearest = Infinity
  for (const u of enemyTroops(b, h)) {
    if (!u.hp || direct.includes(u) || !ordinary(u, h)) continue
    const d = dist2(h, u)
    if (d >= nearest || !inShape(h, h.dir, u, shape, 4) || !clearContact(b, h, u)) continue
    chosen = u
    nearest = d
  }
  return chosen
}

/** A local suggestion based on visible formations, not a second hit test.
 * A shield, a building or a movement during windup can still deny the hit.
 * It never changes aim or sends a command. */
export function rallyWindow(h: Fighter, units: readonly Pick<Unit, 'hp' | 'x' | 'y' | 'kind' | 'dir'>[]) {
  if (!h.hp || h.back || h.slot !== -1 || h.act === 'heavy' || h.act === 'windup') return false
  const spec = attackShape(h, 'light'),
    reach = rallyShape(h),
    limit = hitLimit(h, 'light')
  let direct = 0,
    reserve = false
  for (const u of units) {
    if (
      !u.hp ||
      !u.kind ||
      dist2(h, u) > (reach.reach + 4) ** 2 ||
      TYPES[u.kind].major ||
      TYPES[u.kind].air ||
      (u.kind === 'shield' && Math.cos(facing(u, h) - u.dir) > 0.05)
    )
      continue
    if (inShape(h, h.dir, u, spec, 4)) direct++
    else if (inShape(h, h.dir, u, reach, 4)) reserve = true
    if (direct > limit || (direct > 0 && reserve)) return true
  }
  return false
}
