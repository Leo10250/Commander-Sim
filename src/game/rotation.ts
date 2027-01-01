import type { Infantry } from './army'
import type { Basin } from './basin'
import { enemyKingdom } from './kingdomCombat'
import { TYPES, isSupport } from './content'
import { CAMPS, dist2, foe, guardRadius, homeSign, type Vec } from './model'

export type Rotation = Vec & {
  /** Game ticks, including a cooldown after the move to prevent constant retreat. */
  started: number
  until: number
  again: number
  task: 'relieve' | 'withdraw' | 'regroup' | 'evade'
}

// No speed, health or range changes. A movement target is short lived and
// clamped to the Hold area. Friendly posts let us regroup a little longer.
function assign(b: Basin, u: Infantry, task: Rotation['task'], x: number, y: number, frames: number) {
  const { tick } = b.game
  const h = b.game.armyLeader(u.side, u),
    t = b.realms?.teamFor(u) ?? b.teams[u.side]
  const q = u.group ? t.squads[u.group - 1] : null
  const pin = !q && isSupport(u.kind) ? t.pin : null
  const post = q ?? pin ?? (h.order === 'follow' ? h : h.post)
  if (post) {
    const radius = pin ? 84 : q ? (q.mission === 'guard' ? 91 : 110) : guardRadius(b.formationSize(u.side)) - 12
    // The target never leaves an explicit defense area. Far from a squad's
    // destination the mission overrides local maneuvering.
    const dx = x - post.x,
      dy = y - post.y
    const fraction = Math.min(1, radius / Math.max(1, Math.hypot(dx, dy)))
    x = post.x + dx * fraction
    y = post.y + dy * fraction
  }
  const cooldown = task === 'relieve' ? 45 : task === 'regroup' ? 525 : 360
  u.rotation = { task, x, y, started: tick, until: tick + frames, again: tick + frames + cooldown }
}

function reserved(b: Basin, u: Infantry) {
  const team = b.realms?.teamFor(u) ?? b.teams[u.side],
    q = u.group ? team.squads[u.group - 1] : null
  return (
    u.duty ||
    u.guard ||
    (TYPES[u.kind].air && !TYPES[u.kind].major) ||
    (u.group && (!q || q.mission === 'return' || dist2(q, u) > 130 ** 2)) ||
    (!u.group && team.pin && isSupport(u.kind))
  )
}

function protectedGround(b: Basin, u: Infantry) {
  return (
    dist2(CAMPS[u.side], u) < 340 ** 2 ||
    b.sites.some((v) => v.owner === u.side && !v.contested && dist2(v, u) < 216 ** 2)
  )
}

// Use the source of the wound, including flank attacks, as the direction
// of danger. One nearby fresh fighter steps into the gap. They trade places
// on the ground, not HP, gear or orders.
export function rotateWounded(b: Basin, u: Infantry, from: Vec) {
  if (reserved(b, u) || (['ram', 'shell'].includes(TYPES[u.kind].attack) && !TYPES[u.kind].major)) return
  const { tick, army } = b.game
  const h = b.game.armyLeader(u.side, u)
  if (!u.group && h.order === 'charge' && tick - h.orderTick < 55) return
  if (u.rotation?.task === 'withdraw' && u.rotation.until > tick) return
  const dx = u.x - from.x,
    dy = u.y - from.y
  const d = Math.hypot(dx, dy)
  const backX = d ? dx / d : -homeSign(u.side),
    backY = d ? dy / d : 0
  let score = Infinity
  let relief: Infantry | undefined
  army.nearby(u, 100, (ally, sq) => {
    if (
      ally === u ||
      ally.side !== u.side ||
      ally.duty ||
      ally.guard ||
      ally.group !== u.group ||
      ally.captain !== u.captain ||
      ally.stun > 0 ||
      TYPES[ally.kind].job !== 'line' ||
      TYPES[ally.kind].major ||
      ally.hp < TYPES[ally.kind].hp * 0.75 ||
      (ally.rotation && ally.rotation.until > tick) ||
      b.fight.locked(ally)
    )
      return
    const depth = (ally.x - u.x) * backX + (ally.y - u.y) * backY
    if (depth < 6 || sq >= score) return
    score = sq
    relief = ally
  })
  if (relief) assign(b, relief, 'relieve', u.x, u.y, 86)
  // A big attacker can be punished during its recovery. If it survives
  // a heavy wound it falls behind its escort once, with no speed/HP grant.
  const major = TYPES[u.kind].major
  const critical = u.hp <= TYPES[u.kind].hp * 0.25
  const gap = major ? 205 : critical ? 126 : relief ? 92 : 61
  const lane = (u.slot % 2 ? 1 : -1) * 23 * homeSign(u.side)
  assign(
    b,
    u,
    'withdraw',
    u.x + backX * gap - backY * lane,
    u.y + backY * gap + backX * lane,
    (major ? 230 : critical ? 157 : relief ? 112 : 86) + (protectedGround(b, u) ? 22 : 0),
  )
}

// Stagger nearby scans. An isolated group falls back only a short distance.
// Defenders never abandon a post. Pinned support and dispatched parties have
// their own explicit anchors. Reissuing Charge takes priority immediately.
export function rotationGoal(b: Basin, u: Infantry, advance: boolean, recall: boolean): Vec | undefined {
  const { tick, heroes, army } = b.game,
    h = b.game.armyLeader(u.side, u)
  const spec = TYPES[u.kind]
  const support = isSupport(u.kind) || spec.attack === 'heal'
  const q = u.group ? (b.realms?.teamFor(u) ?? b.teams[u.side]).squads[u.group - 1] : null
  const anchor = q ?? (h.order === 'follow' ? h : h.post)
  const radius = anchor && !q ? guardRadius(b.formationSize(u.side)) : 0
  const offStation = anchor && dist2(u, anchor) > (q ? 130 : radius + 18) ** 2
  const explicit =
    !q &&
    ((h.order === 'charge' && tick - h.orderTick < 55) || (u.rotation && h.orderTick > u.rotation.started))
  if (reserved(b, u) || explicit || recall || offStation) {
    u.rotation = undefined
    return
  }
  if (u.rotation) {
    if (u.rotation.until > tick) {
      const move = u.rotation
      // A moving escort or a shrinking Hold can leave the original relief
      // position beyond the current leash.
      if (!q && anchor && (h.order === 'follow' || b.game.growth) && dist2(move, anchor) > radius ** 2) {
        move.until = tick
        return
      }
      return move
    }
    if (u.rotation.again > tick) return
    u.rotation = undefined
  }
  if (spec.major) return
  const shock = b.cohesion.shock(u)
  if ((tick / 2 + u.slot) % 12 !== 0 || (!support && spec.job !== 'line' && !shock)) return
  let enemies = 0,
    friends = 1,
    screen = 0,
    nearest = 120 ** 2
  let x = 0,
    y = 0,
    cover: Infantry | undefined,
    gap = Infinity
  const strength = u.hp / spec.hp
  const rival = enemyKingdom(b, u)
  army.nearby(u, 115, (v, d) => {
    if (v === u || TYPES[v.kind].air) return
    if (v.side === u.side && (rival === undefined || v.captain !== rival)) {
      if (!v.duty) friends++
      if (v.group === u.group && (!b.realms || v.captain === u.captain) && !v.duty &&
          TYPES[v.kind].job === 'line' && v.hp > TYPES[v.kind].hp * 0.4) {
        if (d < 82 ** 2) screen++
        if (v.hp >= TYPES[v.kind].hp * 0.72 && d < gap) {
          cover = v
          gap = d
        }
      }
    } else {
      x += v.x
      y += v.y
      enemies++
      nearest = Math.min(nearest, d)
    }
  })
  const opponents = rival === undefined ? [heroes[foe(u.side)]] : [heroes[1], b.game.captain(rival)]
  for (const opponent of opponents) if (opponent.hp && dist2(u, opponent) < 95 ** 2) {
    x += opponent.x
    y += opponent.y
    enemies++
    nearest = Math.min(nearest, dist2(u, opponent))
  }
  if (!enemies && !shock) return
  const collapsed = support && (!screen || nearest < 33 ** 2) && nearest < 92 ** 2
  const safe = protectedGround(b, u)
  const nearLeader = h.hp && dist2(h, u) < 94 ** 2
  const odds = enemies / (friends + Number(nearLeader) * 1.5 + Number(safe) * 0.5)
  const isolated = !screen && strength < 0.75 && odds >= 1.3
  const wounded = strength <= 0.5 && !!cover
  const rally = !!shock || (!anchor && enemies >= 4 && odds > 1.85)
  // The main body never pulls away from a Follow/Hold. Only a support
  // screen, a wounded soldier or one separated from the formation adjusts.
  if (!collapsed && !isolated && !wounded && !rally) return
  if (!collapsed && !isolated && !wounded && dist2(u, CAMPS[u.side]) < 224 ** 2) return
  let dx = enemies ? u.x - x / enemies : -homeSign(u.side),
    dy = enemies ? u.y - y / enemies : 0
  if (advance) dx -= homeSign(u.side) * 42
  const d = Math.max(1, Math.hypot(dx, dy))
  const step = collapsed ? 95 : shock ? 64 : safe ? 98 : 122
  let tx = u.x + (dx / d) * step,
    ty = u.y + (dy / d) * step
  if (cover && (collapsed || wounded || isolated)) {
    const behind = strength <= 0.25 ? 48 : strength <= 0.5 ? 32 : 19
    tx = cover.x + (dx / d) * behind
    ty = cover.y + (dy / d) * behind
  } else if (anchor && isolated) {
    tx = (u.x + anchor.x) * 0.5
    ty = (u.y + anchor.y) * 0.5
  } else if (!anchor && !shock) {
    for (const v of b.sites)
      if (
        v.owner === u.side &&
        !v.contested &&
        dist2(u, v) < 202 ** 2 &&
        (v.x - u.x) * dx + (v.y - u.y) * dy > 45 * d
      ) {
        tx = (v.x + tx) / 2
        ty = (v.y + ty) / 2
        break
      }
  }
  const duration = shock ? Math.max(1, shock.until - tick) : collapsed ? 93 : wounded ? 122 : 102
  assign(b, u, collapsed ? 'evade' : wounded ? 'withdraw' : 'regroup', tx, ty, duration)
  return u.rotation
}
