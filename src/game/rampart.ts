import type { Structure } from './content'
import { atlas } from './atlas'
import { CAMPS, FIELD, MID, dist2, clamp, type Side, type Vec } from './model'

export const WALL_BODY = 15
export const WALL_FACE = 9
export const GATE_BUILD = 12
export const RAMPART_STRENGTH = [0.68, 1, 1.25, 1.42] as const
export const segmentHP = (gate: boolean, tier: number) =>
  Math.round((gate ? 2550 : 3360) * RAMPART_STRENGTH[tier])

// The first edge is the construction gate. Additional green crossings charge
// no extra slot. The order follows the visible boundary, including its corners.
export type Corner = [number, number, 'gate'?]
export type Section = Vec & {
  a: Vec
  b: Vec
  len: number
  dx: number
  dy: number
  nx: number
  ny: number
  gate: boolean
  index: number
}
export type Circuit = { edges: Section[]; center: Vec; site: number; gates: Section[] }

export function circuit(site: number, center: Vec, vertices: Corner[], mirror = false): Circuit {
  const verts = vertices.map(([x, y]) => ({ x: mirror ? FIELD.width - x : x, y }))
  const edges = verts.map((a, i) => {
    const b = verts[(i + 1) % verts.length],
      len = Math.hypot(a.x - b.x, a.y - b.y)
    const dx = (b.x - a.x) / len,
      dy = (b.y - a.y) / len
    const x = (a.x + b.x) / 2,
      y = (a.y + b.y) / 2
    const inward = (center.x - x) * -dy + (center.y - y) * dx > 0 ? 1 : -1
    return {
      a,
      b,
      x,
      y,
      len,
      dx,
      dy,
      nx: -dy * inward,
      ny: dx * inward,
      index: i,
      gate: vertices[i][2] === 'gate',
    }
  })
  return { site, center, edges, gates: edges.filter((e) => e.gate) }
}
const camp: Corner[] = [
  [596, 766, 'gate'],
  [596, 898],
  [596, 1062],
  [596, 1214],
  [558, 1380],
  [443, 1494],
  [346, 1494, 'gate'],
  [232, 1494],
  [113, 1494],
  [40, 1388],
  [40, 1185],
  [40, 989],
  [40, 871],
  [40, 669],
  [40, 467],
  [120, 365],
  [215, 365, 'gate'],
  [331, 365],
  [459, 365],
  [571, 493],
  [596, 663],
]
// The southeast corner of the west village leaves the road to the outpost
// clear. The forward post protects both the forge row and its existing tower.
const village: Corner[] = [
  [1095, 744, 'gate'],
  [1095, 874],
  [1000, 1043],
  [814, 1043],
  [715, 982],
  [692, 841, 'gate'],
  [692, 719],
  [716, 598],
  [825, 542],
  [1006, 542],
  [1095, 619],
]
const outpost: Corner[] = [
  [1476, 1092, 'gate'],
  [1476, 1208],
  [1445, 1334],
  [1345, 1422],
  [1140, 1422],
  [1009, 1332],
  [1009, 1205, 'gate'],
  [1009, 1095],
  [1091, 951],
  [1275, 925],
  [1404, 952],
]
// Adventure towns need room for workshops, local trades and the ruler's
// projects. Keep all eleven span IDs (including both gates) and stay in
// the 390-unit clearing. Each gate sits on the first straight waypoint
// outside the old gate. The established trade routes don't have to move.
export const gateApproach = 112
export const roadBend = .36
function outerTown(inner: Circuit) {
  const { center, site, gates } = inner
  const dir = center.x > MID.x ? -1 : 1
  const outward = gateApproach * (1-roadBend)
  const [front, rear] = gates
  const right = dir*(front.x-center.x) + outward
  const left = dir*(rear.x-center.x) - outward
  const y = front.y-center.y
  // The outpost's rear gate has always been span 6, the village's 5.
  const points: Corner[] = rear.index === 6 ? [
    [right,-76,'gate'], [right,76],
    [238,255], [115,345], [-115,345], [-238,255],
    [left,76,'gate'], [left,-76],
    [-180,-315], [0,-365], [180,-315],
  ] : [
    [right,y-76,'gate'], [right,y+76],
    [180,315], [0,365], [-180,315],
    [left,76,'gate'], [left,-76],
    [-238,-255], [-115,-345], [115,-345], [238,-255],
  ]
  return circuit(site, center, points.map(([x,y,role]):Corner => [center.x+dir*x,center.y+y,role]))
}
// The keep sits on a bridge. Its two banks must be reachable from the road.
// Do not put a work point in the river or obstruct the flanking fords.
const keep: Corner[] = [
  [1450, 230, 'gate'],
  [1450, 340],
  [1567, 368],
  [1753, 368],
  [1870, 340, 'gate'],
  [1870, 230],
  [1753, 202],
  [1567, 202],
]
// Each village keeps the same authored footprint in its local coordinates.
// Build its actual world-space collider once, sharing it across renderer,
// movement, shots and construction. Ownership changes do not mirror a town.
let surveyed = -1
const homelands: Circuit[] = []
const towns: (Circuit | null)[] = []
const outer: Circuit[] = []
function survey() {
  surveyed = atlas.key
  const build = (id: number, anchor: Vec, shape: Corner[], x0: number, y0: number) => {
    const sign = anchor.x > MID.x ? -1 : 1
    const points = shape.map(([x, y, role]): Corner => [anchor.x + sign*(x-x0), anchor.y+y-y0, role])
    const center = id < 0 ? { x: anchor.x + sign*90, y: anchor.y } : { x: anchor.x, y: anchor.y }
    return circuit(id, center, points)
  }
  for (const s of [0,1] as const) {
    homelands[s] = build(-1, CAMPS[s], camp, 210, 930)
    towns[s] = build(s, atlas.sites[s], village, 905, 780)
    towns[4+s] = build(4+s, atlas.sites[4+s], outpost, 1200, 1150)
    outer[s] = outerTown(towns[s]!)
    outer[4+s] = outerTown(towns[4+s]!)
  }
  towns[2] = build(2, atlas.sites[2], keep, 1660, 285)
  towns[3] = null
}
survey()
export const MAX_HALF_SPAN =
  1 + Math.ceil(Math.max(...[...homelands, ...towns, ...outer].flatMap((c) => c?.edges.map((e) => e.len / 2) ?? [])))
export function layout(site: number, s: Side, expanded = atlas.expandedTowns) {
  if (surveyed !== atlas.key) survey()
  if (expanded && outer[site]) return outer[site]
  return site === -1 ? homelands[s] : (towns[site] ?? null)
}
export function entrance(p: Vec, home: boolean, s: Side) {
  const index = home ? -1 : atlas.sites.findIndex(site => site.x === p.x && site.y === p.y)
  const ring = layout(index,s)!
  return { x: ring.edges[0].x, y: ring.edges[0].y }
}
export const attachment = (p: Structure) => p.span !== undefined && p.span > 0
export const edgeOf = (p: Structure) =>
  p.span === undefined ? undefined : layout(p.site, p.owner)?.edges[p.span]
export const solid = (p: Structure) => p.hp > 0 && p.progress >= 1

export function nearest(edge: Section, from: Vec): Vec {
  const { a, dx, dy, len } = edge
  const along = clamp((from.x - a.x) * dx + (from.y - a.y) * dy, 0, len)
  return { x: a.x + dx * along, y: a.y + dy * along }
}
export function sideOf(edge: Section, p: Vec) {
  return (p.x - edge.x) * edge.nx + (p.y - edge.y) * edge.ny
}
export const contact = (p: Structure, from: Vec) => {
  const edge = edgeOf(p)
  return edge ? nearest(edge, from) : p
}
// Project a directed strike onto the actual part of a long wall it meets.
// The nearest point alone misses oblique arrows and narrow spear thrusts.
export function strikeContact(p: Structure, from: Vec, dir: number, reach: number) {
  const e = edgeOf(p)
  if (!e) return p
  const x = Math.cos(dir),
    y = Math.sin(dir),
    speed = x * e.nx + y * e.ny
  const depth = Math.abs(speed) > 0.0001 ? clamp(-sideOf(e, from) / speed, 0, reach) : 0
  return nearest(e, { x: from.x + x * depth, y: from.y + y * depth })
}
export function flatDistance(edge: Section, from: Vec) {
  const dx = from.x - edge.x,
    dy = from.y - edge.y
  const across = dx * edge.nx + dy * edge.ny
  const along = Math.max(0, Math.abs(dx * edge.dx + dy * edge.dy) - edge.len * 0.5)
  return across * across + along * along
}
export function intersects(edge: Section, from: Vec, to: Vec, pad = 0) {
  const A = sideOf(edge, from),
    B = sideOf(edge, to)
  if ((A > pad && B > pad) || (A < -pad && B < -pad)) return false
  const frac = A === B ? 0 : clamp(A / (A - B), 0, 1)
  const along =
    (from.x + (to.x - from.x) * frac - edge.a.x) * edge.dx +
    (from.y + (to.y - from.y) * frac - edge.a.y) * edge.dy
  return along >= -pad && along <= edge.len + pad
}
export function pushFrom(edge: Section, p: Vec) {
  if (flatDistance(edge, p) >= WALL_BODY ** 2) return
  const q = nearest(edge, p)
  const d = Math.sqrt(dist2(q, p))
  p.x = q.x + (d ? (p.x - q.x) / d : edge.nx) * WALL_BODY
  p.y = q.y + (d ? (p.y - q.y) / d : edge.ny) * WALL_BODY
}
export function inside(c: Circuit, p: Vec) {
  return c.edges.every((e) => sideOf(e, p) >= -0.2)
}
export function portal(e: Section, inward: number, depth = 36) {
  return { x: e.x + e.nx * inward * depth, y: e.y + e.ny * inward * depth }
}
