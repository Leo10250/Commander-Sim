import { affected, flight } from './skirmish'
import type { Basin } from './basin'
import type { BasinView } from './content'
import { keyVillage, waypoint, armedPost, buildingRadius, contain, online, shotRange } from './map'
import { CAMPS, dist2, foe, guardRadius, reserveSize, homeSign, waveLimit, type Side, type Vec } from './model'

// Hundredths of a recruit per minute per initial position. Keep fractional
// production exact at every supported army size, even across rate changes.
export const RATES = [2, 6, 8, 9, 10, 11] as const
export const FULL_RECRUIT = 100 * 60 * 30
/** Five working training camps at every production step, no wasted income. */
export const productionCeiling = (size: number, tick: number) =>
  Math.floor(tick / 2) * size * RATES[RATES.length - 1]
export const income = (size: number, active: number) =>
  size * (RATES[active] ?? RATES.at(-1)! + active - (RATES.length - 1))
export const rate = (size: number, active: number) => income(size, active) / 100
export const waveMax = (n: number, yard: boolean) => (yard ? waveLimit(n) : Math.ceil(n / 10))
export type Rear = 'camp' | 'rear' | 'blocked'
export type Recruitment = {
  detour?: { at: number; site: number; count: number; seconds: number; recovery: boolean }
  active: number
  progress: number
  produced: number
  change: null | { at: number; site: number; from: number; to: number }
  rear: Rear
  sent: number
  at: number
  forward: number
  destination: number
  back: number
  origin: Rear
}
export const initialSupply = (): Recruitment => ({
  active: 0,
  progress: 0,
  produced: 0,
  change: null,
  rear: 'camp',
  sent: 0,
  at: 0,
  forward: 0,
  destination: -1,
  origin: 'camp',
  back: 0,
})

// One productive training camp per site, including the home camp. A captured
// ruin has to be repaired by its new owner before it provides any service.
export function productionMask(view: BasinView, s: Side) {
  let mask = 0
  for (const a of view.buildings)
    if (
      a.kind === 'training' &&
      a.owner === s &&
      !a.vacant &&
      online(a) &&
      (a.site < 0 || view.sites[a.site]?.owner === s)
    )
      mask |= 1 << (a.site + 1)
  return mask
}
export const countBits = (n: number) => {
  let k = 0
  for (; n; n &= n - 1) k++
  return k
}

export class RecruitmentOffice {
  private mask = [0, 0]
  constructor(private b: Basin) {}
  refresh(s: Side) {
    const { game, teams } = this.b,
      r = teams[s].supply
    const mask = productionMask(this.b, s)
    if (mask !== this.mask[s]) {
      const diff = this.mask[s] ^ mask
      const next = countBits(mask)
      if (next !== r.active)
        r.change = {
          at: game.tick,
          site: diff & (diff - 1) ? -2 : Math.log2(diff) - 1,
          from: r.active,
          to: next,
        }
      if (next < r.active && r.change) this.b.record[s].setback = { ...r.change }
      this.mask[s] = mask
      r.active = next
    }
  }
  tick(s: Side) {
    this.refresh(s)
    this.b.disruption.recruit(s, this.mask[s])
    const { game, teams } = this.b,
      stored = game.army.reserves,
      r = teams[s].supply
    const cap = reserveSize(game.size)
    if (stored[s] >= cap) {
      r.progress = 0
      return
    }
    r.progress += income(game.size, r.active)
    if (r.progress >= FULL_RECRUIT) {
      r.produced++
      stored[s]++
      r.progress = stored[s] >= cap ? 0 : r.progress - FULL_RECRUIT
    }
  }

  // At wave time the spatial grid can still describe the previous step.
  // Test actual bodies at the exact arrival point before spending anything.
  clear(s: Side, p: Vec) {
    const e = foe(s),
      h = this.b.game.heroes[e]
    if (h.hp && dist2(h, p) < 200 ** 2) return false
    if (this.b.units(e).some((u) => u.hp && dist2(u, p) < 180 ** 2)) return false
    if (this.b.creatures.some((m) => m.hp && dist2(m, p) < 132 ** 2)) return false
    if (
      this.b.zones.some(
        (z) => z.owner !== s && z.left > 0 && !flight(z.kind) && z.kind !== 'ward' && affected(z, p, 12),
      )
    )
      return false
    // Even non-blocking workshops can completely obscure a new arrival.
    if (
      this.b.buildings.some(
        (q) =>
          q.hp &&
          q.span === undefined &&
          dist2(p, q) < (q.owner !== s && armedPost(q) ? shotRange(q.kind) : buildingRadius(q.kind) + 5) ** 2,
      )
    )
      return false
    const bounded = { ...p }
    contain(bounded, this.b, s)
    return dist2(bounded, p) < 0.01
  }
  private home(s: Side): Rear {
    return this.clear(s, CAMPS[s]) ? 'camp' : this.rear(s, 0) ? 'rear' : 'blocked'
  }
  preview(s: Side) {
    this.b.teams[s].supply.rear = this.home(s)
  }
  /** Only arrival pads need space between allies. Inspect live positions:
   * the combat grid predates this tick's movement and first arrivals. */
  private available(s: Side, p: Vec, used: Vec[]) {
    if (used.some((q) => dist2(q, p) < 16 ** 2)) return false
    if (this.b.game.growth) {
      const hero = this.b.game.heroes[s]
      if (hero.hp && dist2(hero, p) < 16 ** 2) return false
      if (this.b.units(s).some((u) => u.hp && dist2(u, p) < 16 ** 2)) return false
    }
    return this.clear(s, p)
  }
  // Reach the assembly grounds via one of the two home lanes. During a
  // siege search back towards the edge, never jump to the far side of a line.
  private rear(s: Side, i: number, used: Vec[] = []): Vec | undefined {
    const home = CAMPS[s]
    for (let j = 0; j < 100; j++) {
      const n = (i + j) % 100
      const p = {
        x: home.x - homeSign(s) * (59 + ((n >> 1) % 5) * 21),
        y: home.y + (n % 2 ? 1 : -1) * (282 + Math.floor(n / 10) * 20),
      }
      if (this.available(s, p, used)) return p
    }
    return undefined
  }

  // Pure placement. Matching a disrupted wave against the same safe pads
  // must not reserve a second slot, advance the clock or debit the store.
  private places(s: Side, due: number, lane: Rear, rally?: Vec, capacity?: number, reserved?: Vec[]) {
    const home = CAMPS[s],
      points: Vec[] = reserved?.slice() ?? [],
      front: number[] = []
    // A door substitutes for a legal pad on the same route. Keep the rear
    // lanes, paid-wave limit and forward split intact under siege.
    const door = (site: number) => {
      const post = this.b.buildings.find(a => a.site === site && a.kind === 'training' &&
        a.owner === s && !a.vacant && online(a))
      let n = 0
      return (fallback: Vec) => {
        while (post && n < 15) {
          const i = n++
          const end = {
            x: post.x + homeSign(s) * [0, 18, -18, 36, -36][i % 5],
            y: post.y + 41 + Math.floor(i / 5) * 18,
          }
          if (this.available(s, end, points)) return end
        }
        return fallback
      }
    }
    const local = door(-1)
    const remote = rally && door(this.b.sites.findIndex(q => q === rally))
    const max = rally ? Math.ceil((capacity ?? this.b.waveLimit(s)) / 2) : 0
    let forward = 0,
      back = 0,
      origin = lane
    for (let i = 0; i < due; i++) {
      let p: Vec | undefined
      for (let j = 0; j < (this.b.game.growth ? 40 : 8) && !p; j++) {
        const n = (i + j) % 40
        const x = (n % 5) * 19,
          y = Math.floor(n / 5) * 17
        if (rally && forward < max) {
          const end = { x: rally.x - homeSign(s) * (28 + x), y: rally.y + y - 56 }
          if (this.available(s, end, points)) {
            p = remote!(end)
            front.push(i)
            forward++
            break
          }
        }
        if (lane === 'camp') {
          const end = { x: home.x + homeSign(s) * (x - 30), y: home.y + (n % 2 ? 1 : -1) * (96 + y) }
          if (this.available(s, end, points)) p = local(end)
        }
      }
      if (!p) {
        p = this.rear(s, i, points)
        if (p) {
          origin = 'rear'
          back++
        }
      }
      if (!p) break
      points.push(p)
    }
    if (reserved?.length) points.splice(0, reserved.length)
    return { points, front, forward, back, origin }
  }

  firstBatch(s: Side, due: number) {
    return this.places(s, due, this.home(s))
  }

  plan(s: Side, due: number, normal: number | { ready: number; reserved: Vec[] } = due): Vec[] {
    const t = this.b.teams[s],
      r = t.supply,
      requested = this.b.rallyPoint(s)
    if (due && requested && keyVillage(requested)) this.b.land.safety.checkRally(requested, s)
    const rally = this.b.waveDestination(s, requested),
      lane = this.home(s)
    const { points, forward, back, origin } = this.places(s, due, lane, rally)
    // Isolate just the yard. Do not charge it for unfilled vacancies,
    // exhausted stock or an obstructed landing pad. Include any extra
    // first arrivals on the same beat before comparing paid placements.
    const full = waveMax(this.b.game.size, true)
    const possible = Math.min(typeof normal === 'number' ? normal : normal.ready, full)
    if (points.length < possible && this.b.waveLimit(s) < full) {
      const reserved = typeof normal === 'number' ? undefined : normal.reserved
      const base = this.places(s, possible, lane, rally, full, reserved)
      this.b.disruption.held(s, 'paid', base.points.length - points.length)
    }
    r.rear = lane
    if (due) {
      r.at = this.b.game.tick
      r.sent = points.length
      if (!rally && requested && points.length) {
        // Do not blame evacuation for a blocked spawn pad. Count just
        // those admitted soldiers who could have used a safe forward spot
        // if the flag itself offered staging. Compare the same front.
        const base = this.places(s, points.length, lane, requested)
        if (base.forward) {
          // Compare first arrival in the flag's Hold ring. A wide line
          // can defend a flag without every soldier reaching its center.
          const reach = guardRadius(this.b.formationSize(s))
          let extra = 0
          for (const i of base.front) {
            const p = points[i],
              pivot = waypoint(p, requested, this.b.freeze, this.b.journey?.walking?.breaches)
            const walk = Math.sqrt(dist2(p, pivot)) + Math.sqrt(dist2(pivot, requested))
            const offset = Math.max(reach, Math.sqrt(dist2(base.points[i], requested)))
            extra += Math.max(0, walk - offset) / 74
          }
          r.detour = {
            at: r.at,
            site: this.b.sites.indexOf(requested),
            count: base.forward,
            seconds: Math.round(extra / base.forward),
            recovery:
              requested.evacuation?.clear !== undefined && !requested.contested && this.clear(s, requested),
          }
        }
      }
      r.forward = forward
      r.destination = forward && rally ? this.b.sites.indexOf(rally) : -1
      r.origin = origin
      r.back = back
      if (forward) t.escort = false
    }
    return points
  }
}
