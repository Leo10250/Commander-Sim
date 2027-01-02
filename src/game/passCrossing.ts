import { clamp, type Vec } from './model'
import { PASS_HEIGHT, PASS_WIDTH, RIVER } from './passRegion'

const west = RIVER.x - RIVER.half
const east = RIVER.x + RIVER.half
const bank = (x: number) => x <= west ? -1 : x >= east ? 1 : 0
const channel = (y: number) => Math.abs(y - RIVER.ford) < Math.abs(y - RIVER.bridge)
  ? RIVER.ford : RIVER.bridge
const width = (lane: number) => lane === RIVER.bridge ? RIVER.width : RIVER.ice

// The same banks contain the hero (including during a dash), the defense,
// crowded ranks being pushed apart and formation slots near the river.
export function bound(u: Vec) {
  u.x = clamp(u.x, 120, PASS_WIDTH - 120)
  u.y = clamp(u.y, 120, PASS_HEIGHT - 120)
  if (bank(u.x)) return
  const lane = channel(u.y), radius = width(lane)
  const dy = Math.abs(u.y - lane) - radius
  if (dy <= 0) return
  const edge = u.x < RIVER.x ? west : east
  if (Math.abs(u.x - edge) < dy) u.x = edge
  else u.y = clamp(u.y, lane - radius, lane + radius)
}

// Pick a channel while approaching the bank. Commit to it once on the
// crossing. Otherwise a hero turning south on the far bank can strand
// the rear ranks in the middle of a ford.
export function waypoint(u: Vec, goal: Vec): Vec {
  const a = bank(u.x), b = bank(goal.x)
  if (a && a === b) return goal
  const lane = channel(!a ? u.y : !b ? goal.y : (u.y + goal.y) / 2)
  const r = width(lane) - 12
  if (a && Math.abs(u.y - lane) > r + 6) {
    return { x: a < 0 ? west - 8 : east + 8, y: clamp(goal.y, lane - r, lane + r) }
  }
  if (!b && channel(goal.y) === lane) return goal
  const exit = b || (goal.x < RIVER.x ? -1 : 1)
  return { x: exit < 0 ? west - 6 : east + 6, y: clamp(goal.y, lane - r, lane + r) }
}
