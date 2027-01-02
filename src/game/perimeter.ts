import type { Basin } from './basin'
import { cityHostiles } from './cityWatch'
import { online } from './map'
import { CAMPS, FIELD, clamp, dist2, foe, type Side, type Vec } from './model'

// The garrison can see the entire firing circle even without a watchfire.
export const CAMP_BOW_RANGE = 470
const FLIGHT = .65

/** The home bastion mans the camp roof. One warned salvo covers any
 * approach. Break the bastion or breach the siege ring to silence it. */
export function campVolley(b: Basin, s: Side) {
  const g = b.game, camp = CAMPS[s], e = foe(s)
  if (!g.camps[s] || g.exposed[s]) return false
  const soldier = g.army.closest(e, camp, CAMP_BOW_RANGE)
  const hero = g.heroes[e]
  const target = soldier ?? (hero.hp && hero.invuln <= 0 && dist2(hero, camp) < CAMP_BOW_RANGE ** 2 ? hero : undefined)
  if (!target || !b.survey[s].live(target)) return false
  if (!b.buildings.some(p => p.owner === s && p.site < 0 &&
    (p.kind === 'bastion' || p.kind === 'fort' || p.kind === 'castle') && online(p))) return false

  // Lead a running soldier using its previous stride. Once the arrows are
  // in flight the landing spot is fixed. A turn or a recall can evade them.
  const aim = 'formation' in target ? {
    x: clamp(target.x + target.vx * FLIGHT, 34, FIELD.width - 34),
    y: clamp(target.y + target.vy * FLIGHT, 34, FIELD.height - 34),
  } : target
  return b.fight.warn('volley', s, camp, aim, 60, FLIGHT, 36)
}

/** Close contact breaks a scouting run even if the sentry is between attacks.
 * A friendly wall keeps a party safe from a patrol on the far side. */
export function intercepted(b: Basin, s: Side, p: Vec) {
  const e = foe(s), h = b.game.heroes[e], radius = 66
  const close = (other: Vec) => dist2(p, other) <= radius ** 2 && !b.blocked(p, other, s)
  if (h.hp && close(h)) return true
  let contact = false
  b.game.army.nearby(p, radius, u => {
    if (!contact && !b.blocked(p, u, s)) contact = true
  }, e)
  return contact || b.targets.at(p, radius, b.creatures).some(m => m.hp && close(m)) || cityHostiles(b,s).some(close)
}
