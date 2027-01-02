import type { Basin } from './basin'
import { TYPES, type Structure } from './content'
import { CAMPS, CAMP_RADIUS, FIELD, clamp, dist2, facing, foe, type Fighter, type Vec } from './model'
import { activeTechnique, buildingRadius, hasCamp } from './map'
import { contact, WALL_FACE } from './rampart'
import { patient } from './specialists'
import { attackShape, bodyAction, inShape, isLob, shotFace } from './weapons'

type Guide = NonNullable<Fighter['guide']>

export function landing(from: Vec, dir: number, reach: number, point?: Vec): Vec {
  let dx = point ? point.x - from.x : reach * Math.cos(dir)
  let dy = point ? point.y - from.y : reach * Math.sin(dir)
  const distance = Math.hypot(dx, dy)
  if (distance > reach) {
    dx *= reach / distance
    dy *= reach / distance
  }
  return { x: clamp(from.x + dx, 0, FIELD.width), y: clamp(from.y + dy, 0, FIELD.height) }
}

// Use the same near face as the release. Siege arcs, spells and melee
// attacks keep their own coverage rules. The exposed camp is itself legal.
export function screenedByCamp(h: Fighter, v: Vec, angle: number, shape: ReturnType<typeof attackShape>) {
  const camp = CAMPS[foe(h.side)]
  if (!shape.lane || v === camp || dist2(h, camp) > (shape.reach + CAMP_RADIUS) ** 2) return false
  const dx = Math.cos(angle),
    dy = Math.sin(angle)
  const face = shotFace(h, dx, dy, shape, camp, CAMP_RADIUS)
  return !!face && (v.x - face.x) * dx + (v.y - face.y) * dy >= 0
}

// This is the same worker-side test for keyboard suggestion and Auto.
// Manual ground aim is a position, never a client-chosen unit or address.
export function bodyGuide(
  b: Basin,
  h: Fighter,
  dir: number,
  point: Vec | undefined,
  auto: boolean,
): Guide | undefined {
  const kind = h.kind!
  const side = h.side,
    enemy = foe(side)
  const u = b.units(side)[h.slot]
  const { attack, radius, reach } = bodyAction(kind, b.teams[side], !!activeTechnique(b, side), h.hp)
  if (attack === 'heal') {
    const v = patient(b, u, h, dir)
    return v ? { x: v.x, y: v.y, target: true, radius: 0 } : undefined
  }
  const high = isLob(kind)
  if (high && !auto && point) {
    const at = landing(h, dir, reach, point)
    // Only siege shells can arc over masonry. A wizard may cast at the
    // face of an enemy wall, but never mark a point behind the wall.
    if (attack === 'spell' && b.fight.blocked(h, at, side)) return
    return { ...at, radius, target: true }
  }
  const lane = attack === 'charge'
  const area = radius > 0
  if (!auto && !high) {
    if (!area) return
    const at = landing(h, dir, reach)
    const to = lane ? b.fight.stopLine(h, at, side) : at
    return { x: to.x, y: to.y, radius, target: false }
  }
  const shape = attackShape(h, 'light')
  let best = Infinity,
    chosen: Vec | undefined
  const consider = (v: Vec, r = 0, post?: Structure, priority = 1) => {
    const d = dist2(h, v)
    if (d * priority >= best || d > (reach + r) ** 2) return
    const angle = facing(h, v)
    const alignment =
      lane && h.act === 'light' ? Math.cos(0.115) : shape.lane || area ? 0.55 : Math.cos(shape.arc * 0.5)
    if (Math.cos(angle - dir) < alignment) return
    if (!area && !inShape(h, shape.lane ? angle : dir, v, shape, r)) return
    if (attack !== 'shell' && b.fight.blocked(h, v, side, post)) return
    if (hasCamp(b, enemy) && screenedByCamp(h, v, angle, shape)) return
    best = d * priority
    chosen = v
  }
  // A ram may still defend itself, but prefers a breach in its arc.
  for (const post of b.buildings)
    if (post.owner === enemy && post.hp)
      consider(
        contact(post, h),
        post.span === undefined ? buildingRadius(post.kind) : WALL_FACE,
        post,
        attack === 'ram' ? 0.02 : 1,
      )
  const other = b.game.heroes[enemy]
  if (other.hp) consider(other, 3)
  for (const v of b.units(enemy))
    if (v.hp && (!TYPES[v.kind].air || shape.lane || area || v.retiring > 0)) consider(v, 4)
  for (const m of b.creatures) if (m.hp) consider(m, 7)
  if (b.game.exposed[enemy]) consider(CAMPS[enemy], CAMP_RADIUS)
  if (!chosen && !high) return
  const at = landing(
    h,
    chosen ? facing(h, chosen) : dir,
    reach,
    lane || attack === 'slam' ? undefined : chosen,
  )
  if (!chosen && attack === 'spell' && b.fight.blocked(h, at, side)) return
  const to = lane ? b.fight.stopLine(h, at, side) : at
  return { x: to.x, y: to.y, radius, target: !!chosen }
}
