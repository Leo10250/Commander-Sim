import {
  BUILDINGS,
  FERRY_TIME,
  TYPES,
  type BasinView,
  type Destination,
  type Share,
  type Structure,
} from './content'
import {
  boardingQuorum,
  boardingRange,
  crossingPlan,
  FERRY_SITE,
  holdLimit,
  landingTarget,
  seats,
} from './ferry'
import {
  aroundAllies,
  BANK,
  buildingRadius,
  crossingWidth,
  fortification,
  hasCamp,
  FROST,
  PIERS,
  waypoint,
} from './map'
import {atlas, riverRoutes} from './atlas'
import { BORDERLANDS_FIELD, clamp, dist2, FIELD, foe, homeBank, MID, type Side, type Unit, type Vec } from './model'
import { Navigation } from './navigation'
import { edgeOf, inside, intersects, layout, solid } from './rampart'

export type PassageReason =
  | 'claim'
  | 'contested'
  | 'busy'
  | 'slots'
  | 'empty'
  | 'target'
  | 'share'
  | 'party'
  | 'capacity'
export type Passage<U extends Unit = Unit> = {
  pier: Side
  slot: number
  post: number
  serial: number
  raised: number
  stamp?: number
  party: U[]
  ids: number[]
  quorum: number
  landing: Vec
  reason: PassageReason | null
}

// A route comparison names one actual squad. The walking alternative must
// commit this party too. Custom T orders and the F/B crossing keep their own
// selection rules. No grabbing a convenient guard at another post.
export function passage<U extends Unit>(
  v: BasinView,
  s: Side,
  units: U[],
  goal: Destination,
  slot: number,
  share: Share,
  busy: (u: U) => boolean = (u) => !!u.busy,
  possessed = -1,
  distance?: (u: U, to: Vec) => number,
): Passage<U> {
  const target = v.buildings[goal.post]
  const pier = target ? (target.x < MID.x ? 1 : 0) : homeBank(s)
  const plan = crossingPlan(v, s, units, pier, busy, false, distance)
  const { party, post, landing } = plan
  const group = plan.slot + 1
  const selected = new Set(party)
  const ids: number[] = []
  let whole = 0
  for (let i = 0; i < units.length; i++) {
    const u = units[i]
    if (selected.has(u)) ids.push(i)
    if (u.group === group && (u.hp || i === possessed)) whole++
  }
  let reason = plan.reason as PassageReason | null
  if (!target?.serial || goal.mission !== 'raid' || post !== goal.post || dist2(goal, target) > 4 ** 2)
    reason = 'target'
  else if (share !== 15) reason = 'share'
  else if (!reason && group !== slot) reason = 'party'
  else if (!reason && whole > seats) reason = 'capacity'
  else if (!reason && v.teams[s].squads[group - 1] && whole !== party.length) reason = 'party'
  return {
    pier,
    slot: group,
    post,
    serial: v.buildings[post]?.serial ?? 0,
    party,
    ids,
    raised: v.sites[FERRY_SITE].raisedAt ?? 0,
    stamp: v.teams[s].squads[group - 1]?.ordered,
    quorum: boardingQuorum(party.length),
    landing,
    reason,
  }
}

// A compact invalidation hint for reviewed orders. Host validation of the
// target, site and party remains independent. Match the wire coordinate grid
// and the same damage band that dirties Navigation.
export function routeKey(v: BasinView, include?: (post: Structure) => boolean) {
  let key = v.freeze ? 1 : 0
  const mix = (n: number) => {
    key = Math.imul(key ^ n, 16777619)
  }
  // The quiver ford opens independently of the seasonal freeze. Use its
  // position from the reviewed frame, keeping the countdown out of orders.
  if (!hasCamp(v, 0)) mix(-1)
  if (!hasCamp(v, 1)) mix(-2)
  const ice = v.journey?.wealth?.frost.ice
  if (ice) mix(-ice.y)
  for(const span of v.journey?.walking?.breaches??[])mix(span.y)
  if (v.journey?.road?.felled.length) mix(v.journey.road.felled.length)
  for (let i = 0; i < v.buildings.length; i++) {
    const p = v.buildings[i]
    if (!solid(p) || !fortification(p.kind) || (include && !include(p))) continue
    mix(i + 1)
    mix(p.serial ?? 0)
    mix(BUILDINGS.indexOf(p.kind))
    mix(p.owner)
    mix(p.site)
    mix(p.span ?? -1)
    mix(Math.round(p.x * 1000))
    mix(Math.round(p.y * 1000))
    mix(Number(p.hp < p.max * 0.32))
  }
  return key >>> 0
}

export type Leg = {
  points: Vec[]
  seconds?: number
  range?: [number, number]
  crossing?: number
  detour: boolean
  risk?: 'breach' | 'blocked' | 'thaw' | 'hostiles' | 'army'
  frostLeft?: number
}
export type RouteChoice = {
  walk: Leg
  ferry?: {
    gather: Leg
    board: number
    onward: Leg
    total?: number
    range?: [number, number]
    recommended: boolean
    landing: Vec
    quorum: number
    /** Currently within boarding range, before any order. */
    waiting: number
  }
}

const point = ({ x, y }: Vec): Vec => ({ x, y })
const gap = (a: Vec, b: Vec) => Math.sqrt(dist2(a, b))
const speed = (u: Unit) => TYPES[u.kind!].speed * 74
const inRange = (u: Unit, target?: Structure) =>
  target ? Math.max(112, TYPES[u.kind!].reach + buildingRadius(target.kind)) : 112
const blocked = (a: Vec, z: Vec): Leg => ({ points: [point(a), point(z)], risk: 'blocked', detour: false })

// Is a hostile obstacle in this part of the path? A cost field may lead
// through a weak gate. It never supplies a price in seconds for destroying it.
function hits(p: Structure, a: Vec, z: Vec) {
  const face = edgeOf(p)
  if (face) return intersects(face, a, z, 6)
  const x = z.x - a.x,
    y = z.y - a.y
  const t = clamp(((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1), 0, 1)
  return (a.x + x * t - p.x) ** 2 + (a.y + y * t - p.y) ** 2 < (buildingRadius(p.kind) + 5) ** 2
}

function bridge(a: Vec, z: Vec, freeze: boolean) {
  if ((a.x - MID.x) * (z.x - MID.x) > 0) return
  const pos = (MID.x - a.x) / (z.x - a.x || 1)
  const y = a.y + (z.y - a.y) * pos
  return freeze && Math.abs(y - FROST) < 65
    ? FROST
    : riverRoutes().find((c) => Math.abs(y - c) < crossingWidth(c))
}

// Cheap individual estimates select the median traveller (55% at the
// pier). Only that lead route queries the collision field, independent
// of the size of the force. Formation offsets and fighting are unknown.
function distance(from: Vec, to: Vec, v: BasinView, air: boolean) {
  if (air) return gap(from, to)
  let pos = from,
    d = 0
  for (let i = 0; i < 5; i++) {
    const next = waypoint(pos, to, v.freeze, v.journey?.walking?.breaches)
    d += gap(pos, next)
    if (next === to) return d
    pos = next
  }
  return d + gap(pos, to)
}

function trace(
  v: BasinView,
  nav: Navigation,
  s: Side,
  to: Vec,
  post: number | 'pier',
  party: Unit[],
  quorum: number,
  fordLeft?: number,
  launch?: Vec,
): Leg {
  const site = post === 'pier' ? undefined : v.buildings[post]
  const times = party
    .map((u) => {
      const at = launch ?? u
      const radius = post === 'pier' ? boardingRange : inRange(u, site)
      const d = distance(at, to, v, TYPES[u.kind!].air)
      return { u, d, at, sec: Math.max(0, d - radius) / speed(u) }
    })
    .sort((a, b) => a.sec - b.sec)
  const leader = times[quorum - 1]
  if (!leader) return blocked(launch ?? party[0] ?? to, to)
  const { at, u } = leader
  const cursor = point(at)
  const out: Leg = { points: [point(at)], detour: false }
  const air = TYPES[u.kind!].air
  let d = 0
  const hostile = air
    ? []
    : v.buildings.filter((p, i) => i !== post && p.owner !== s && solid(p) && fortification(p.kind))
  // Copy the walker. aroundAllies retains a per-walker detour and a
  // preview must never consume a live soldier's steering history.
  // Allow a corner-to-corner march plus a river or wall detour.
  const maxSteps = Math.ceil((FIELD.width + FIELD.height) / 24)
  for (let n = 0; n < maxSteps && dist2(cursor, to) > 1; n++) {
    const via = air ? to : waypoint(cursor, to, v.freeze, v.journey?.walking?.breaches)
    const path = air ? via : nav.walk(cursor, via, s, to)
    const steer = air ? path : aroundAllies(cursor, path, v, s)
    if (steer !== via) out.detour = true
    const length = gap(cursor, steer)
    if (length < 0.01) break
    const k = Math.min(24 / length, 1)
    const next = { x: cursor.x + (steer.x - cursor.x) * k, y: cursor.y + (steer.y - cursor.y) * k }
    if (hostile.some((p) => hits(p, cursor, next))) {
      out.points.push(next, point(to))
      out.risk = 'breach'
      return out
    }
    d += gap(cursor, next)
    if (!air) out.crossing ??= bridge(cursor, next, v.freeze)
    if (out.crossing !== undefined && out.frostLeft === undefined) {
      if (out.crossing === FROST && v.freeze && v.event?.name === 'freeze' && v.event.active && v.event.remaining === 0)
        out.frostLeft = Math.max(0, Math.floor(v.event.left))
      else if (out.crossing === v.journey?.wealth?.frost.ice?.y && fordLeft !== undefined)
        out.frostLeft = fordLeft
      if (out.frostLeft !== undefined && out.frostLeft <= (d + BANK) / speed(u) + 1) out.risk = 'thaw'
    }
    // Keep the turns, avoid stamping every sample as a map vertex.
    const points = out.points
    if (points.length > 1) {
      const a = points[points.length - 2],
        z = points[points.length - 1]
      if (gap(a, next) + 0.05 >= gap(a, z) + gap(z, next)) points.pop()
    }
    points.push(next)
    Object.assign(cursor, next)
  }
  if (dist2(cursor, to) > 1) return blocked(at, to)
  if (out.risk) return out
  const sec = Math.max(0, leader.sec + (d - leader.d) / speed(u))
  out.seconds = Math.ceil(sec)
  // The lead may hit a yard while the column is still filing through a
  // single gap. First impact preceded half-party arrival by up to twelve
  // seconds in the gate calibration. Do not promise a clear-road ETA.
  const throughGap = hostile.some((p) => {
    const wall = p.span !== undefined && layout(p.site, p.owner)
    return wall && inside(wall, at) !== inside(wall, to)
  })
  const spread = times[Math.floor(0.75 * times.length)].sec - times[Math.floor(0.25 * times.length)].sec
  if (out.seconds > 0 && (throughGap || out.detour || spread > 4)) {
    out.range = [
      Math.max(0, Math.floor(sec * 0.87)),
      Math.ceil(sec * 1.18 + (throughGap ? 12 : out.detour ? 2 : 0)),
    ]
  }
  return out
}

// Independently moving packs should not trigger a fresh path search. Mark
// the nearby cells of each cached leg once. A live creature needs one lookup,
// even during a late horde. There is no ground march between ferry piers.
const cell = 64,
  stride = Math.ceil(BORDERLANDS_FIELD.width / cell) + 2
const tile = (p: Vec) => Math.floor(p.x / cell) + Math.floor(p.y / cell) * stride
type Corridor = { cells: Map<number, number>; key?: number; projection?: RouteChoice }
const corridors = new WeakMap<RouteChoice, Corridor>()
function corridor(route: RouteChoice) {
  const existing = corridors.get(route)
  if (existing) return existing
  const cells = new Map<number, number>()
  const mark = (leg: Leg, bit: number) => {
    if (leg.risk) return
    for (let i = 0; i < leg.points.length; i++) {
      const a = leg.points[i - 1] ?? leg.points[i],
        z = leg.points[i]
      const n = Math.max(1, Math.ceil(gap(a, z) / (cell / 2)))
      for (let j = 1; j <= n; j++) {
        const t = tile({ x: a.x + ((z.x - a.x) * j) / n, y: a.y + ((z.y - a.y) * j) / n })
        for (let y = -1; y <= 1; y++)
          for (let x = -1; x <= 1; x++) {
            const key = t + y * stride + x
            cells.set(key, (cells.get(key) ?? 0) | bit)
          }
      }
    }
  }
  mark(route.walk, 1)
  if (route.ferry) {
    mark(route.ferry.gather, 2)
    mark(route.ferry.onward, 4)
  }
  const value: Corridor = { cells }
  corridors.set(route, value)
  return value
}

function threatened(v: BasinView, choice: RouteChoice, party: Unit[], enemy?: readonly Unit[]): RouteChoice {
  // Wild creatures do not select flying infantry as targets.
  const ground = v.creatures.length && party.some((u) => !TYPES[u.kind!].air)
  if (!ground && !enemy?.length) return choice
  const area = corridor(choice)
  let danger = 0,
    guards = 0
  if (ground)
    for (const m of v.creatures) {
      if (!m.hp) continue
      if (m.kind === 'guard') guards |= area.cells.get(tile(m)) ?? 0
      else danger |= area.cells.get(tile(m)) ?? 0
      if (danger === (choice.ferry ? 7 : 1)) break
    }
  // Use public bodies only. A force comparable to the travelers in the
  // corridor can stop an expedition altogether. Do not infer its orders,
  // simulate a winner or charge the land part for a fight on the water.
  let army = 0
  if (enemy?.length) {
    const limit = Math.max(4, party.length)
    let walk = 0,
      pier = 0,
      far = 0
    for (const u of enemy) {
      if (!u.hp) continue
      const mask = area.cells.get(tile(u))
      if (!mask) continue
      if (mask & 1 && ++walk >= limit) army |= 1
      if (mask & 2 && ++pier >= limit) army |= 2
      if (mask & 4 && ++far >= limit) army |= 4
      if (army === (choice.ferry ? 7 : 1)) break
    }
  }
  const key = danger | (guards << 3) | (army << 6)
  if (!key) return choice
  if (area.key === key && area.projection) return area.projection
  const warn = (leg: Leg, bit: number): Leg => {
    if (army & bit) return { ...leg, seconds: undefined, range: undefined, risk: 'army' }
    if (danger & bit) return { ...leg, seconds: undefined, range: undefined, risk: 'hostiles' }
    // Stationary sentries stay at their flag. Keep a travel window for a
    // brief skirmish there. A mobile pack may break the whole formation.
    if (guards & bit && leg.seconds !== undefined) {
      const [low, high] = leg.range ?? [Math.floor(leg.seconds * 0.87), leg.seconds]
      return { ...leg, range: [low, high + 6], risk: 'hostiles' }
    }
    return leg
  }
  const result = { ...choice, walk: warn(choice.walk, 1) }
  const f = choice.ferry
  if (f && (danger | army) & 6) {
    result.ferry = {
      ...f,
      gather: warn(f.gather, 2),
      onward: warn(f.onward, 4),
      total: undefined,
      range: undefined,
      recommended: false,
    }
  } else if (f && guards & 6) {
    const gather = warn(f.gather, 2),
      onward = warn(f.onward, 4)
    const boat = (result.ferry = { ...f, gather, onward })
    if (f.total !== undefined) {
      boat.range = ferryRange(gather, onward)
      boat.recommended = f.recommended && boat.range[1] < (choice.walk.range?.[0] ?? choice.walk.seconds!)
    }
  }
  area.key = key
  area.projection = result
  return result
}

function ferryRange(gather: Leg, onward: Leg): [number, number] {
  const [lo, hi] = gather.range ?? [gather.seconds!, gather.seconds!]
  const [min, max] = onward.range ?? [onward.seconds!, onward.seconds!]
  return [lo + FERRY_TIME + min, hi + FERRY_TIME + max]
}

function matched(v: BasinView, s: Side, goal: Destination, party: Unit[], p?: Passage): p is Passage {
  if (!p || p.reason || p.post !== goal.post || goal.mission !== 'raid' || !party.length) return false
  const post = v.buildings[p.post],
    site = v.sites[FERRY_SITE]
  if (
    !post ||
    post.serial !== p.serial ||
    dist2(goal, post) > 4 ** 2 ||
    landingTarget(v, s, p.pier) !== p.post ||
    dist2(p.landing, PIERS[foe(p.pier)]) > 0 ||
    site.owner !== s ||
    site.contested ||
    v.teams[s].sailing ||
    (site.raisedAt ?? 0) !== p.raised ||
    p.stamp !== v.teams[s].squads[p.slot - 1]?.ordered
  )
    return false
  const members = new Set(p.party)
  return members.size === party.length && party.every((u) => members.delete(u))
}

export class RouteAtlas {
  private world = -1
  private revision?: number
  private nav?: Navigation
  private cache = new Map<string, RouteChoice>()

  compare(
    v: BasinView,
    s: Side,
    goal: Destination,
    party: Unit[],
    p?: Passage,
    enemy?: readonly Unit[],
    tick?: number,
  ): RouteChoice {
    if (!party.length || party.some((u) => !u.hp || !u.kind)) return { walk: blocked(goal, goal) }
    const revision = routeKey(v)
    if (this.world !== atlas.key || this.revision !== revision || !this.nav) {
      // A Frame is replaced between paints. Keep only the obstacle view,
      // never references into old armies or live, mutating wall records.
      const buildings = v.buildings.filter((b) => solid(b) && fortification(b.kind)).map((b) => ({ ...b }))
      const breaches = v.journey?.walking?.breaches.map(({y})=>({y})) ?? []
      const journey = v.journey ? {
        founded:v.journey.founded, realms:!!v.journey.realms, peaceAt:v.journey.peaceAt, walking:{breaches},
      } : undefined
      this.nav = new Navigation({ buildings, freeze: v.freeze, journey })
      this.nav.refresh()
      this.world = atlas.key
      this.revision = revision
      this.cache.clear()
    }
    const plan = matched(v, s, goal, party, p) ? p : undefined
    const pier = plan && PIERS[plan.pier]
    const waiting = pier ? party.filter((u) => dist2(u, pier) < boardingRange ** 2).length : 0
    const frost = v.freeze && v.event?.name === 'freeze' && v.event.remaining === 0 ? Math.floor(v.event.left) : -1
    const ice = v.journey?.wealth?.frost.ice
    const fordLeft = ice && tick !== undefined ? Math.max(0, Math.floor((ice.until - tick) / 60)) : undefined
    // Re-evaluate legality every frame. Rebuild geometry only for changes in
    // route, crossing, target, posture or a meaningful movement of the party.
    const target = v.buildings[goal.post]
    const key = [
      s,
      goal.mission,
      goal.post,
      goal.site,
      target?.serial,
      goal.x,
      goal.y,
      plan?.pier,
      waiting,
      frost,
      fordLeft,
      ...party.map((u) => u.kind + '/' + Math.round(u.x / 32) + '/' + Math.round(u.y / 32)),
    ].join(',')
    const old = this.cache.get(key)
    if (old) return threatened(v, old, party, enemy)
    const half = Math.ceil(party.length / 2)
    const walk = trace(v, this.nav, s, goal, goal.post, party, half, fordLeft)
    const choice: RouteChoice = { walk }
    if (plan && pier) {
      // Boarding uses a strict radius and the actual number present.
      // Already meeting quorum never requires a walk to the pier center.
      const gather: Leg =
        waiting >= plan.quorum
          ? { points: [point(pier)], seconds: 0, detour: false }
          : trace(v, this.nav, s, pier, 'pier', party, plan.quorum, fordLeft)
      if (gather.seconds === 0 && waiting < plan.quorum) gather.seconds = 1
      const onward = trace(v, this.nav, s, goal, goal.post, party, half, fordLeft, plan.landing)
      if (gather.seconds !== undefined && gather.seconds + FERRY_TIME > holdLimit / 60) {
        gather.risk = 'blocked'
        delete gather.seconds
        delete gather.range
      }
      const total =
        gather.seconds !== undefined && onward.seconds !== undefined
          ? gather.seconds + FERRY_TIME + onward.seconds
          : undefined
      const ferry: NonNullable<RouteChoice['ferry']> = {
        gather,
        board: FERRY_TIME,
        onward,
        total,
        landing: point(plan.landing),
        quorum: plan.quorum,
        waiting,
        recommended: total !== undefined && walk.seconds !== undefined && total + 2 <= walk.seconds,
      }
      if (total !== undefined && (gather.range || onward.range)) {
        ferry.range = ferryRange(gather, onward)
        ferry.recommended = ferry.recommended && ferry.range[1] < (walk.range?.[0] ?? walk.seconds!)
      }
      choice.ferry = ferry
    }
    if (this.cache.size >= 16) this.cache.delete(this.cache.keys().next().value!)
    this.cache.set(key, choice)
    return threatened(v, choice, party, enemy)
  }
}
