import type { Basin } from './basin'
import type { FrontierTown } from './frontier'
import { HERO_HP, STEP, dist2, type Fighter } from './model'

// The player grows into the commander's fighting strength. Keep the timing
// of a familiar weapon (and the rival's strength) constant through promotions.
const power = [0.55, 0.8, 1, 1.25]
const threat = [1.9, 1.6, 1.3, 1]
export const roadPower = (mastery: number) => power[mastery]
export const roadThreat = (mastery: number) => threat[mastery]

export const FIELD_HEALTH = HERO_HP / 2
export const REFUGE_RADIUS = 200

// Use the same destination for the recovery hint and actual healing. The
// families can still make it to Ashwick after losing their guards.
export function nearestRefuge(b: Basin, h: Fighter) {
  const j = b.journey!, frontier = b.frontier!
  const guests = (j.escort || frontier.view.rescue?.phase === 'missed') && j.heart.mira.arrived !== undefined
  let nearest: FrontierTown | undefined
  for (const t of frontier.towns) {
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
  if (sheltered) h.hp = Math.min(HERO_HP, h.hp + 60 * STEP)
  else if (h.hp < FIELD_HEALTH) h.hp = Math.min(FIELD_HEALTH, h.hp + 10 * STEP)
}
