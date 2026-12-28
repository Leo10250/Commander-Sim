import type { Assignment, Destination, Share } from './game/content'
import { onField, type MissionPreview, type TacticalPreview } from './game/mission'
import { CAMPS, FIELD, clamp, dist2, type Frame, type Side, type Vec } from './game/model'
import { TYPES } from './game/content'
import { center, picks, rosterDistance } from './game/selection'
import { CELL, COLS, ROWS, sight, visibility } from './game/vision'

// Recommend an uncharted area a short march away. Only our own location,
// existing destinations and the fog grid contribute to this choice.
export function frontier(f: Frame, s: Side): Vec {
  const mask = sight(f, s), h = f.heroes[s]
  const start = h.hp ? h : CAMPS[s]
  const squads = f.basin!.teams[s].squads
  let best = Infinity, target: Vec = CAMPS[s]
  for (let row = 1; row < ROWS - 1; row++) {
    for (let col = 1; col < COLS - 1; col++) {
      if (mask[row * COLS + col]) continue
      const x = (col + .5) * CELL, y = (row + .5) * CELL
      const p = { x, y }
      const travel = Math.hypot(x - start.x, y - start.y)
      const inward = Math.hypot(x - FIELD.width / 2, y - FIELD.height / 2)
      const cost = Math.abs(travel - 1120) + inward * .21
      if (cost >= best) continue
      const crowd = squads.reduce((d, q) => q ? d + clamp(1100 - Math.sqrt(dist2(p, q)), 0, 1100) : d, 0)
      if (cost + crowd < best) {
        target = p
        best = cost + crowd
      }
    }
  }
  return target
}

// No destination(), route or posture lookup for a blind click. Even a
// close click must not snap to a monster, a building, or the opposing base.
export function scoutPreview(f: Frame, s: Side, at: Vec, slot?: number): MissionPreview {
  const team = f.basin!.teams[s], point = onField(at)
  const free = team.squads.indexOf(null)
  const id = slot ?? (free < 0 ? 1 : free + 1)
  const goal: Destination = { ...point, mission: 'guard', site: -1, post: -1 }
  const units = picks(f.armies[s], team, goal, 10, undefined, rosterDistance)
  const origin = center(units, f.heroes[s])
  const order: Assignment = { ...point, scout: true, slot: id, share: 10, op: 'create' }
  return {
    id, goal, units, origin, corner: point, size: 10, route: 'land',
    ground: units.filter(u => u.kind && !TYPES[u.kind].air).length,
    needed: 0, existing: false, order, op: order.op,
    remaining: Math.max(0, f.count[s] - team.squads.reduce((n, q) => n + (q?.left ?? 0), 0) - units.length),
    blocked: team.squads[id - 1] ? 'slot' : !units.length ? 'empty' : undefined,
  }
}

export function hiddenGoal(f: Frame, s: Side, p: TacticalPreview) {
  return p.goal.mission !== 'return' && (
    !visibility(f, s, p.goal) ||
    (p.goal.post >= 0 && visibility(f, s, f.basin!.buildings[p.goal.post]) !== 2)
  )
}

// Revisit a previously charted settlement without disclosing its current
// owner or defenders. The host verifies the last known ownership before sending.
export function revisit(f: Frame, s: Side, p: MissionPreview, share: Share) {
  if (p.goal.site < 0 || visibility(f, s, p.goal) !== 1 || p.existing) return p
  p.goal = { ...p.goal, mission: 'capture' }
  p.order = { ...onField(p.goal), slot: p.id, share, op: 'create', review: p.order.review }
  return p
}
