import { atlas, BANK, CROSSINGS, PIERS, stream } from './atlas'
import type { Infantry } from './army'
import type { Basin } from './basin'
import { watchfires } from './beacons'
import { TYPES, type Creature, type Mob, type Owner } from './content'
import { CAMPS, FIELD, HERO_HP, MID, SIDES, clamp, dist2, facing, homeSign, type Fighter, type Side, type Vec } from './model'

export const CLAIM_RADIUS = 118
export const WILD_AGGRO = 390
export const SPRING_RADIUS = 200
const guards = { cache: 0, spring: 0, camp: 4, lair: 5, roost: 1 } as const
type Kind = keyof typeof guards
export type WildPlace = Vec & { kind: Kind }
export type WildState = { guards: number; owner: Owner; claim: Owner; progress: number; at: number; trained: number }

let seed = -1
let places: WildPlace[] = []
// Only landmark identity and geography are public seed data. Claims and the
// surviving guards are host-owned, separate from seasonal world events.
export function wildPlaces(): readonly WildPlace[] {
  if (seed === atlas.seed) return places
  seed = atlas.seed
  const rand = stream(seed ^ 0x46b5e071)
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)]
  const signs = [-1, 1]
  places = []
  const counts = { cache: 12, spring: 8, camp: 10, lair: 8, roost: 4 }
  const add = (kind: Kind, p: Vec) => {
    places.push({ kind, x: Math.round(p.x), y: Math.round(p.y) })
    counts[kind]--
  }
  // One safe, visible find just beyond either gate. Aim away from the first
  // village so there is a branch in the approach right from the opening.
  for (const s of SIDES) {
    const c = CAMPS[s]
    const angle = (.42 + rand() * .28) * (atlas.sites[s].y < c.y ? 1 : -1)
    add('cache', { x: c.x + homeSign(s) * (170 + Math.cos(angle) * 434), y: c.y + Math.sin(angle) * 434 })
  }
  const passes = CROSSINGS.filter(y => y !== MID.y && y !== atlas.sites[2].y && y !== atlas.sites[3].y)
  const refuge = pick(passes)
  const fires = watchfires()
  const clear = (p: Vec, hostile: boolean, distance = 660) =>
    p.x >= 185 && p.x <= FIELD.width - 185 && p.y >= 185 && p.y <= FIELD.height - 185 &&
    Math.abs(p.x - MID.x) >= BANK + 167 &&
    !(hostile && Math.abs(p.y - refuge) < 500 && Math.abs(p.x - MID.x) < 1060) &&
    !CAMPS.some(c => dist2(c, p) < (hostile ? 1300 : 830) ** 2) &&
    !atlas.sites.some((v, i) => dist2(v, p) < (hostile ? i < 2 ? 805 : 525 : 358) ** 2) &&
    !PIERS.some(v => dist2(v, p) < 345 ** 2) &&
    !fires.some(v => dist2(v, p) < 308 ** 2) &&
    !places.some(v => dist2(v, p) < distance ** 2)

  // Leave one outer ford clear. Most other crossings have a defended
  // approach. The extra leg around a pack gives scouting real value.
  for (const y of CROSSINGS) {
    if (y === refuge) continue
    for (let i = 0; i < 48; i++) {
      const p = { x: MID.x + pick(signs) * (307 + rand() * 633), y: y + (rand() - .5) * 424 }
      if (!clear(p, true)) continue
      add(y === MID.y ? 'camp' : pick(['lair', 'camp'] as const), p)
      break
    }
  }
  // Intercept a straight rush, even when both camps share a bank. Favor
  // road forks on the way out beyond each homeland's own village.
  const roads = atlas.trails.flatMap(t => t.points)
  for (const s of SIDES) {
    const a = CAMPS[s], b = CAMPS[1 - s], d = Math.sqrt(dist2(a, b))
    for (let j = 0; j < 48; j++) {
      const t = (1410 + rand() * Math.min(1210, d / 2 - 1410)) / d
      const p = { x: a.x + (b.x - a.x) * t + (rand() - .5) * 310, y: a.y + (b.y - a.y) * t + (rand() - .5) * 310 }
      if (!clear(p, true)) continue
      add('lair', p)
      break
    }
    const candidates = roads.filter(p => clear(p, true)).sort((p, q) => dist2(p, a) - dist2(q, a))
    if (candidates.length) add('camp', pick(candidates.slice(0, 5)))
  }
  // Distribute the remaining finds across open country, including away
  // from roads. Pick separated candidates instead of packing the center.
  for (const kind of ['roost', 'camp', 'lair', 'spring', 'cache'] as const) {
    while (counts[kind] > 0) {
      let best: Vec | undefined, score = -1
      for (let j = 0; j < 100; j++) {
        const p = { x: 190 + rand() * (FIELD.width - 380), y: 190 + rand() * (FIELD.height - 380) }
        if (!clear(p, !!guards[kind], 605)) continue
        const nearest = Math.min(...places.map(q => dist2(q, p)))
        if (nearest > score) { best = p; score = nearest }
      }
      if (!best) break
      add(kind, best)
    }
  }
  return places
}

type Target = Fighter | Infantry
export type WildGuard = { place: number; slot: number; target?: Target; next: number }
type Spawn = (kind: Creature, p: Vec, guard: WildGuard) => Mob
const sizeTier = (b: Basin) => b.game.size < 100 ? 0 : b.game.size < 250 ? 1 : 2
const guardKind = { camp: 'raider', lair: 'wolf', roost: 'drake' } as const
const recruits = { camp: 'outrider', lair: 'wolfRider', roost: 'fireDrake' } as const

export class Wilderness {
  private readonly places = wildPlaces()
  private readonly awake = new Set<number>()
  readonly state: WildState[] = this.places.map(p => ({
    guards: guards[p.kind], owner: -1, claim: -1, progress: 0, at: 0, trained: 0,
  }))

  private awaken(b: Basin, i: number, spawn: Spawn) {
    const p = this.places[i]
    if (p.kind === 'spring' || p.kind === 'cache') return
    this.awake.add(i)
    const n = guards[p.kind], tier = sizeTier(b)
    const health = p.kind === 'roost' ? 1220 : p.kind === 'camp' ? 262 : 186
    for (let slot = 0; slot < n; slot++) {
      const a = i + slot * Math.PI * 2 / n
      const start = { x: p.x + Math.cos(a) * 64, y: p.y + Math.sin(a) * 64 }
      const m = spawn(guardKind[p.kind], start, { place: i, slot, next: b.game.tick + 6 * slot })
      m.hp = m.max = Math.round(health * [1, 1.65, 2.6][tier])
    }
  }

  // A pack defends its own patch. The last survivor will return injured if
  // a force disengages. Crossing a different trail never starts a pursuit.
  engage(b: Basin, m: Mob, guard: WildGuard, move: (to: Vec, speed: number) => void) {
    const p = this.places[guard.place], now = b.game.tick
    const ranged = m.kind === 'drake' || (m.kind === 'raider' && guard.slot < 2)
    if ((now / 2 + m.id) % 5 === 0) {
      let nearest = Infinity
      guard.target = undefined
      const consider = (unit: Target) => {
        if (!unit.hp || (!ranged && unit.kind && TYPES[unit.kind].air)) return
        const d = dist2(m, unit)
        if (d < nearest) { nearest = d; guard.target = unit }
      }
      for (const h of b.game.heroes) if (dist2(p, h) <= WILD_AGGRO ** 2) consider(h)
      b.game.army.nearby(p, WILD_AGGRO, consider)
    }
    const target = guard.target
    if (!target?.hp || dist2(target, p) > WILD_AGGRO ** 2) {
      const angle = guard.place + guard.slot * 2 * Math.PI / guards[p.kind] + now / 182
      move({ x: p.x + 73 * Math.cos(angle), y: p.y + 73 * Math.sin(angle) }, 86)
      return
    }
    // After a dive it sweeps back over the nest, giving the commander
    // and any survivors a window to hit it before the next pass.
    if (m.kind === 'drake' && now < guard.next) {
      move(p, 153)
      return
    }
    if (dist2(m, target) > (ranged ? 272 : 45) ** 2) {
      move(target, m.kind === 'wolf' ? 252 : ranged ? 123 : 182)
      return
    }
    m.dir = facing(m, target)
    if (now < guard.next || b.wild.sheltered(m, target)) return
    const tier = sizeTier(b)
    const troop = 'formation' in target
    if (m.kind === 'drake' || (ranged && guard.slot === 0)) {
      // Aim just ahead of a marching column. Breaking off or changing
      // direction in response to the marked landing zone dodges the hit.
      const dive = m.kind === 'drake'
      const aim = {
        x: clamp(target.x + (troop ? target.vx * .44 : 0), 35, FIELD.width - 35),
        y: clamp(target.y + (troop ? target.vy * .44 : 0), 35, FIELD.height - 35),
      }
      const fired = b.fight.warn(dive ? 'dive' : 'volley', -1, m, aim, (dive ? 97 : 70) + 12 * tier,
        dive ? .88 : .68, (dive ? 37 : 34) + 5 * tier, m)
      guard.next = now + (fired ? dive ? 235 : 131 : 12)
      return
    }
    const wolf = m.kind === 'wolf'
    guard.next = now + (wolf ? 47 : 58)
    m.hit = .22
    if (ranged) b.fight.warn('arrow', -1, m, target, 0, .2, 0)
    if (troop) {
      if (wolf) target.slowedUntil = Math.max(target.slowedUntil ?? 0, now + 76)
      b.fight.hurt(target, (wolf ? 21 : 26) + 3 * tier, m)
    } else if (b.game.hitHero(target, m, wolf ? 29 : 39, 4) === 'parry') {
      guard.next += 42
    }
  }

  private reward(b: Basin, p: WildPlace, s: Side) {
    if (p.kind === 'cache') {
      const t = b.teams[s]
      t.points += 10
      t.horn = Math.min(100, t.horn + 50)
      return 0
    }
    if (p.kind === 'spring') return 0
    if (p.kind === 'roost') b.legacies.offer(s, 'battle')
    const role = recruits[p.kind]
    const count = role === 'fireDrake' ? clamp(b.onGround(s) - 1, 0, 2) : 4
    // Refit survivors at the scene first, then available soldiers at home.
    // Existing equipment, body possession and detachment orders survive.
    const pool = b.units(s).filter(u =>
      u.hp && !u.duty && !u.swing && u.kind !== role && b.land.available(u))
    pool.sort((a, c) => dist2(a, p) - dist2(c, p))
    const trained = Math.min(count, pool.length)
    for (let i = 0; i < trained; i++) b.train(pool[i], role)
    return trained
  }

  private heal(b: Basin, p: WildPlace, s: Side) {
    const h = b.game.heroes[s]
    if (h.hp && !h.back && dist2(h, p) < SPRING_RADIUS ** 2) h.hp = Math.min(HERO_HP, h.hp + 28)
    b.game.army.nearby(p, SPRING_RADIUS, u => {
      u.hp = Math.min(TYPES[u.kind].hp, u.hp + 8)
    }, s)
  }

  advance(b: Basin, spawn: Spawn) {
    if (b.game.tick % 6) return
    for (const [i, p] of this.places.entries()) {
      const state = this.state[i]
      if (state.owner !== -1) {
        if (p.kind === 'spring' && b.game.tick % 30 === 0) this.heal(b, p, state.owner)
        continue
      }
      if (state.guards && this.awake.has(i)) continue
      const radius = state.guards ? 645 : CLAIM_RADIUS
      let mask = 0
      for (const h of b.game.heroes)
        if (h.hp && dist2(h, p) <= radius ** 2 && (state.guards || !h.kind || !TYPES[h.kind].air)) mask |= 1 << h.side
      b.game.army.nearby(p, radius, u => {
        if (state.guards || !TYPES[u.kind].air) mask |= 1 << u.side
      })
      if (state.guards) {
        if (mask) this.awaken(b, i, spawn)
        continue
      }
      const side = mask === 1 ? 0 : mask === 2 ? 1 : -1
      if (state.claim !== side) {
        state.claim = side
        state.progress = 0
      }
      if (side === -1) continue
      state.progress += p.kind === 'cache' ? .1 : .05
      if (state.progress < 1 - 1e-6) continue
      state.owner = side
      state.progress = 1
      state.at = b.game.tick
      state.claim = -1
      state.trained = this.reward(b, p, side)
    }
  }
}
