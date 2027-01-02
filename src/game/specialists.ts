import { applyTreatment, treatmentScore, contactEffects, arcReach, arcPower, arcHits } from './troopCombat'
export { contactPower, prey } from './troopCombat'
import type { Basin } from './basin'
import { enemyKingdom } from './kingdomCombat'
import type { Infantry } from './army'
import { TYPES } from './content'
import { facing, type Vec } from './model'

// A field healer triages a fresh hit, without the sustained rest, armor
// workshops or major-unit repair supplied by a physical facility.
export function patient(b: Basin, u: Infantry, origin:Vec=u, dir?:number) {
  const g = b.game,
    spec = TYPES[u.kind],
    now = g.tick
  let best = 0,
    saved: Infantry | undefined
  g.army.nearby(origin, spec.reach, (v, d) => {
    if (v.side !== u.side || (b.game.kingdoms === 'war' && v.captain !== u.captain)) return
    const score=treatmentScore(u,v,now,d,u.group===v.group)
    if (score <= best || (dir!==undefined && Math.cos(facing(origin,v)-dir)<.25) || b.fight.blocked(origin, v, u.side)) return
    saved = v
    best = score
  })
  return saved as Infantry|undefined
}

export function treat(b:Basin,u:Infantry,v:Infantry) {
  const now=b.game.tick, spec=TYPES[u.kind]
  const amount=applyTreatment(u,v,now)
  u.wait = spec.period
  u.swing = 0.18
  u.actionAt = now
  u.merit++
  return amount
}

export function attend(b: Basin, u: Infantry) {
  const v=patient(b,u)
  if (!v) {
    u.wait = .25
    return
  }
  treat(b,u,v)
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
      v.side !== u.side || (b.game.kingdoms === 'war' && v.captain !== u.captain) ||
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


// Ordinary attacks may arc to one more target in a cluster. Never propagate
// a chain recursively, through a wall, to a building or onto a commander.
export function followThrough(b: Basin, u: Infantry, v: Infantry, hit: number,
  control?:{hp:number; direct: readonly Vec[]}) {
  const k = u.kind
  contactEffects(u,v,b.game.tick,control?.hp)
  const reach=arcReach(k)
  if(!reach)return
  let extra: Infantry | undefined
  let best = reach ** 2
  const rival = enemyKingdom(b, u)
  b.game.army.nearby(v, reach, (a, d) => {
    if (
      a === v ||
      control?.direct.includes(a) ||
      !a.hp ||
      (a.side === u.side && (rival === undefined || a.captain !== rival)) ||
      d > best ||
      !arcHits(u,v,a) ||
      b.fight.blocked(k === 'stormRay' ? v : u, a, u.side)
    )
      return
    extra = a
    best = d
  })
  if (extra) {
    const before=extra.hp
    if (
      b.fight.hurt(
        extra,
        hit * arcPower(k),
        u,
      )
    )
      u.merit++
    if(control)return {point:{x:extra.x,y:extra.y}, amount:before-extra.hp, killed:!extra.hp}
    if (k === 'scout' || k === 'spitter' || k === 'tempest' || k === 'stormRay' || k === 'spellblade' || k === 'fireBow')
      b.fight.tracer('shot', u.side, v, extra, k)
  }
}
