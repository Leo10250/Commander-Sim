import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES } from './content'
import { CAMPS, dist2, foe, guardRadius, sign, type Vec } from './model'

export type Rotation = Vec & {
  /** Game ticks, including a cooldown after the move to prevent constant retreat. */
  until: number
  again: number
  task: 'relieve' | 'withdraw' | 'regroup' | 'evade'
}

// No speed, health or range changes. A movement target is short lived and
// clamped to the Hold area. Friendly posts let us regroup a little longer.
function assign(b: Basin, u: Infantry, task: Rotation['task'], x: number, y: number, frames: number) {
  const { tick, heroes, size } = b.game
  const post = heroes[u.side].post
  if (post) {
    const dx = x - post.x, dy = y - post.y
    const fraction = Math.min(1, (guardRadius(size) - 15) / Math.max(1, Math.hypot(dx, dy)))
    x = post.x + dx * fraction
    y = post.y + dy * fraction
  }
  u.rotation = { task, x, y, until: tick + frames, again: tick + frames + (task === 'relieve' ? 30 : 420) }
}

function reserved(b: Basin, u: Infantry) {
  const team = b.teams[u.side]
  return u.duty || u.detached || (TYPES[u.kind].air && !TYPES[u.kind].major) ||
    (team.pin && TYPES[u.kind].job === 'support') || b.retreat(u.side)
}

function protectedGround(b: Basin, u: Infantry) {
  return dist2(CAMPS[u.side],u) < 340 ** 2 ||
    b.sites.some((v) => v.owner === u.side && !v.contested && dist2(v,u) < 216 ** 2)
}

// Use the source of the wound, including flank attacks, as the direction
// of danger. One nearby fresh fighter steps into the gap. They trade places
// on the ground, not HP, gear or orders.
export function rotateWounded(b: Basin, u: Infantry, from: Vec) {
  if (reserved(b,u) || (TYPES[u.kind].job !== 'line' && !TYPES[u.kind].major)) return
  const {tick, army, heroes} = b.game
  const h = heroes[u.side]
  if (h.order === 'charge' && tick - h.orderTick < 150) return
  const dx = u.x - from.x, dy = u.y - from.y
  const d = Math.hypot(dx, dy)
  const backX = d ? dx / d : -sign(u.side), backY = d ? dy / d : 0
  let score = Infinity
  let relief: Infantry | undefined
  army.nearby(u, 100, (ally, sq) => {
    if (ally === u || ally.side !== u.side || ally.duty || ally.detached || ally.stun > 0 ||
        TYPES[ally.kind].job !== 'line' || TYPES[ally.kind].major || ally.hp < TYPES[ally.kind].hp * .65 ||
        (ally.rotation && ally.rotation.until > tick) || b.fight.locked(ally)) return
    const depth = (ally.x-u.x)*backX + (ally.y-u.y)*backY
    if (depth < 6 || sq >= score) return
    score = sq
    relief = ally
  })
  if (relief) assign(b, relief, 'relieve', u.x, u.y, 86)
  // A big attacker can be punished during its recovery. If it survives
  // a heavy wound it falls behind its escort once, with no speed/HP grant.
  const major=TYPES[u.kind].major
  const gap = major ? 235 : relief ? 126 : 78
  const lane = (u.slot % 2 ? 1 : -1) * 23 * sign(u.side)
  assign(b, u, 'withdraw', u.x + backX*gap - backY*lane, u.y + backY*gap + backX*lane,
    (major ? 320 : relief ? 215 : 121) + (protectedGround(b,u) ? 50 : 0))
}

// Stagger nearby scans. An isolated group falls back only a short distance.
// Defenders never abandon a post. Pinned support and dispatched parties have
// their own explicit anchors. Reissuing Charge takes priority immediately.
export function rotationGoal(b: Basin, u: Infantry, advance: boolean, recall: boolean): Vec | undefined {
  const { tick, heroes, army } = b.game, h = heroes[u.side]
  const spec = TYPES[u.kind]
  const support = spec.job === 'support' || u.kind === 'healer'
  if (reserved(b,u) || (h.order === 'charge' && tick - h.orderTick < 150) ||
      (recall && !h.post) || (h.post && dist2(u,h.post) > guardRadius(b.game.size) ** 2)) {
    u.rotation = undefined
    return
  }
  if (u.rotation) {
    if (u.rotation.until > tick) return u.rotation
    if (u.rotation.again > tick) return
    u.rotation = undefined
  }
  if (spec.major) return
  if ((tick / 2 + u.slot) % 12 !== 0 || (!support && (spec.job !== 'line' || h.post))) return
  let enemies = 0, friends = 1, screen = 0, nearest = 120 ** 2
  let x = 0, y = 0
  army.nearby(u, 112, (v,q) => {
    if (v === u || TYPES[v.kind].air) return
    if (v.side === u.side) {
      if (!v.duty) friends++
      if (TYPES[v.kind].job === 'line' && q < 82 ** 2 && v.hp > TYPES[v.kind].hp * .35) screen++
    } else {
      x += v.x
      y += v.y
      enemies++
      nearest = Math.min(q,nearest)
    }
  })
  const opponent = heroes[foe(u.side)]
  if (opponent.hp && dist2(u,opponent) < 95 ** 2) {
    x += opponent.x
    y += opponent.y
    enemies++
    nearest = Math.min(nearest,dist2(u,opponent))
  }
  if (!enemies) return
  const collapsed = support && (!screen || nearest < 33 ** 2) && nearest < 92 ** 2
  if (!collapsed && (h.post || enemies < 4 || enemies < friends * 1.85)) return
  const safe = protectedGround(b,u)
  if (!collapsed && dist2(u,CAMPS[u.side]) < 224 ** 2) return
  let dx = u.x - x / enemies, dy = u.y - y / enemies
  if (advance) dx -= sign(u.side)*42
  const d = Math.max(1,Math.hypot(dx,dy))
  const step = collapsed ? 114 : safe ? 132 : 192
  let tx = u.x + dx/d*step, ty = u.y + dy/d*step
  // Pick a nearby defended site only when it's actually behind the screen.
  for (const v of b.sites) if (v.owner === u.side && !v.contested && dist2(u,v) < 228 ** 2 &&
      (v.x-u.x)*dx + (v.y-u.y)*dy > 45*d) {
    tx = (v.x + tx)/2
    ty = (v.y + ty)/2
    break
  }
  assign(b,u,collapsed ? 'evade' : 'regroup',tx,ty,collapsed ? 120 : safe ? 280 : 220)
  return u.rotation
}
