import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES, type MajorAction } from './content'
import { dist2, foe, sign, facing, type Vec } from './model'

// Orders still determine the destination. These short moves change where
// the asset stands *within* its formation while meeting a threat. Never
// grant speed, health, teleportation or a route to a distant building.
type Intent = { mode: MajorAction; move?: Vec; face?: number; fire: boolean; short?: boolean }
type Maneuver = {
  serial: number
  deployed: number
  until: number
  again: number
  target: Vec
  mode: MajorAction
}
export const maneuvers = new WeakMap<Infantry, Maneuver>()

export function majorIntent(
  b: Basin,
  u: Infantry,
  aim: Vec | undefined,
  recall: boolean,
  pinned: boolean,
  advance: boolean,
): Intent {
  const g = b.game,
    s = u.side,
    h = g.heroes[s],
    other = g.heroes[foe(s)]
  const state = b.teams[s].majorState,
    spec = TYPES[u.kind],
    hp = u.hp / spec.hp
  const tank = u.kind === 'tank',
    dragon = u.kind === 'dragon',
    ufo = u.kind === 'ufo',
    wizard = u.kind === 'wizard'
  const brute = u.kind === 'troll' || u.kind === 'titan'
  const tick = g.tick,
    fresh = h.order === 'charge' && tick - h.orderTick < 55
  const follow = h.order === 'follow'
  const action: Intent = { mode: 'advance', fire: true }
  // A returning escort does not lock itself in place for another long cast.
  // A unit too far outside Hold also gives priority to getting back.
  if (recall) {
    maneuvers.delete(u)
    action.fire = false
    action.mode = 'fallBack'
    if (tank && aim) action.face = facing(u, aim)
    return action
  }
  const localRadius = ufo ? 300 : 248
  let nearest = Infinity,
    threat: Vec | undefined
  let bowX = 0,
    bowY = 0,
    bows = 0
  let foes = 0,
    near = 0,
    allies = 0,
    screenX = 0,
    screenY = 0
  const danger = (p: Vec, d: number, weight: number) => {
    if (d < nearest) {
      threat = p
      nearest = d
    }
    if (d < 178 ** 2) foes += weight
    if (d < 93 ** 2) near += weight
  }
  if (other.hp && dist2(u, other) < localRadius ** 2) danger(other, dist2(u, other), 3)
  g.army.nearby(u, localRadius, (v, d) => {
    if (u === v || !v.hp) return
    const role = TYPES[v.kind]
    if (v.side !== s) {
      if (role.attack === 'heal') return
      danger(v, d, role.major ? 3 : 1)
      if ((ufo || dragon) && role.reach >= 148 && d <= (role.reach + 38) ** 2) {
        bows++
        bowX += v.x
        bowY += v.y
      }
      return
    }
    if (
      v.duty ||
      v.group !== u.group ||
      v.recovering ||
      role.air ||
      role.job !== 'line' ||
      v.hp < role.hp * 0.3 ||
      d > 210 ** 2
    )
      return
    allies++
    screenX += v.x
    screenY += v.y
  })
  for (const m of b.creatures) if (m.hp && dist2(u, m) < 200 ** 2) danger(m, dist2(u, m), 1)
  const closest = threat ?? aim
  const enfilade = ufo && bows >= 3
  const at = enfilade ? { x: bowX / bows, y: bowY / bows } : closest
  const outward = at ? facing(u, at) : s ? Math.PI : 0
  const dx = Math.cos(outward),
    dy = Math.sin(outward)
  const screen = allies ? { x: screenX / allies, y: screenY / allies } : undefined
  const depth = screen ? (screen.x - u.x) * dx + (screen.y - u.y) * dy : -1
  const screened = depth > 20
  const alarm = foes > Math.max(3, allies * 0.8 + 1) || near >= 5
  const hot = tick - (u.struckAt ?? -1000) < 120
  const since = state.impact < 0 ? Infinity : tick - state.impact
  const after = since < (dragon ? 173 : tank ? 144 : ufo ? 124 : brute ? 106 : 87)
  const press = fresh && advance
  const signY = sign(s) * (u.slot % 2 ? 1 : -1)
  const step = (length: number, side: number = 0): Vec => ({
    x: u.x - dx * length - dy * side * signY,
    y: u.y - dy * length + dx * side * signY,
  })
  const behind = (distance: number, across: number = 0): Vec => {
    const line = screen ?? (follow && h.hp ? h : u)
    return { x: line.x - dx * distance - dy * across * signY, y: line.y - dy * distance + dx * across * signY }
  }
  if (tank && closest) action.face = facing(u, closest)
  const dangerZone = !!threat || hot
  // Keep the originally selected escape lane for a moment, even after
  // the closest pursuer changes. Never kite to the edge of the map.
  let route = maneuvers.get(u)
  if (route && (route.serial !== u.serial || route.deployed !== state.deployed || press)) {
    maneuvers.delete(u)
    route = undefined
  }
  if (pinned || press) {
    if (pinned) action.mode = 'screen'
    return action
  }
  const withdraw = (hp < 0.2 && dangerZone) || (hp < 0.4 && (alarm || hot || near > 0))
  const defensive =
    brute &&
    !!aim &&
    !!threat &&
    dist2(u, aim) < (spec.reach + 2) ** 2 &&
    u.wait <= 0 &&
    !after &&
    (near > 0 || alarm)
  if (defensive) return { mode: 'brace', fire: true }
  if ((!route || tick >= route.again) && (dangerZone || after)) {
    let move: Vec | undefined,
      mode: MajorAction = 'fallBack',
      frames = 98
    if (tank && (withdraw || after || (hp < 0.6 && near) || (hot && alarm && u.wait > 0))) {
      mode = 'reverse'
      move = screen ? behind(56) : step(124, 14)
      frames = 127
    } else if (dragon && (after || hp < 0.6 || (bows >= 4 && u.wait > 0))) {
      mode = 'circle'
      move = screen ? behind(84, 72) : step(145, 83)
      frames = 132
    } else if (ufo && (after || enfilade || withdraw || nearest < 150 ** 2)) {
      mode = 'strafe'
      move = step(enfilade || withdraw ? 125 : nearest < 143 ** 2 ? 81 : 32, 102)
      frames = 89
    } else if (brute && (withdraw || (alarm && (after || hp < 0.6 || (hot && u.wait > 0))))) {
      move = screen ? behind(49) : step(u.kind === 'titan' ? 63 : 88, 23)
      frames = u.kind === 'titan' ? 146 : 103
    } else if (withdraw || (wizard && !screened && nearest < 140 ** 2)) {
      move = screen ? behind(102) : step(109, 27)
    }
    if (move) {
      route = {
        serial: u.serial,
        deployed: state.deployed,
        until: tick + frames,
        again: tick + frames + 67,
        target: move,
        mode,
      }
      maneuvers.set(u, route)
    }
  }
  if (route && route.until > tick) {
    action.mode = route.mode
    action.move = route.target
    if (dragon && screen && route.mode === 'circle')
      action.move = behind(86, Math.cos((route.until - tick) * 0.024) * 83)
    action.fire = false
    return action
  }
  // Low-health ground majors still fight from behind a screen. A wounded
  // tank only makes a shallow rush. Neither flyer is immune to pursuit.
  if (dangerZone && (hp < 0.4 || wizard || ufo || (dragon && hp < 0.6))) {
    if (screen && (!screened || hp < 0.4 || (wizard && depth < 86))) {
      const cover = behind(wizard ? 105 : ufo ? 126 : dragon ? 95 : 52)
      // A healthy caster should still be able to reach a nearby opponent
      // from the screen. Avoid a loop on the outer edge of casting range.
      if (hp >= 0.4 && wizard && at) {
        const d = Math.hypot(cover.x - at.x, cover.y - at.y)
        const f = Math.min(1, (spec.reach - 17) / Math.max(1, d))
        cover.x = at.x + (cover.x - at.x) * f
        cover.y = at.y + (cover.y - at.y) * f
      }
      action.move = cover
      action.mode = 'screen'
    }
    if (hp < 0.2) action.fire = false
    if (dragon && (hp < 0.4 || (!screened && (alarm || bows >= 3)))) action.fire = false
    if (ufo && enfilade && !screened && hp < 0.6) action.fire = false
  }
  if (tank && (hp < 0.6 || alarm || foes >= 3)) action.short = true
  if (wizard && b.fight.ward(s, u)) action.mode = 'barrier'
  return action
}
