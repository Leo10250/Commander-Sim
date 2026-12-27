import type { BasinView, Structure } from './content'
import { CAMPS, FIELD, clamp, dist2, type Side, type Vec } from './model'
import { buildingRadius, fortification, isWater } from './map'
import { edgeOf, flatDistance, intersects, solid, type Section } from './rampart'

// Locomotion uses the physical collision tests at every step. Only when a
// perimeter cuts the route do we also need a shared, low-resolution cost field.
// Each field belongs to an objective (camp, flag, formation, construction site),
// never to one of the hundreds of soldiers using it.
const CELL = 24,
  COLS = Math.ceil(FIELD.width / CELL),
  ROWS = Math.ceil(FIELD.height / CELL),
  N = COLS * ROWS
const WALL = 255,
  UNREACHED = 65535
const xOf = (i: number) => ((i % COLS) + 0.5) * CELL
const yOf = (i: number) => (Math.floor(i / COLS) + 0.5) * CELL
const tile = (p: Vec) =>
  clamp(Math.floor(p.y / CELL), 1, ROWS - 2) * COLS + clamp(Math.floor(p.x / CELL), 1, COLS - 2)
const shifts = [-1, 1, -COLS, COLS, -COLS - 1, -COLS + 1, COLS - 1, COLS + 1]
type Flow = { cost: Uint16Array; next: Int16Array }
type Face = { p: Structure; e: Section }
class Routes {
  fees = new Uint8Array(N)
  fields = new Map<number, Flow>()
  constructor(v: BasinView, s: Side) {
    const at = { x: 0, y: 0 }
    for (let i = 0; i < N; i++) {
      at.x = xOf(i)
      at.y = yOf(i)
      if (
        at.x < 34 ||
        at.y < 34 ||
        at.x > FIELD.width - 34 ||
        at.y > FIELD.height - 34 ||
        isWater(at, v.freeze) ||
        CAMPS.some((c) => dist2(c, at) < 79 ** 2)
      )
        this.fees[i] = WALL
    }
    for (const p of v.buildings) {
      if (!solid(p) || !fortification(p.kind) || (p.kind === 'gate' && p.owner === s)) continue
      const edge = edgeOf(p)
      const r = edge ? edge.len / 2 + 24 : buildingRadius(p.kind) + 10
      const fee = p.owner === s ? WALL : p.hp < p.max * 0.32 ? 12 : p.kind === 'gate' ? 39 : 92
      for (let y = Math.max(0, Math.floor((p.y - r) / CELL)); y <= Math.min(ROWS - 1, (p.y + r) / CELL); y++) {
        for (
          let x = Math.max(0, Math.floor((p.x - r) / CELL));
          x <= Math.min(COLS - 1, (p.x + r) / CELL);
          x++
        ) {
          const i = y * COLS + x
          at.x = xOf(i)
          at.y = yOf(i)
          if (edge ? flatDistance(edge, at) < 22 ** 2 : dist2(p, at) < r * r)
            this.fees[i] = Math.max(this.fees[i], fee)
        }
      }
    }
  }
  // Expand in integer travel costs. Crossing an enemy section represents time
  // spent attacking, never permission to walk through one.
  flow(destination: Vec) {
    const goal = tile(destination)
    let found = this.fields.get(goal)
    if (found) return found
    const cost = new Uint16Array(N).fill(UNREACHED),
      next = new Int16Array(N)
    const buckets: number[][] = []
    const first = (buckets[0] = [] as number[])
    for (let radius = 0; !first.length && radius <= 6; radius++) {
      for (let y = -radius; y <= radius; y++)
        for (let x = -radius; x <= radius; x++) {
          if (Math.max(Math.abs(x), Math.abs(y)) !== radius) continue
          const cell = goal + y * COLS + x
          if (this.fees[cell] === 0) {
            first.push(cell)
            cost[cell] = 0
          }
        }
    }
    for (let d = 0; d < buckets.length; d++) {
      const bucket = buckets[d]
      if (!bucket) continue
      for (const u of bucket) {
        if (cost[u] !== d) continue
        for (let k = 0; k < 8; k++) {
          const v = u + shifts[k],
            fee = this.fees[v]
          if (fee === WALL) continue
          const alt = d + (k < 4 ? 5 : 7) + fee
          if (alt >= cost[v]) continue
          cost[v] = alt
          next[v] = u
          ;(buckets[alt] ??= []).push(v)
        }
      }
    }
    found = { cost, next }
    if (this.fields.size >= 40) this.fields.delete(this.fields.keys().next().value!)
    this.fields.set(goal, found)
    return found
  }
  step(from: Vec, to: Vec, barriers: Face[], s: Side): Vec {
    const f = this.flow(to)
    const here = tile(from)
    let at = here
    // If pushed against a face, recover onto this side of the grid.
    if (this.fees[here] === WALL) {
      let best = Infinity
      for (const delta of shifts) {
        const next = here + delta
        if (this.fees[next] === WALL) continue
        const candidate = { x: xOf(next), y: yOf(next) }
        if (barriers.some(({ p, e }) => p.owner === s && !e.gate && intersects(e, from, candidate, 5))) continue
        const d = f.cost[next] * 1.4 + Math.hypot(xOf(next) - from.x, yOf(next) - from.y)
        if (d < best) {
          best = d
          at = next
        }
      }
    }
    if (!f.next[at]) return to
    const ahead = f.next[at]
    if (here !== at) return { x: xOf(at), y: yOf(at) }
    at = ahead
    if (f.next[at] && this.fees[at] === 0 && f.next[at] - at === at - here) at = f.next[at]
    return { x: xOf(at), y: yOf(at) }
  }
}

export class Navigation {
  private walls: Face[] = []
  private old = ''
  private routes: (Routes | undefined)[] = []
  constructor(private v: BasinView) {}
  refresh() {
    let sig = this.v.freeze ? 'i' : 'r',
      active = false
    for (let i = 0; i < this.v.buildings.length; i++) {
      const p = this.v.buildings[i]
      if (!solid(p) || !fortification(p.kind)) continue
      if (p.span !== undefined) active = true
      sig += ':' + i + ',' + p.kind + ',' + p.owner + ',' + (p.span ?? -1) + ',' + Number(p.hp < p.max * 0.32)
    }
    if (sig === this.old) return
    this.old = sig
    this.walls = []
    this.routes = []
    if (active)
      for (const p of this.v.buildings) {
        const e = edgeOf(p)
        if (e && solid(p)) this.walls.push({ e, p })
      }
  }
  cuts(from: Vec, to: Vec, s: Side, near = Infinity) {
    for (const { p, e } of this.walls) {
      if (!p.hp || (p.owner === s && e.gate)) continue
      if (flatDistance(e, from) > near * near) continue
      if (intersects(e, from, to, 13)) return true
    }
    return false
  }
  walk(from: Vec, to: Vec, s: Side, shared = to) {
    if (!this.walls.length || !this.cuts(from, to, s)) return to
    const route = (this.routes[s] ??= new Routes(this.v, s))
    // A formation near a gate straddles the wall. Its individual offsets
    // must not build a new field per soldier or pull allies back outside.
    if (shared !== to && dist2(from, shared) < 125 ** 2 && !this.cuts(from, shared, s)) return shared
    return route.step(from, shared, this.walls, s)
  }
  get active() {
    return !!this.walls.length
  }
}
