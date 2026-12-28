import { KINDS, TYPES } from './content'
import {
  CONTACTS,
  FIELD,
  RELEASE_LIMIT,
  RELEASE_TICKS,
  SIDES,
  VARIANTS,
  type Fighter,
  type Release,
  type Summary,
  type Vec,
} from './model'

export type Shooter = Pick<Release, 'side' | 'slot' | 'serial' | 'kind' | 'x' | 'y' | 'dir'>
type Mark = Pick<
  Release,
  'variant' | 'outcome' | 'amount' | 'radius' | 'arc' | 'through' | 'secondary' | 'technique' | 'riposte'
>

// Capture scalar values before a death, replacement, or handback can change
// the owning fighter. Serial is the soldier's service record, or commander life.
export function shooter(h: Fighter, serial: number): Shooter {
  return { side: h.side, slot: h.slot, serial, kind: h.kind, x: h.x, y: h.y, dir: h.dir }
}

export class ReleaseFeed {
  readonly items: Release[] = []
  private sequence = [0, 0]
  expire(tick: number) {
    while (this.items.length && tick - this.items[0].tick >= RELEASE_TICKS) this.items.shift()
  }
  add(round: number, tick: number, from: Shooter, end: Vec, mark: Mark) {
    const seq = ++this.sequence[from.side]
    // Even simultaneous J, interrupt and in-flight impacts on both seats
    // fit within the feed. A new record is never dropped for ambient fire.
    if (this.items.length >= RELEASE_LIMIT) this.items.shift()
    this.items.push({ ...from, ...mark, round, tick, seq, endX: end.x, endY: end.y })
  }
}

function validPoint(x: number, y: number) {
  return (
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    x >= -480 &&
    x <= FIELD.width + 480 &&
    y >= -480 &&
    y <= FIELD.height + 480
  )
}
// A release describes the original life, which may differ from the current
// soldier by the time the peer sees it. Validate the recorded role itself.
function consistent(v: Release) {
  const { kind, variant, outcome, amount } = v
  if (Math.abs(v.dir) > Math.PI + 0.001 || (v.x - v.endX) ** 2 + (v.y - v.endY) ** 2 > 500 ** 2) return false
  if (v.technique !== undefined) {
    if (
      ![1, 2, 3].includes(v.technique) ||
      kind ||
      v.slot !== -1 ||
      v.through ||
      outcome === 'heal' ||
      outcome === 'launch' ||
      (v.secondary !== undefined && !(v.technique & 2))
    )
      return false
    if (
      v.riposte !== undefined &&
      (!(v.technique & 1) || !v.riposte || !validPoint(v.riposte.x, v.riposte.y))
    )
      return false
    return variant === 'slash' ? !!v.radius && !!v.arc : variant === 'arrow' && !v.radius && !v.arc
  }
  if (v.riposte !== undefined) return false
  if (variant === 'heal' || outcome === 'heal')
    return (
      !!kind &&
      TYPES[kind].attack === 'heal' &&
      variant === 'heal' &&
      outcome === 'heal' &&
      amount > 0 &&
      !v.secondary
    )
  if (!kind) return (variant === 'arrow' || variant === 'pierce') && outcome !== 'launch' && !v.secondary
  const attack = TYPES[kind].attack
  if (variant === 'shove') return attack !== 'melee' && outcome !== 'launch' && !v.secondary
  if (attack === 'shell' || attack === 'charge' || attack === 'slam' || attack === 'spell') {
    if (!v.radius || v.secondary) return false
    return variant === 'impact' ? outcome !== 'launch' : variant === attack && outcome === 'launch' && !amount
  }
  if (outcome === 'launch') return false
  return variant === (attack === 'melee' ? (kind === 'pike' ? 'thrust' : 'slash') : attack)
}
export function validReleases(s: Summary, slots: number) {
  const list = s.releases
  if (!Array.isArray(list) || list.length > RELEASE_LIMIT) return false
  if (!list.length) return true
  const last = [0, 0]
  let tick = -1
  for (const v of list) {
    if (
      !v ||
      !SIDES.includes(v.side) ||
      v.round !== s.round ||
      !Number.isSafeInteger(v.tick) ||
      v.tick < 0 ||
      v.tick < tick ||
      v.tick > s.tick ||
      s.tick - v.tick >= RELEASE_TICKS ||
      !Number.isSafeInteger(v.seq) ||
      v.seq <= last[v.side] ||
      !Number.isSafeInteger(v.serial) ||
      v.serial < 0 ||
      !Number.isInteger(v.slot) ||
      v.slot < -1 ||
      v.slot >= slots ||
      (v.slot === -1 ? v.kind !== undefined : !v.kind || !KINDS.includes(v.kind) || TYPES[v.kind].air) ||
      !VARIANTS.includes(v.variant) ||
      !CONTACTS.includes(v.outcome) ||
      !validPoint(v.x, v.y) ||
      !validPoint(v.endX, v.endY) ||
      !Number.isFinite(v.dir) ||
      !Number.isFinite(v.amount) ||
      v.amount < 0 ||
      v.amount > 100000 ||
      !consistent(v) ||
      (v.radius !== undefined && (!Number.isFinite(v.radius) || v.radius < 0 || v.radius > 480)) ||
      (v.arc !== undefined && (!Number.isFinite(v.arc) || v.arc < 0 || v.arc > Math.PI * 2)) ||
      (v.secondary !== undefined && (!v.secondary || !validPoint(v.secondary.x, v.secondary.y))) ||
      (v.through !== undefined &&
        (v.variant !== 'pierce' ||
          !Array.isArray(v.through) ||
          v.through.length > 9 ||
          !v.through.every((p) => p && validPoint(p.x, p.y))))
    )
      return false
    tick = v.tick
    last[v.side] = v.seq
  }
  return true
}
