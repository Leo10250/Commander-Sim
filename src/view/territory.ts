import type { Site } from '../game/content'
import { BANK, crossingWidth } from '../game/map'
import { FIELD, MID, type Vec } from '../game/model'

// World-space borders for both the road signs and the overview. Only
// the flag at sites[sector.site] confers ownership. These lines never
// participate in capture, movement, targeting or visibility.
export type Sector = {
  readonly site: number
  readonly outline: readonly Vec[]
  readonly posts: readonly Vec[]
}

type Point = readonly [number, number]
const bank = MID.x - BANK
const flip = ([x, y]: Point): Vec => ({ x: FIELD.width - x, y })
const point = ([x, y]: Point): Vec => ({ x, y })
const back = (path: Point[]) => path.slice().reverse()
const margin = (y: number) => crossingWidth(y) - 1

// Adjacent lands share the same ridgelines. Keep and ferry join their
// two approaches across the actual decks, never across open river.
const keep: Point[] = [
  [bank, 285 - margin(285)],
  [1460, 189],
  [1376, 207],
  [1326, 242],
  [1326, 377],
  [1388, 410],
  [1493, 402],
  [bank, 285 + margin(285)],
]
const landing: Point = [1158, 1482]
const jetty: Point[] = [
  [bank, 1550 - margin(1550)],
  [1344, 1452],
  [1257, 1451],
]
const reed: Point[] = [
  [1158, 1566],
  [1244, 1638],
  [1401, 1646],
  [bank, 1550 + margin(1550)],
]
const pass: Point = [591, 316]
const ridge: Point[] = [pass, [805, 388], [961, 426], [1178, 459], [1304, 522]]
const slope: Point[] = [
  [1420, 573],
  [bank, 585],
]
const north: Point[] = [[676, 0], [bank, 0], ...keep]
const meadow: Point[] = [
  [618, 488],
  [637, 720],
  [634, 887],
  [646, 986],
]
const fork: Point = [893, 1098]
const lane: Point[] = [[636, 1114], [815, 1116], fork]
const south: Point[] = [
  [655, 1271],
  [590, 1411],
  [534, 1538],
  [565, FIELD.height],
  [bank, FIELD.height],
]
const field: Point[] = [
  [882, 1231],
  [942, 1346],
  [1067, 1435],
]
const approach: Point[] = [
  [1005, 1046],
  [1097, 941],
  [1193, 875],
  [1288, 867],
]
const hill: Point[] = [
  [1261, 759],
  [1280, 629],
]
const lower: Point[] = [
  [1434, 950],
  [1497, 1060],
  [1521, 1167],
  [bank, 1191],
]
const shoulder: Point[] = [
  [1427, 811],
  [bank, 802],
]
const brink: Point[] = [
  [1463, 905],
  [bank, 930],
]

// The crossing comparison moves one mirror pair to the central fork.
// The adjoining village or outpost takes in the vacant outer road.
function survey(trial: 'north' | 'south' | 'none'): readonly Sector[] {
  const zones: Sector[] = []
  const pair = (id: number, path: Point[], posts: Point[]) => {
    zones[id] = { site: id, outline: path.map(point), posts: posts.map(point) }
    zones[id + 1] = { site: id + 1, outline: back(path).map(flip), posts: posts.map(flip) }
  }
  const deck = (id: number, path: Point[], post: Point) => {
    zones[id] = {
      site: id,
      outline: [...path.map(point), ...back(path).map(flip)],
      posts: [point(post), flip(post)],
    }
  }
  deck(2, keep, [1342, 251])
  deck(3, [...jetty, landing, ...reed], [1307, 1477])

  const top =
    trial === 'north'
      ? [pass, ...north, ...back(slope), ridge[4], ...back(hill)]
      : [...ridge, ...slope, ...back(trial === 'south' ? shoulder : brink)]
  pair(0, [...top, ...back(approach), ...back(lane), ...back(meadow)], [[645, 759]])
  const foot = trial === 'south' ? [...back(south), ...lane.slice(0, -1)] : [landing, ...back(field)]
  pair(
    4,
    [
      fork,
      ...approach,
      ...(trial === 'south' ? lower : brink),
      ...jetty,
      ...(trial === 'south' ? [landing, ...reed] : []),
      ...foot,
    ],
    [
      [896, 1132],
      [1170, 906],
    ],
  )
  pair(
    6,
    trial === 'south'
      ? [approach[3], ...shoulder, ...back(lower)]
      : [...lane, ...field, landing, ...reed, ...back(south)],
    trial === 'south' ? [[1415, 860]] : [[653, 1251]],
  )
  pair(
    8,
    trial === 'north'
      ? [ridge[4], ...slope, ...back(brink), approach[3], ...hill]
      : [...north, ...back(slope), ...back(ridge)],
    trial === 'north'
      ? [[1348, 832]]
      : [
          [685, 272],
          [1039, 422],
        ],
  )
  return zones
}

const natural = survey('none'),
  northern = survey('north'),
  southern = survey('south')

export function sectors(sites: readonly Site[]): readonly Sector[] {
  return sites[6]?.x === 1508 ? southern : sites[8]?.x === 1508 ? northern : natural
}
