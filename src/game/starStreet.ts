import type { Basin } from './basin'
import { buildSeconds } from './buildCosts'
import { dist2, TILT, type Vec } from './model'
import type { StarAge } from './starAge'
import { bridge, homes, inside, plot, river, stall } from './streetMap'

// The town art is already foreshortened. Translate feet, never roof tops.
export const streetUnits = 1.9
export function toStreet(v: Vec, p: Vec): Vec {
  return { x: 518 + (p.x - v.x) / streetUnits, y: 334 + (p.y - v.y) * TILT / streetUnits }
}
export function fromStreet(v: Vec, p: Vec): Vec {
  return { x: v.x + (p.x - 518) * streetUnits, y: v.y + (p.y - 334) * streetUnits / TILT }
}

export const towerTicks = buildSeconds.tower * 60
export function guardStreet(b: Basin, v: StarAge) {
  const tick = b.game.tick
  if (v.auto && v.mentorBy) v.towerAt ??= tick
  if (v.towerAt === undefined || tick - v.towerAt < towerTicks) return
  if (v.bolt && tick - v.bolt.tick < 54) return
  const tower = fromStreet(v, plot)
  if (!v.towerReady) {
    v.towerReady = true
    b.game.emit('return', 0, tower)
    for (const side of [-1, 1]) {
      const entry = fromStreet(v, { x: bridge.x + 26 * side, y: bridge.y + 9 * side })
      b.journey!.unliving.spawn('revenant', entry, b.journey!.seat)
    }
  }
  // Single-target shots leave the unrelated crossing sentries alone.
  const target = b.creatures.find(m => m.hp && !m.undead?.ally &&
    (m.kind === 'wolf' || m.undead?.role === 'revenant') && dist2(tower, m) <= 385 ** 2)
  if (target && b.fight.warn('towerShot', 0, tower, target, 46, .3, 55, undefined, undefined, true)) {
    v.bolt = { tick, x: target.x, y: target.y }
  }
}

type Footprint = Vec & { w: number; d: number }
const radius = 5
const deck = bridge.halfWidth - 6
const inDistrict = (p: Vec) => p.x >= 170 && p.x <= 910 && p.y >= 124 && p.y <= 550
const blocks = [69, 86, 125].map(w => [
  { ...homes[0], w }, homes[1], homes[2], { ...stall, w: 35, d: 22 }, plot,
])
const buildings = (v: StarAge) => blocks[v.era === 2 ? 2 : v.coreBy ? 1 : 0]

function skirt(p: Vec, box: Footprint) {
  if (!inside(p.x, p.y, box, radius)) return
  const x = p.x - box.x, y = p.y - box.y + box.d / 2
  const w = box.w + radius, h = box.d / 2 + radius
  if (w - Math.abs(x) < h - Math.abs(y)) p.x = box.x + (x < 0 ? -w : w)
  else p.y = box.y - box.d / 2 + (y < 0 ? -h : h)
}

// Replace the old rock field and straight river here only. The district
// has no perimeter wall. Past its painted edges normal terrain takes over.
export function containStreet(v: StarAge, pos: Vec) {
  const p = toStreet(v, pos)
  if (!inDistrict(p)) return false
  for (const box of buildings(v)) {
    if (box !== plot || v.towerAt !== undefined) skirt(p, box)
  }
  const dy = p.y - bridge.y
  if (Math.abs(dy) > deck && Math.abs(p.x - bridge.x) < 85) {
    const bank = river(p.y)
    if (Math.abs(p.x - bridge.x) <= bridge.halfLength && Math.abs(dy) < bridge.halfWidth + radius)
      p.y = bridge.y + Math.sign(dy) * deck
    else if (p.x > bank.left - radius && p.x < bank.right + radius)
      p.x = p.x < (bank.left + bank.right) / 2 ? bank.left - radius : bank.right + radius
  }
  Object.assign(pos, fromStreet(v, p))
  return true
}

// A follower that aims at the other side of a house needs a corner to
// steer around. The travel goal and any existing field order remain intact.
function corner(a: Vec, b: Vec, box: Footprint): Vec | undefined {
  const left = box.x - box.w - radius, right = box.x + box.w + radius
  const top = box.y - box.d - radius, bottom = box.y + radius
  if (Math.max(a.x,b.x) <= left || Math.min(a.x,b.x) >= right ||
      Math.max(a.y,b.y) <= top || Math.min(a.y,b.y) >= bottom) return
  const dx = b.x - a.x, dy = b.y - a.y
  const enterX = dx ? ((dx > 0 ? left : right) - a.x) / dx : -Infinity
  const enterY = dy ? ((dy > 0 ? top : bottom) - a.y) / dy : -Infinity
  if (enterX > enterY) {
    const y = a.y + dy * enterX
    if (y <= top || y >= bottom) return
    return { x: dx > 0 ? left : right, y: b.y + y < top + bottom ? top - 8 : bottom + 8 }
  }
  const x = a.x + dx * enterY
  if (x <= left || x >= right) return
  return { x: b.x + x < left + right ? left - 8 : right + 8, y: dy > 0 ? top : bottom }
}

export function streetWaypoint(v: StarAge, pos: Vec, goal: Vec): Vec | undefined {
  const p = toStreet(v, pos)
  if (!inDistrict(p)) return
  let to = toStreet(v, goal)
  const side = p.x < bridge.x ? -1 : 1
  if ((to.x - bridge.x) * side < 0 || Math.abs(p.x - bridge.x) < bridge.halfLength && Math.abs(p.y - bridge.y) <= deck) {
    const entering = Math.abs(p.x - bridge.x) > bridge.halfLength + 16 || Math.abs(p.y - bridge.y) > deck
    const exit = to.x < bridge.x ? -1 : 1
    if (entering || Math.abs(to.y - bridge.y) > deck)
      to = { x: bridge.x + (entering ? side : exit) * (bridge.halfLength + 12), y: bridge.y }
  }
  for (const box of buildings(v)) {
    if (box === plot && v.towerAt === undefined) continue
    const detour = corner(p, to, box)
    if (detour) return fromStreet(v, detour)
  }
  return fromStreet(v, to)
}
