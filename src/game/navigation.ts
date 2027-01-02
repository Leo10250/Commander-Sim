import type { BasinView, Structure } from './content'
import { atlas, iceFord, onFieldResize, travelFactor } from './atlas'
import { landmarks, landscapeVersion, terrainBlocked } from './landscape'
import { CAMPS, FIELD, MID, clamp, dist2, foe, type Side, type Vec } from './model'
import { buildingRadius, fortification, hasCamp, isWater, waypoint } from './map'
import {
  edgeOf,
  flatDistance,
  inside,
  intersects,
  layout,
  solid,
  type Circuit,
  type Section,
} from './rampart'

// Locomotion uses physical collision tests at every step. Long marches,
// blocked paths and sieges share a low-resolution cost field.
// Each field belongs to an objective (camp, flag, formation, construction site),
// never to one of the hundreds of soldiers using it.
const CELL = 24
let COLS = Math.ceil(FIELD.width / CELL),
  ROWS = Math.ceil(FIELD.height / CELL),
  N = COLS * ROWS
const DAMAGED_WALL = 12,
  WALL = 255,
  UNREACHED = 65535
const xOf = (i: number) => ((i % COLS) + 0.5) * CELL
const yOf = (i: number) => (Math.floor(i / COLS) + 0.5) * CELL
const tile = (p: Vec) =>
  clamp(Math.floor(p.y / CELL), 1, ROWS - 2) * COLS + clamp(Math.floor(p.x / CELL), 1, COLS - 2)
const neighbors = () => [-1, 1, -COLS, COLS, -COLS - 1, -COLS + 1, COLS - 1, COLS + 1]
let shifts = neighbors()
onFieldResize(() => {
  COLS = Math.ceil(FIELD.width / CELL)
  ROWS = Math.ceil(FIELD.height / CELL)
  N = COLS * ROWS
  shifts = neighbors()
})
// The largest travel increment is 92 + 7. Keep one ring of FIFO buckets
// and expand lazily only up to the requested origin, preserving tie order.
const BUCKETS = 100
// Store one of eight directions per tile. Absolute tile indices exceed
// 16 bits on the large map, and each army can cache many such fields.
type Flow = { cost: Uint16Array; next: Uint8Array; buckets: number[][]; low: number; high: number }
type Face = { p: Structure; e: Section; left: number; right: number; top: number; bottom: number }
type Terrain = Pick<BasinView, 'buildings' | 'freeze'> & {
  journey?: { founded?: boolean; realms?: boolean; peaceAt?: number; walking?: { breaches: {y:number}[] } }
}
const terrain: Uint8Array[] = []
let terrainSeed = ''
class Routes {
  fees = new Uint8Array(N)
  fields = new Map<number, Flow>()
  private limit: number
  constructor(v: Terrain, s?: Side, private bypass = false) {
    // Keep enough fields for every fixed work destination plus moving
    // objectives. A single large maintenance pass otherwise evicts itself.
    this.limit = 40 + v.buildings.length
    const at = { x: 0, y: 0 }
    const season = Number(v.freeze)
    const home = hasCamp(v, 0), rival = hasCamp(v, 1)
    const seed = atlas.key + (v.journey ? '/'+landscapeVersion()+'/'+iceFord+'/'+Number(home)+Number(rival) : '')
    if (terrainSeed !== seed) {
      terrainSeed = seed
      terrain.length = 0
    }
    if (!terrain[season]) {
      for (let i = 0; i < N; i++) {
        at.x = xOf(i)
        at.y = yOf(i)
        if (
          at.x < 34 ||
          at.y < 34 ||
          at.x > FIELD.width - 34 ||
          at.y > FIELD.height - 34 ||
          isWater(at, v.freeze) ||
          (home && dist2(CAMPS[0], at) < 79 ** 2) || (rival && dist2(CAMPS[1], at) < 79 ** 2)
        )
          this.fees[i] = WALL
        else if (v.journey) {
          // Base 5 plus the fee approximates travel time on road, field and woods.
          const speed = travelFactor(at)
          this.fees[i] = speed > 1 ? 0 : speed < 1 ? 3 : 1
        }
      }
      if (v.journey) for (const p of landmarks()) {
        const r = p.r + CELL / 2
        const right = Math.min(COLS - 1, (p.x + r) / CELL)
        const bottom = Math.min(ROWS - 1, (p.y + r) / CELL)
        for (let y = Math.max(0, Math.floor((p.y - r) / CELL)); y <= bottom; y++)
          for (let x = Math.max(0, Math.floor((p.x - r) / CELL)); x <= right; x++) {
            const i = y * COLS + x
            if ((xOf(i) - p.x) ** 2 + (yOf(i) - p.y) ** 2 < r * r) this.fees[i] = WALL
          }
      }
      terrain[season] = this.fees.slice()
    } else this.fees.set(terrain[season])
    for (const breach of v.journey?.walking?.breaches ?? []) {
      const r = 64 + CELL / 2
      for (let y = Math.floor((breach.y - r) / CELL); y <= (breach.y + r) / CELL; y++)
        this.fees.fill(WALL, y * COLS + Math.floor((MID.x - 30) / CELL), y * COLS + 1 + Math.floor((MID.x + 30) / CELL))
    }
    // Unaffiliated creatures can attack either army's fortifications.
    if(s===undefined)return
    for (const p of v.buildings) {
      if (!solid(p) || !fortification(p.kind) || (p.kind === 'gate' && p.owner === s)) continue
      const edge = edgeOf(p)
      const r = edge ? edge.len / 2 + 24 : buildingRadius(p.kind) + 10
      const fee = p.owner === s || (this.bypass && edge) ? WALL :
        p.hp < p.max * 0.32 ? DAMAGED_WALL : p.kind === 'gate' ? 39 : 92
      for (
        let y = Math.max(0, Math.floor((p.y - r) / CELL));
        y <= Math.min(ROWS - 1, (p.y + r) / CELL);
        y++
      ) {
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
  // A remote breach need not discard work on the other bank. Preserve a
  // search only if no changed tile was in its goal ring or reached frontier,
  // including previously impassable walls bordering an expanded tile.
  reuse(old: Routes) {
    if (old.fees.length !== N) return
    const changed: number[] = []
    for (let i = 0; i < N; i++) if (this.fees[i] !== old.fees[i]) changed.push(i)
    if (!changed.length) {
      this.fields = old.fields
      return
    }
    for (const [goal, field] of old.fields) {
      if (
        changed.some((i) => {
          const d = goal - i
          if (Math.abs(d) <= 6 * COLS + 6 && Math.abs(d - Math.round(d / COLS) * COLS) <= 6) return true
          if (field.cost[i] !== UNREACHED) return true
          return old.fees[i] === WALL && shifts.some((j) => field.cost[i + j] < field.low)
        })
      )
        continue
      this.fields.set(goal, field)
    }
  }
  // Expand in integer travel costs. Crossing an enemy section represents time
  // spent attacking, never permission to walk through one.
  flow(destination: Vec) {
    const goal = tile(destination)
    let found = this.fields.get(goal)
    if (found) return found
    const cost = new Uint16Array(N).fill(UNREACHED),
      next = new Uint8Array(N)
    const buckets: number[][] = []
    const first = (buckets[0] = [] as number[])
    for (let radius = 0; !first.length && radius <= 6; radius++) {
      for (let y = -radius; y <= radius; y++)
        for (let x = -radius; x <= radius; x++) {
          if (Math.max(Math.abs(x), Math.abs(y)) !== radius) continue
          const cell = goal + y * COLS + x
          if (this.fees[cell] < DAMAGED_WALL) {
            first.push(cell)
            cost[cell] = 0
          }
        }
    }
    found = { cost, next, buckets, low: 0, high: 0 }
    if (this.fields.size >= this.limit) this.fields.delete(this.fields.keys().next().value!)
    this.fields.set(goal, found)
    return found
  }
  private settle(f: Flow, at: number) {
    const { cost, next, buckets } = f
    while (f.low <= f.high && f.low <= cost[at]) {
      const d = f.low++,
        bucket = buckets[d % BUCKETS]
      if (!bucket || !bucket.length) continue
      for (let i = 0; i < bucket.length; i++) {
        const u = bucket[i]
        if (cost[u] !== d) continue
        for (let k = 0; k < 8; k++) {
          const v = u + shifts[k],
            fee = this.fees[v]
          if (fee === WALL) continue
          const alt = d + (k < 4 ? 5 : 7) + fee
          if (alt >= cost[v]) continue
          cost[v] = alt
          next[v] = k + 1
          if (alt > f.high) f.high = alt
          ;(buckets[alt % BUCKETS] ??= []).push(v)
        }
      }
      bucket.length = 0
    }
  }
  step(from: Vec, to: Vec, barriers: Face[], s?: Side): Vec {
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
        if (barriers.some(({ p, e }) => (p.owner === s ? !e.gate : this.bypass) && intersects(e, from, candidate, 5)))
          continue
        this.settle(f, next)
        const d = f.cost[next] * 1.4 + Math.hypot(xOf(next) - from.x, yOf(next) - from.y)
        if (d < best) {
          best = d
          at = next
        }
      }
    } else this.settle(f, here)
    if (!f.next[at]) return to
    if (here !== at) return { x: xOf(at), y: yOf(at) }
    const direction = f.next[at], step = -shifts[direction - 1]
    at += step
    if (f.next[at] === direction && this.fees[at] < DAMAGED_WALL) at += step
    return { x: xOf(at), y: yOf(at) }
  }
}

export class Navigation {
  private walls: Face[] = []
  private sealed: Circuit[][] = [[], []]
  private old = ''
  private routes: (Routes | undefined)[] = []
  private wild?: Routes
  private groundKey = ''
  constructor(private v: Terrain) {}
  // Path fields are demand-built from the terrain, fortifications and
  // breaches. Avoid reusing a field from the opening layout on resume.
  resetAfterLoad() {
    this.old = this.groundKey = ''
    this.routes = []
    this.wild = undefined
    this.refresh()
  }
  refresh() {
    let sig = atlas.key + (this.v.freeze ? 'i' : 'r'),
      active = false
    if(this.v.journey){
      sig+=':'+landscapeVersion()+'/'+iceFord+'/'+Number(hasCamp(this.v, 0))+Number(hasCamp(this.v, 1))
      for(const gap of this.v.journey.walking?.breaches??[])sig+='~'+gap.y
    }
    if(sig!==this.groundKey){
      this.groundKey=sig
      this.wild=undefined
    }
    for (let i = 0; i < this.v.buildings.length; i++) {
      const p = this.v.buildings[i]
      if (!solid(p) || !fortification(p.kind)) continue
      if (p.span !== undefined) active = true
      sig +=
        ':' +
        i +
        ',' +
        p.serial +
        ',' +
        p.site +
        ',' +
        p.kind +
        ',' +
        p.owner +
        ',' +
        (p.span ?? -1) +
        ',' +
        Number(p.hp < p.max * 0.32)
    }
    if (sig === this.old) return
    this.old = sig
    this.walls = []
    this.sealed = [[], []]
    this.routes = active || this.v.journey
      ? this.routes.map((r, i) => {
          if (!r) return
          const next = new Routes(this.v, (i % 2) as Side, i >= 2)
          next.reuse(r)
          return next
        })
      : []
    if (active) {
      const installed = new Map<Circuit, number>()
      for (const p of this.v.buildings) {
        const e = edgeOf(p)
        if (!e || !solid(p)) continue
        const circuit = layout(p.site, p.owner)!
        const count = (installed.get(circuit) ?? 0) + 1
        installed.set(circuit, count)
        if (count === circuit.edges.length) this.sealed[p.owner].push(circuit)
        // intersects pads both perpendicular and parallel to a face.
        const pad = Math.ceil(Math.SQRT2 * 13)
        this.walls.push({
          e,
          p,
          left: Math.min(e.a.x, e.b.x) - pad,
          right: Math.max(e.a.x, e.b.x) + pad,
          top: Math.min(e.a.y, e.b.y) - pad,
          bottom: Math.max(e.a.y, e.b.y) + pad,
        })
      }
    }
  }
  // An intact hostile perimeter has no friendly portal. Do not borrow
  // a trapped soldier for work outside, or depend on them to defend it.
  separated(from: Vec, to: Vec, s: Side) {
    for (const ring of this.sealed[foe(s)]) if (inside(ring, from) !== inside(ring, to)) return true
    return false
  }
  cuts(from: Vec, to: Vec, s: Side, near = Infinity) {
    const left = Math.min(from.x, to.x),
      right = Math.max(from.x, to.x)
    const top = Math.min(from.y, to.y),
      bottom = Math.max(from.y, to.y)
    for (const face of this.walls) {
      if (face.left > right || face.right < left || face.top > bottom || face.bottom < top) continue
      const { p, e } = face
      if (!p.hp || (p.owner === s && e.gate)) continue
      if (near !== Infinity && flatDistance(e, from) > near * near) continue
      if (intersects(e, from, to, 13)) return true
    }
    return false
  }
  // A column can choose a slightly longer road through the same valley.
  // Preserve its individual offsets near the objective and in combat.
  walk(from: Vec, to: Vec, s: Side, shared = to, bypass = false) {
    const march=this.v.journey && dist2(from,to)>345**2 && dist2(from,shared)>345**2
    if (!march && !this.cuts(from,to,s) && !(this.v.journey && terrainBlocked(from,to,5))) return to
    // A column with one chosen entrance cannot buy a shortcut through
    // another wall. Keep its cost fields separate from ordinary movement.
    const route = (this.routes[bypass ? s + 2 : s] ??= new Routes(this.v, s, bypass))
    // A formation near a gate straddles the wall. Its individual offsets
    // must not build a new field per soldier or pull allies back outside.
    if (shared !== to && dist2(from, shared) < 125 ** 2 && !this.cuts(from, shared, s)
        && !(this.v.journey && terrainBlocked(from,shared,5))) return shared
    return route.step(from, shared, this.walls, s)
  }
  // Roamers can have a different moving quarry every turn. Only search for
  // a detour when the next stretch is blocked, not for each wandering wolf.
  roam(from:Vec,to:Vec) {
    const next=waypoint(from,to,this.v.freeze,this.v.journey?.walking?.breaches)
    if(!this.v.journey)return next
    const d=dist2(from,next),k=180/Math.max(180,Math.sqrt(d))
    const ahead=k===1?next:{x:from.x+(next.x-from.x)*k,y:from.y+(next.y-from.y)*k}
    if(!terrainBlocked(from,ahead,5))return next
    return (this.wild??=new Routes(this.v)).step(from,to,[])
  }
  get active() {
    return !!this.v.journey || !!this.walls.length
  }
}
