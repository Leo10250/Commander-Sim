import type { BasinView, Structure } from './content'
import { CAMPS, dist2, type Side, type Vec } from './model'
import { edgeOf, flatDistance, inside, layout, portal, sideOf } from './rampart'

// Pick the same face on the worker and on the HUD. Even the midpoint of
// the longest eligible section lies inside the commander's own sight.
export function breachTarget(v: BasinView, s: Side, h: Vec) {
  let target: Structure | undefined, best = Infinity
  for (const p of v.buildings) {
    if (p.owner === s || p.vacant || p.span === undefined || p.progress < 1 || dist2(h, p) > 350 ** 2) continue
    const face = edgeOf(p)
    if (!face) continue
    const d = flatDistance(face, h)
    if (d > 245 ** 2 || sideOf(face, h) > 0 && (p.hp > 0 || d > 90 ** 2)) continue
    if (p.hp && inside(layout(p.site, p.owner)!, h)) continue
    // A clear opening wins. Otherwise prefer a reachable gate and avoid
    // switching every time the commander dodges along a damaged wall.
    const score = !p.hp ? d - 245 ** 2 : (Math.sqrt(d) + 58) * (p.kind === 'gate' ? .48 : 1) * (.35 + .65 * p.hp / p.max)
    if (score < best) {
      best = score
      target = p
    }
  }
  return target
}

export function breachGoal(v: BasinView, s: Side, p: Structure) {
  const edge = edgeOf(p)!
  if (p.hp) return portal(edge, -1, 22)
  if (p.site >= 0) return v.sites[p.site]
  // North and south gates are beyond sight of the camp. Send the column
  // through the opening, then let ordinary sight identify the objective.
  return v.teams[s].sightedAt === undefined ? portal(edge, 1, 315) : CAMPS[p.owner]
}
