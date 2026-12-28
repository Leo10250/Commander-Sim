import type { Site, SiteName } from './content'
import { CAMPS, FIELD, MID, SIDES, clamp, dist2, sign, type Vec } from './model'

type Biome = 'vale' | 'taiga' | 'badlands'
export type Trail = { points: Vec[]; radius: number }
type Grove = Vec & { rx: number; ry: number }
export const atlas = {
  seed: -1,
  biome: 'vale' as Biome,
  sites: [] as Site[],
  trails: [] as Trail[],
  groves: [] as Grove[],
}
const names = {
  vale: ['Amber Vale', '琥珀谷'],
  taiga: ['Rimewood', '霜松林'],
  badlands: ['Red Mesa', '赤岩台地'],
}
export const worldName = (chinese: boolean) => names[atlas.biome][chinese ? 1 : 0]

// CAMPS, MID and these collections retain identity. The host worker, the
// display and a rejoining seat derive the same terrain from the round seed.
export const PIERS = [{ x: 0, y: 0 }, { x: 0, y: 0 }]
export const CROSSINGS: number[] = []
export let BANK = 57
export let FROST = 0
export const crossingWidth = (y: number) =>
  y === MID.y ? 150 : y === atlas.sites[2].y || y === atlas.sites[3].y ? 104 : 64

// Independent streams: adding detail to a forest can't change the economy,
// the location of an enemy's camp or the sequence of world events.
export function stream(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), state | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const cell = 12, cols = Math.ceil(FIELD.width / cell), rows = Math.ceil(FIELD.height / cell)
const land = new Uint8Array(cols * rows)
const index = (p: Vec) => Math.floor(p.y / cell) * cols + Math.floor(p.x / cell)
export const inWoods = (p: Vec) => land[index(p)] === 1
export function travelFactor(p: Vec) {
  const kind = land[index(p)]
  return kind === 2 ? 1.16 : kind === 1 ? .83 : 1
}
function stamp(p: Vec, rx: number, ry: number, code: number) {
  const u = Math.floor((p.x - rx) / cell), v = Math.ceil((p.x + rx) / cell)
  for (let j = Math.floor((p.y - ry) / cell); j <= (p.y + ry) / cell; j++) {
    if (j < 0 || j >= rows) continue
    const dy = ((j + .5) * cell - p.y) / ry
    for (let i = Math.max(0, u); i < Math.min(v, cols); i++) {
      const dx = ((i + .5) * cell - p.x) / rx
      if (dx * dx + dy * dy <= 1) land[j * cols + i] = code
    }
  }
}
function paths() {
  const rand = stream(atlas.seed ^ 0xa37f5961)
  const { sites, trails } = atlas
  trails.length = 0
  function trail(radius: number, ...waypoints: Vec[]) {
    const points = [waypoints[0]]
    for (let i = 1; i < waypoints.length; i++) {
      const a = waypoints[i - 1], b = waypoints[i]
      const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 365)
      for (let j = 1; j < n; j++) {
        const jitter = Math.min(105, Math.abs(a.x - MID.x) - BANK, Math.abs(b.x - MID.x) - BANK)
        points.push({
          x: Math.round(a.x + (b.x - a.x) * j / n + (rand() - .5) * Math.max(0, jitter)),
          y: Math.round(a.y + (b.y - a.y) * j / n + (rand() - .5) * 125),
        })
      }
      points.push(b)
    }
    trails.push({ points, radius })
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i]
      const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / cell)
      for (let j = 0; j < n; j++) {
        const p = { x: a.x + (b.x - a.x) * j / n, y: a.y + (b.y - a.y) * j / n }
        stamp(p, radius * 2 + 5, radius * 2 + 5, 2)
      }
    }
  }
  for (const s of SIDES) {
    const dir = sign(s), c = CAMPS[s], v = sites[s], post = sites[4+s]
    const north = sites[8+s], south = sites[6+s]
    const bank = (y: number, d = 250) => ({ x: MID.x - dir * d, y })
    const front = { x: c.x + dir * 386, y: c.y - 98 }
    trail(19, c, front, v)
    trail(16, v, post, bank(MID.y), MID)
    trail(11, v, north)
    trail(11, v, south)
    trail(12, north, bank(sites[2].y), sites[2])
    trail(13, south, PIERS[s], sites[3])
    trail(9, post, bank(sites[2].y, 355))
    trail(9, post, PIERS[s])
    for (const y of CROSSINGS) if (y !== MID.y && y !== sites[2].y && y !== sites[3].y)
      trail(7, y < MID.y ? north : south, bank(y), { x: MID.x, y })
  }
}

function woodland() {
  const r = stream(atlas.seed ^ 0x71c93608)
  const { groves, sites, biome } = atlas
  groves.length = 0
  const count = biome === 'taiga' ? 98 : biome === 'vale' ? 75 : 52
  for (let i = 0; i < count; i++) {
    const x = 110 + r() * (FIELD.width - 220), y = 60 + r() * (FIELD.height - 120)
    const rx = 120 + r() * 230, ry = 100 + r() * 210
    if (Math.abs(x - MID.x) < BANK + 65) continue
    const p = { x, y, rx, ry }
    groves.push(p)
    stamp(p, rx, ry, 1)
  }
  // The center of a grove may be clipped by a clearing. The same raster
  // guides tree planting and movement so every slowing tile has a visual cue.
  for (const c of CAMPS) stamp(c, 522, 664, 0)
  for (const p of sites) stamp(p, 303, 318, 0)
  for (const p of PIERS) stamp(p, 135, 150, 0)
  for (let j = 0; j < rows; j++) {
    const i = j * cols
    land.fill(0, i + Math.floor((MID.x-BANK-70)/cell), i + Math.ceil((MID.x+BANK+70)/cell))
  }
}

export function configureWorld(seed: number) {
  seed >>>= 0
  if (atlas.seed === seed) return
  atlas.seed = seed
  const r = stream(seed ^ 0xf3726b14)
  const between = (lo: number, hi: number) => Math.round(lo + (hi - lo) * r())
  const biome = atlas.biome = (['vale', 'taiga', 'badlands'] as const)[Math.floor(r() * 3)]
  MID.x = between(3000, 3600)
  BANK = biome === 'taiga' ? 77 : biome === 'badlands' ? 49 : 62
  const upper = between(724, 1210), lower = between(2510, 2980)
  CROSSINGS.length = 0
  if (biome !== 'badlands') CROSSINGS.push(between(155, 360))
  CROSSINGS.push(upper, MID.y, lower)
  if (biome !== 'taiga') CROSSINGS.push(between(3350, 3545))
  FROST = r() < .5 ? Math.round((MID.y + upper) / 2) : Math.round((MID.y + lower) / 2)
  const sites = atlas.sites = [] as Site[]
  const put = (i: number, name: SiteName, x: number, y: number) =>
    sites[i] = { x, y, name, owner: -1, raising: -1, progress: 0, contested: false, spent: false }
  put(2, 'keep', MID.x, upper)
  put(3, 'ferry', MID.x, lower)
  const odds: SiteName[] = ['mine', 'smithy', 'wagon', 'den']
  for (const side of SIDES) {
    const dir = sign(side)
    const inward = (d: number) => side ? FIELD.width - d : d
    const c = CAMPS[side]
    c.x = inward(between(403, 808))
    c.y = between(738, FIELD.height - 738)
    Object.assign(PIERS[side], { x: MID.x - dir * 452, y: lower })
    const vy = clamp(c.y + between(-560, 560), 934, FIELD.height - 934)
    put(side, side ? 'bramble' : 'ashwick', c.x + dir * between(856, 1086), vy)
    // An independent side approach. The outpost cannot obstruct the three
    // principal crossings or their approaches even with a completed ring.
    let px = 0, py = 0, best = -1
    for (let j=0; j<16; j++) {
      const p = { x: MID.x - dir * between(602, 846), y: between(941, FIELD.height - 941) }
      const score = Math.min(dist2(p,sites[side])/775**2, dist2(p,PIERS[side])/412**2)
      if (score>best) {
        px=p.x
        py=p.y
        best=score
      }
      if (best>=1) break
    }
    put(4+side, 'outpost', px, py)
    const shrine = r() < .5 ? 'ruins' : 'shrine'
    const resource = odds[Math.floor(r() * odds.length)]
    const north = r() < .5
    // One unspent relic opportunity per homeland, on a different trail
    // from the first village. The ground may conceal either site type.
    for (const top of [true,false]) {
      const edge=between(206,380)
      const y=top?edge:FIELD.height-edge
      // Neither camp walls nor their initial vision should eclipse a find.
      const min=Math.abs(c.y-y)<735 ? Math.max(975, inward(c.x)+753) : 758
      const x=inward(between(min, Math.min(2420, inward(MID.x)-602)))
      put((top ? 8:6)+side, top===north ? shrine : resource, x, y)
    }
  }
  land.fill(0)
  woodland()
  paths()
}

configureWorld(0)
