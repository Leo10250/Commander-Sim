import { activeRank } from './talents'
import { MOVES, RUN_SPEED, RUSH_WIDTH, dist2, type Fighter, type Strike, type Vec } from './model'
import { TYPES, type Kind, type TeamView, type BashStyle } from './content'

// The same turret rate for AI at 30 Hz and direct control at 60 Hz.
// Preserve a small alignment tolerance while crossing the ±π seam.
export function steerTank(dir: number, target: number, dt: number) {
  const offset = target - dir
  const delta = Math.atan2(Math.sin(offset), Math.cos(offset))
  if (Math.abs(delta) <= 0.115) return { dir: target, turning: false }
  const next = dir + Math.sign(delta) * 0.073 * 30 * dt
  return { dir: Math.atan2(Math.sin(next), Math.cos(next)), turning: true }
}

export const ramPower = (kind: Kind) => (kind === 'demolisher' ? 126 : kind === 'behemoth' ? 201 : 172)
export const roleRadius = (kind: Kind, arcane = false) => {
  switch (TYPES[kind].attack) {
    case 'charge':
      return 32
    case 'beam':
      return 26
    case 'shell':
      return arcane ? 84 : 55
    case 'slam':
      return kind === 'titan' ? 92 : 64
    case 'spell':
    case 'dive':
      return 64
    default:
      return 0
  }
}
export const isLob = (kind: Kind) => TYPES[kind].attack === 'shell' || TYPES[kind].attack === 'spell'
export function controlledSpeed(h: Pick<Fighter, 'back' | 'kind' | 'growth' | 'talents'>) {
  return RUN_SPEED * (h.back ? 0.84 * (h.kind ? TYPES[h.kind].speed : 1) : activeRank(h,'wind') >= 1 ? 1.18 : 1)
}

// Base figures are also used on the skill card. The caller checks that a
// completed technique is still powered before asking for its bonus.
export function bodyAction(kind: Kind, team?: TeamView, powered = false, hp = TYPES[kind].hp) {
  const u = TYPES[kind],
    attack = u.attack
  const melee = attack === 'melee',
    ram = attack === 'ram',
    heal = attack === 'heal'
  const line = attack === 'shot' || attack === 'arrow'
  const technique = powered ? team?.secondary : null
  const radius = roleRadius(kind, technique === 'arcane')
  const base = melee || line ? Math.min(43, u.damage + 7) : u.damage
  const power = Math.round(
    base *
      (radius && technique === 'arcane'
        ? 1.15
        : !heal && technique === 'savage' && hp < u.hp * 0.7
          ? 1.28
          : 1),
  )
  const breach = ram
    ? ramPower(kind)
    : power * (attack === 'shell' ? 7 : attack === 'charge' ? 5 : radius ? 2 : heal ? 0 : line ? 0.46 : 1)
  const wind = melee
    ? MOVES.light.wind
    : ram
      ? 0.39
      : attack === 'shell'
        ? 0.28
        : attack === 'arrow'
          ? 0.16
          : attack === 'heal'
            ? 0.14
            : 0.1
  return {
    attack,
    power,
    breach,
    reach: melee ? Math.max(45, u.reach) : u.reach + (attack === 'charge' ? 20 : 0),
    lane: line ? 14 : 0,
    arc: kind === 'pike' ? 0.94 : ram ? 1.42 : MOVES.light.arc,
    speed: controlledSpeed({ back: 1, kind }),
    radius,
    wind,
    period: melee ? MOVES.light.recovery + wind : u.period,
    delay: radius ? (attack === 'shell' ? 1.37 : 1.11) : 0,
  }
}

export function attackShape(
  h: Pick<Fighter, 'back' | 'kind' | 'weapon' | 'growth' | 'talents'>,
  move: Strike,
  style: BashStyle = 'standard',
) {
  const spec = { ...MOVES[move], lane: move === 'rush' ? RUSH_WIDTH : 0 }
  if (move === 'bash' && !h.back) {
    if (style === 'sweep') {
      spec.reach *= 0.8
      spec.arc *= 1.3
    } else if (style === 'thrust') {
      spec.reach *= 1.4
      spec.arc *= 0.55
    }
  }
  if (move === 'rush' || move === 'bash') return spec
  const light = move === 'light'
  if (h.back && h.kind) {
    const { power, reach, lane, arc, wind } = bodyAction(h.kind)
    return { ...spec, damage: power, reach, lane, arc, wind }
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
  if (activeRank(h,'blade') >= 3) spec.reach = Math.round(spec.reach * 1.2)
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

export function shotFace(
  h: Vec,
  dx: number,
  dy: number,
  spec: { lane: number; reach: number },
  v: Vec,
  r: number,
) {
  const across = (v.x - h.x) * dy - (v.y - h.y) * dx
  const along = dx * (v.x - h.x) + dy * (v.y - h.y)
  if (Math.abs(across) > r + spec.lane || along < -r || along > spec.reach + r) return
  // Prefer the centre ray. On a graze choose a point on the circle
  // inside the finite lane, rather than the unreachable centre.
  const ray = (shift: number) => {
    const gap = r * r - (across - shift) ** 2
    if (gap < 0) return
    const near = Math.sqrt(gap)
    if (along + near < 0) return
    const d = Math.max(0, along - near)
    if (d * d + shift * shift > spec.reach ** 2) return
    return { x: h.x + d * dx + shift * dy, y: h.y + d * dy - shift * dx }
  }
  const middle = ray(0)
  if (middle) return middle
  const side = along <= 0 ? across : across * Math.max(0, 1 - r / Math.hypot(across, along))
  return ray(Math.max(-spec.lane, Math.min(spec.lane, side)))
}
