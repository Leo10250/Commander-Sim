import type { Basin } from './basin'
import type { FrontierTown } from './frontier'
import { STEP, dist2, type Fighter } from './model'
import { fieldHealth, healAmount, maxHealth } from './vitals'

// Apply the opening multiplier before the weapon's level and skill bonuses.
// Scripted trials keep their original promotion curves.
export const adventurePower = 0.55
const power = [0.55, 0.8, 1, 1.25]
const threat = [1.9, 1.6, 1.3, 1]
export const roadPower = (mastery: number) => power[mastery]
export const roadThreat = (mastery: number) => threat[mastery]

export const REFUGE_RADIUS = 200

// Use the same destination for the recovery hint and actual healing. The
// families can still make it to Ashwick after losing their guards.
export function nearestRefuge(b: Basin, h: Fighter) {
  const j = b.journey!, frontier = b.frontier!
  const guests = (j.escort || frontier.view.rescue?.phase === 'missed') && j.heart.mira.arrived !== undefined
  let nearest: FrontierTown | undefined
  for (const t of frontier.towns) {
    if (b.realms && !b.realms.held(t)) continue
    if (t.owner !== 0 && !(guests && t.site === 0)) continue
    if (t.danger || t.orcs || t.owner === 1 || j.unliving.occupied(t)) continue
    if (!nearest || dist2(h, t) < dist2(h, nearest)) nearest = t
  }
  return nearest
}

export function recoverOnRoad(b: Basin, h: Fighter) {
  const j = b.journey!, town = nearestRefuge(b, h)
  const sheltered = (town && dist2(h, town) <= REFUGE_RADIUS ** 2) ||
    (j.founded && dist2(h, j.home) <= REFUGE_RADIUS ** 2 && b.safe(j.home, 0))
  const cap = sheltered ? maxHealth(h) : fieldHealth(h)
  if (h.hp < cap) h.hp = Math.min(cap, h.hp + healAmount(h, sheltered ? 60 : 10) * STEP)
}
