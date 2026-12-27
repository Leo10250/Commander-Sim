import type { Site } from '../game/content'
import { FIELD, MID, SIDES, TILT, type Pair, type Vec } from '../game/model'
import { district, type Pad } from './homestead'

// Only the date and recipient are synchronized. The little memory of
// the journey follows the painted roads. It is never a route request.
type Stop = Vec & { distance: number }
type Print = Vec & { angle: number; opacity: number }
export type Journey = { stops: readonly Stop[]; distance: number }
type Road = { signs: Vec[]; ruts: Print[]; home: Pair<Journey> }
type Survey = {
  source: Pad
  forks: Pad[][]
  signs: Pad[]
  inward: Pad[]
  bridge: Pad[]
  bypass: Pad[]
}

const door = district(-1).household!
// Allow room for the high foreground silhouettes at the village,
// the two supply posts and the ferry. Cross only over dry decking.
const main: Pad[] = [
  [947, 816],
  [901, 835],
  [694, 803],
  [654, 831],
  [592, 832],
  [466, 881],
  [340, 921],
  [284, 997],
  door,
]
const north: Survey = {
  source: [1070, 285],
  forks: [
    [[705, 312]],
    [
      [908, 525],
      [906, 606],
    ],
    [[1390, 310]],
  ],
  signs: [
    [768, 353],
    [934, 399],
    [1264, 256],
  ],
  inward: [[908, 525], ...main],
  bypass: [
    [1188, 326],
    [1078, 382],
  ],
  bridge: [
    [1390, 310],
    [1450, 321],
    [1510, 355],
    [MID.x, 355],
  ],
}
const south: Survey = {
  source: [820, 1460],
  forks: [
    [
      [595, 1270],
      [525, 1204],
    ],
    [
      [1120, 1510],
      [1170, 1519],
    ],
  ],
  signs: [
    [687, 1288],
    [1031, 1548],
  ],
  inward: [[640, 1307], [555, 1246], [494, 1223], [435, 1221], [393, 1155], [310, 1105], door],
  bypass: [
    [975, 1492],
    [845, 1366],
    [738, 1350],
  ],
  bridge: [
    [1120, 1510],
    [1390, 1558],
    [1574, 1621],
    [MID.x, 1621],
  ],
}
const central = (y: number): Survey => ({
  source: [1508, y],
  forks: [
    [
      [1490, y === 818 ? 880 : 974],
      [1464, y === 818 ? 912 : 944],
      [1429, 921],
      [1324, 892],
      [1190, 851],
    ],
  ],
  signs: [[1306, 818]],
  inward: [[1480, 935], [1190, 851], ...main],
  bypass: [],
  bridge: [
    [1534, 930],
    [MID.x, 930],
  ],
})
const mirror = ([x, y]: Pad): Pad => [FIELD.width - x, y]
const asVec = ([x, y]: Pad): Vec => ({ x, y })

function itinerary(points: Pad[]): Journey {
  let distance = 0
  const stops = points.map(([x, y], i) => {
    if (i) distance += Math.hypot(x - points[i - 1][0], y - points[i - 1][1])
    return { x, y, distance }
  })
  return { stops, distance }
}

function roads({ source, forks, signs, inward, bridge, bypass }: Survey): Pair<Road> {
  const pair: Road[] = []
  for (const bank of SIDES) {
    const orient = (p: Pad) => (bank ? mirror(p) : p)
    const ruts: Print[] = []
    for (const fork of forks) {
      let [x, y] = orient(source)
      for (const p of fork) {
        const [u, v] = orient(p)
        const dx = u - x,
          dy = v - y
        const angle = Math.atan2(dy * TILT, dx)
        const count = Math.ceil(Math.hypot(dx, dy * TILT) / 32)
        for (let i = 0; i < count; i++) {
          const k = (i + 0.5) / count
          const j = ruts.length
          const offset = Math.sin(j * 1.4) * 1.4
          ruts.push({
            x: x + k * dx,
            y: y + k * dy + offset,
            angle,
            opacity: 0.66 + Math.cos(j * 1.7) * 0.16,
          })
        }
        x = u
        y = v
      }
    }
    const inside = [source, ...inward]
    // A far-side rescue skirts the second wagon, which may still be locked.
    const farBank = [...bridge.slice(0, -1).reverse(), ...bypass, ...inward]
    const outside = [source, ...bridge, ...farBank.map(mirror)]
    const near = itinerary(inside.map(orient)),
      far = itinerary(outside.map(orient))
    pair.push({ signs: signs.map((p) => asVec(orient(p))), ruts, home: bank ? [far, near] : [near, far] })
  }
  return [pair[0], pair[1]]
}
const upper = roads(north),
  lower = roads(south)
const nearFord = roads(central(818)),
  farFord = roads(central(1042))

export function wagonRoad(site: Pick<Site, 'x' | 'y'>) {
  const paths = site.y === 818 ? nearFord : site.y === 1042 ? farFord : site.y < MID.y ? upper : lower
  return paths[site.x < MID.x ? 0 : 1]
}

export type Trace = Vec & { left: boolean; angle: number }
export function travel(road: Journey, distance: number, at: Trace) {
  if (distance < 0 || distance > road.distance) return false
  const p = road.stops
  let i = 1
  while (i < p.length - 1 && p[i].distance < distance) i++
  const a = p[i - 1],
    b = p[i]
  const u = (distance - a.distance) / (b.distance - a.distance)
  at.x = a.x + (b.x - a.x) * u
  at.y = a.y + (b.y - a.y) * u
  at.left = b.x < a.x
  at.angle = Math.atan2((b.y - a.y) * TILT, b.x - a.x)
  return true
}
