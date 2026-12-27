import type { Basin } from './basin'
import type { Infantry } from './army'
import { TYPES, machine, isSupport } from './content'
import { dist2 } from './model'

// A field healer triages a fresh hit, without the sustained rest, armor
// workshops or major-unit repair supplied by a physical facility.
export function attend(b: Basin, u: Infantry) {
  const g = b.game,
    spec = TYPES[u.kind],
    now = g.tick
  let best = 0,
    saved: Infantry | undefined
  g.army.nearby(u, spec.reach, (v, d) => {
    const body = TYPES[v.kind]
    if (
      v.side !== u.side ||
      v === u ||
      body.major ||
      v.hp >= body.hp ||
      !v.hp ||
      now - (v.struckAt ?? -1000) > 240 ||
      now - (v.tendedAt ?? -1000) < 62
    )
      return
    if (machine(v.kind) && u.kind !== 'repairDrone') return
    const preference = (v.group === u.group ? 1 : 0.6) * (machine(v.kind) && u.kind === 'repairDrone' ? 1.9 : 1)
    const score = preference * (1 - v.hp / body.hp) - d / (spec.reach ** 2 * 7)
    if (score <= best || b.fight.blocked(u, v, u.side)) return
    saved = v
    best = score
  })
  if (!saved) {
    u.wait = 0.25
    return
  }
  const v = saved
  v.hp = Math.min(TYPES[v.kind].hp, v.hp + spec.damage)
  v.tendedAt = now
  if (u.kind === 'shaman') v.inspiredUntil = now + 102
  if (u.kind === 'priest') v.slowedUntil = 0
  if (u.kind === 'regenerator') v.coveredUntil = Math.max(v.coveredUntil ?? 0, now + 55)
  u.wait = spec.period
  u.swing = 0.18
  u.actionAt = now
  u.merit++
  b.fight.tracer('shot', u.side, u, v)
}

// Short local pulses, deliberately non-stacking. A drone covers a wider
// area but is easily picked off by archers. The guardian must hold the line.
export function guardPulse(b: Basin, u: Infantry) {
  if (u.kind !== 'aegisDrone' && u.kind !== 'warder') return
  const tick = b.game.tick
  if ((tick / 2 + u.slot * 13) % 87) return
  const radius = u.kind === 'warder' ? 59 : 86
  let count = 0
  b.game.army.nearby(u, radius, (v) => {
    if (
      count >= 4 ||
      !v.hp ||
      v.side !== u.side ||
      v === u ||
      !v.struckAt ||
      tick - v.struckAt > 276 ||
      TYPES[v.kind].major ||
      (v.coveredUntil ?? 0) > tick ||
      b.fight.blocked(u, v, u.side)
    )
      return
    v.coveredUntil = tick + 75
    count++
  })
  if (count) u.actionAt = tick
}

export function prey(u: Infantry, v: Infantry) {
  const k = u.kind
  const hp = v.hp / TYPES[v.kind].hp
  if (k === 'laser' && TYPES[v.kind].air) return 0.35
  if (k === 'veilKnife' && (isSupport(v.kind) || TYPES[v.kind].attack === 'heal')) return 0.16
  if (k === 'orcHunter' || k === 'swarm' || k === 'ravager') return hp < 0.5 ? 0.45 : 1
  if (k === 'thrower' && TYPES[v.kind].job === 'raid') return 0.41
  if (k === 'interceptor') return TYPES[v.kind].air ? 0.28 : 1
  if (k === 'gunner' && TYPES[v.kind].job === 'raid') return 0.59
  if (k === 'fireBow' || k === 'siegeMage') return TYPES[v.kind].job === 'line' ? 0.77 : 1
  return 1
}
export function contactPower(u: Infantry, v: Infantry) {
  if (u.kind === 'pike' && TYPES[v.kind].job === 'raid') return 2
  if (u.kind === 'laser' && TYPES[v.kind].air) return 1.42
  if (u.kind === 'thrower' && (TYPES[v.kind].job === 'raid' || TYPES[v.kind].air)) return 1.41
  if (u.kind === 'orcHunter' && v.hp < TYPES[v.kind].hp * 0.5) return 1.22
  if (u.kind === 'furyAxe' && (v.kind === 'armored' || v.kind === 'shield' || v.kind === 'drakeGuard'))
    return 1.34
  if (u.kind === 'alienGuard' && machine(v.kind)) return 1.25
  if (u.kind === 'veilKnife' && isSupport(v.kind)) return 1.53
  if ((u.kind === 'wolfRider' || u.kind === 'outrider') && v.duty) return 1.52
  if (u.kind === 'ravager' && v.hp < TYPES[v.kind].hp * 0.44) return 1.44
  return 1
}

// Ordinary attacks may arc to one more target in a cluster. Never propagate
// a chain recursively, through a wall, to a building or onto a commander.
export function followThrough(b: Basin, u: Infantry, v: Infantry, hit: number) {
  const k = u.kind
  if (k === 'spitter' && v.hp && !TYPES[v.kind].major) v.slowedUntil = b.game.tick + 56
  if (k === 'mutant' && u.hp < TYPES[k].hp * 0.5) u.coveredUntil = b.game.tick + 29
  if (
    k !== 'demolisher' &&
    k !== 'spitter' &&
    k !== 'furyAxe' &&
    k !== 'behemoth' &&
    k !== 'tempest' &&
    k !== 'spellblade' &&
    k !== 'fireBow' &&
    k !== 'giant' &&
    k !== 'drakeKnight' &&
    k !== 'gunner'
  )
    return
  let extra: Infantry | undefined
  const far = k === 'spitter' || k === 'tempest' || k === 'fireBow' || k === 'gunner'
  let best = (k === 'tempest' || k === 'spellblade' ? 43 : k === 'giant' ? 38 : 30) ** 2
  b.game.army.nearby(v, 43, (a, d) => {
    if (
      a === v ||
      !a.hp ||
      a.side === u.side ||
      d > best ||
      (!far && TYPES[a.kind].air) ||
      (!far && dist2(u, a) > (TYPES[k].reach + 23) ** 2) ||
      b.fight.blocked(u, a, u.side)
    )
      return
    extra = a
    best = d
  })
  if (extra) {
    if (
      b.fight.hurt(
        extra,
        hit *
          (k === 'furyAxe' || k === 'behemoth' ? 0.68 : k === 'spitter' ? 0.60 : k === 'tempest' ? 0.75 : k === 'gunner' ? 0.41 : 0.48),
        u,
      )
    )
      u.merit++
    if (k === 'spitter' || k === 'tempest' || k === 'spellblade' || k === 'fireBow')
      b.fight.tracer('shot', u.side, v, extra, k)
  }
}
