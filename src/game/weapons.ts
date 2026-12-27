import { MOVES, RUSH_WIDTH, dist2, type Fighter, type Strike, type Vec } from './model'
import { TYPES, ranged } from './content'

export function attackShape(h: Pick<Fighter,'back'|'kind'|'weapon'>, move: Strike) {
  const spec = { ...MOVES[move], lane: move === 'rush' ? RUSH_WIDTH : 0 }
  if (move === 'rush' || move === 'bash') return spec
  const light = move === 'light'
  if (h.back && h.kind) {
    const u = TYPES[h.kind]
    spec.damage = Math.min(43, u.damage + 7)
    spec.reach = Math.max(45, u.reach)
    if (ranged(h.kind)) spec.lane = 14
    return spec
  }
  switch (h.weapon) {
    case 'greatsword':
      spec.arc += 0.68
      spec.reach += 15
      spec.damage *= 1.16
      spec.recovery += 0.11
      break
    case 'axes':
      spec.arc += 0.5
      spec.damage *= 0.86
      spec.reach -= 9
      spec.recovery -= 0.08
      break
    case 'hammer':
      spec.damage *= 1.25
      spec.push *= 1.65
      spec.recovery += 0.15
      spec.arc -= 0.42
      break
    case 'spear':
      spec.arc = light ? 0.78 : 1.46
      spec.reach += 51
      spec.damage *= 0.94
      break
    case 'bow':
      spec.lane = light ? 14 : 23
      spec.reach = light ? 271 : 337
      spec.recovery += 0.16
      spec.damage *= 0.84
      break
  }
  return spec
}

export function inShape(h: Vec, angle: number, v: Vec, spec: ReturnType<typeof attackShape>, radius = 0) {
  const dx = v.x - h.x,
    dy = v.y - h.y
  const d = dx * Math.cos(angle) + dy * Math.sin(angle)
  if (spec.lane)
    return (
      d >= -radius &&
      d <= spec.reach + radius &&
      Math.abs(dy * Math.cos(angle) - dx * Math.sin(angle)) <= spec.lane + radius
    )
  const r = Math.sqrt(dist2(h, v))
  return r <= spec.reach + radius && d >= r * Math.cos(spec.arc * 0.5) - radius
}

export function segment(pos: Vec, a: Vec, b: Vec, r: number) {
  const x = b.x - a.x,
    y = b.y - a.y,
    d = x * x + y * y
  if (!d) return dist2(pos, a) <= r * r
  const along = ((pos.x - a.x) * x + (pos.y - a.y) * y) / d
  if (along < 0 || along > 1) return false
  return (pos.x - a.x - along * x) ** 2 + (pos.y - a.y - along * y) ** 2 <= r * r
}
