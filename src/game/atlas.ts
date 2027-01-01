import type { Site, SiteName } from './content'
import { BORDERLANDS_FIELD, CAMPS, CLASSIC_FIELD, FIELD, MID, SIDES, clamp, dist2, homeBank, homeSign, sign, type Side, type Vec } from './model'

type Biome = 'vale' | 'taiga' | 'badlands'
export type Trail = { points: Vec[]; radius: number }
type Grove = Vec & { rx: number; ry: number }
export const atlas = {
  seed: -1,
  key: -1,
  borderlands: false,
  expandedTowns: false,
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
// Kept separate from the permanent survey and seasonal ice road. The
// renderer restores this transient crossing from each accepted frame.
export let iceFord:number|undefined
let temporary:number[]=[]
export function setIceFord(y?:number){
  if(y===iceFord)return
  iceFord=y
  temporary=y===undefined?[]:[...CROSSINGS,y]
}
export const riverRoutes=()=>iceFord===undefined?CROSSINGS:temporary
export const crossingWidth = (y: number) =>
  y === MID.y ? 150 : y === atlas.sites[2].y || y === atlas.sites[3].y ? 104 : 64

// Independent streams: adding detail to a forest can't change the economy,
// the location of an enemy's camp or the sequence of world events.
export function stream(seed: number) {
  // Keep the cursor on the callable itself. Long-lived streams such as
  // caravan travel must resume on the next roll, even between encounters.
  function roll() {
    const state = roll.state = (roll.state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), state | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  roll.state = seed >>> 0
  return roll
}

// Only module-level grids register here. Per-battle instances are free to be
// collected when loading a save, including a save with the same numeric seed.
const fieldGrids: (() => void)[] = []
export function onFieldResize(update: () => void) { fieldGrids.push(update) }
const cell = 12
let cols = Math.ceil(FIELD.width / cell), rows = Math.ceil(FIELD.height / cell)
let land = new Uint8Array(cols * rows)
const index = (p: Vec) => p.x < 0 || p.y < 0 || p.x >= FIELD.width || p.y >= FIELD.height ? -1 :
  Math.floor(p.y / cell) * cols + Math.floor(p.x / cell)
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
function imprint({points,radius}:Trail) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / cell)
    for (let j = 0; j <= n; j++) {
      const p = { x: a.x + (b.x - a.x) * j / (n || 1), y: a.y + (b.y - a.y) * j / (n || 1) }
      stamp(p, radius * 2 + 5, radius * 2 + 5, 2)
    }
  }
}

// Wilderness placement uses the old survey, so a change to a village
// approach cannot cause a different fort to occupy that very road.
export function layRoads(roads:Trail[], towns:Vec[]) {
  land.fill(0)
  woodland()
  for (const p of towns) stamp(p,252,246,0)
  atlas.trails.splice(0,atlas.trails.length,...roads)
  for(const t of roads)imprint(t)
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
    imprint(trails[trails.length - 1])
  }
  // Connect homes to actual gates, then let the nearest settlements on
  // each bank feed its crossings. A camp can open onto any of three roads.
  for (const s of SIDES) {
    const c = CAMPS[s], dir = homeSign(s), v = sites[s]
    const dy = v.y-c.y
    const gate = Math.abs(dy) < 740 ? { x: c.x + dir * 386, y: c.y - 98 } :
      dy > 0 ? { x: c.x + dir * 79, y: c.y + 564 } : { x: c.x + dir * 63, y: c.y - 565 }
    trail(19, c, gate, v)
    trail(16, v, sites[4+homeBank(s)])
    for (const p of [sites[6+s],sites[8+s]]) {
      const bank = p.x < MID.x ? 0 : 1
      trail(10, p, bank === homeBank(s) ? v : sites[4+bank])
    }
  }
  for (const bank of SIDES) {
    const dir = sign(bank), post = sites[4+bank]
    const local = sites.filter(p => (MID.x - p.x)*dir > 0)
    for (const y of CROSSINGS) {
      const keep = y === sites[2].y, port = y === sites[3].y
      const shore = port ? PIERS[bank] : { x: MID.x - dir * 295, y }
      const end = keep ? sites[2] : port ? sites[3] : { x: MID.x, y }
      const start = y === MID.y ? post : local.reduce((p,q) => dist2(q,shore) < dist2(p,shore) ? q : p)
      trail(y === MID.y ? 16 : keep || port ? 13 : 7, start, shore, end)
    }
  }
}

function woodland() {
  const r = stream(atlas.seed ^ 0x71c93608)
  const { groves, sites, biome } = atlas
  groves.length = 0
  const density = biome === 'taiga' ? 265 : biome === 'vale' ? 208 : 148
  const count = Math.round(density * FIELD.width * FIELD.height / (CLASSIC_FIELD.width * CLASSIC_FIELD.height))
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

// Keep all 32 seed bits for procedural streams. The additional bit only
// distinguishes terrain caches, never the rolls made in the old world.
export const worldKey = (seed: number, borderlands = false) => (seed >>> 0) + (borderlands ? 0x100000000 : 0)

export function configureWorld(seed: number, expandedTowns = false, borderlands = false) {
  seed >>>= 0
  atlas.expandedTowns = expandedTowns
  if (atlas.seed === seed && atlas.borderlands === borderlands) return
  setIceFord()
  atlas.seed = seed
  atlas.key = worldKey(seed, borderlands)
  if (atlas.borderlands !== borderlands) {
    atlas.borderlands = borderlands
    Object.assign(FIELD, borderlands ? BORDERLANDS_FIELD : CLASSIC_FIELD)
    MID.y = FIELD.height / 2
    cols = Math.ceil(FIELD.width / cell)
    rows = Math.ceil(FIELD.height / cell)
    land = new Uint8Array(cols * rows)
    for (const update of fieldGrids) update()
  }
  const sx = FIELD.width / CLASSIC_FIELD.width, sy = FIELD.height / CLASSIC_FIELD.height
  const r = stream(seed ^ 0xf3726b14)
  const between = (lo: number, hi: number) => Math.round(lo + (hi - lo) * r())
  const biome = atlas.biome = (['vale', 'taiga', 'badlands'] as const)[Math.floor(r() * 3)]
  MID.x = between(3480 * sx, 5120 * sx)
  BANK = biome === 'taiga' ? 77 : biome === 'badlands' ? 49 : 62
  const upper = between(1350 * sy, 2400 * sy), lower = between(5200 * sy, 6250 * sy)
  CROSSINGS.length = 0
  const north = r() < .5
  CROSSINGS.push(between(240 * sy, 680 * sy), upper)
  if (north || biome === 'vale') CROSSINGS.push(between(upper + 550, MID.y - 550))
  CROSSINGS.push(MID.y)
  if (!north || biome === 'vale') CROSSINGS.push(between(MID.y + 550, lower - 550))
  CROSSINGS.push(lower, between(FIELD.height - 680 * sy, FIELD.height - 240 * sy))
  // The temporary ice road should always open a new crossing.
  const gap = between(1, CROSSINGS.length - 3)
  FROST = Math.round((CROSSINGS[gap] + CROSSINGS[gap+1])/2)
  const sites = atlas.sites = [] as Site[]
  const put = (i: number, name: SiteName, x: number, y: number) =>
    sites[i] = { x, y, name, owner: -1, raising: -1, progress: 0, contested: false, spent: false }
  put(2, 'keep', MID.x, upper)
  put(3, 'ferry', MID.x, lower)
  for (const bank of SIDES) Object.assign(PIERS[bank], { x: MID.x - sign(bank) * 452, y: lower })

  // Draw a campaign axis independently of colour and biome. The armies
  // always start a long march apart, including when sharing a riverbank.
  const layout = stream(seed ^ 0x146626d7)
  const style = layout(), east = layout() < .5, top = layout() < .5
  const shared = style < .25, vertical = style < .51, corners = style < .74
  for (const s of SIDES) {
    const right = shared || !s ? east : !east
    const width = right ? FIELD.width - MID.x : MID.x
    const x = shared ? between(470, width - 1330) :
      vertical ? width - between(1140, 2200 * sx) : between(470, 1670 * sx)
    const y = vertical ? between(778, 1180 * sy) : corners ? between(778, 2140 * sy) : between(778, FIELD.height - 778)
    CAMPS[s].x = right ? FIELD.width - x : x
    CAMPS[s].y = top !== !!s ? y : FIELD.height - y
  }

  // Respect the room needed by a future town wall, even while the first
  // visitor sees only a flag. Bounded sampling keeps generation deterministic.
  const pick = (candidate: () => Vec, separation: number) => {
    let best = -1, point!: Vec
    for (let j=0; j<96; j++) {
      const p = candidate()
      let score = Math.min(...CAMPS.map(c => dist2(c,p)/1030**2),
        ...PIERS.map(c => dist2(c,p)/565**2))
      for (const q of sites) if (q) score = Math.min(score, dist2(q,p)/separation**2)
      if (score > best) { point = p; best = score }
      if (score >= 1) break
    }
    return point
  }
  const around = (s: Side, angle: number, d: number, margin: number) => {
    const c = CAMPS[s], dir = homeSign(s)
    const x = c.x + Math.round(Math.cos(angle)*d*dir)
    return {
      x: clamp(x, dir === 1 ? margin : MID.x+margin, dir === 1 ? MID.x-margin : FIELD.width-margin),
      y: clamp(c.y + Math.round(Math.sin(angle)*d), margin, FIELD.height-margin),
    }
  }
  for (const s of SIDES) {
    const p = pick(() => around(s, (r()-.5)*3.7, between(1030,1310), 580), 930)
    put(s, s ? 'bramble' : 'ashwick', p.x, p.y)
  }
  for (const bank of SIDES) {
    const p = pick(() => ({
      x: MID.x - sign(bank)*between(690, 2010 * sx),
      y: shared ? between(MID.y-945 * sy, MID.y+945 * sy) : between(1260, FIELD.height-1260),
    }), 929)
    put(4+bank, 'outpost', p.x, p.y)
  }
  const odds: SiteName[] = ['mine', 'smithy', 'wagon', 'den']
  // Keep the fixture worlds for wagon rescues and paired ruins stable as
  // the number of placement attempts and trail branches changes.
  const deck = stream(seed ^ 0x641ab6e1)
  for (const s of SIDES) {
    const first = deck() < .5
    const relic = pick(() => around(s, r()*2*Math.PI, between(1480, 2640), 430), 810)
    put((first ? 6 : 8)+s, deck() < .5 ? 'ruins' : 'shrine', relic.x, relic.y)
    // A shared bank makes the far shore a resource frontier. North and
    // south each have a separate reason to take a crossing.
    const p = pick(() => shared ? {
      x: MID.x + homeSign(s)*between(800, 3100 * sx),
      y: CAMPS[s].y < MID.y ? between(495, MID.y-770) : between(MID.y+770, FIELD.height-495),
    } : around(s, r()*2*Math.PI, between(2040, 4380 * sx), 435), 805)
    put((first ? 8 : 6)+s, odds[Math.floor(deck()*odds.length)], p.x, p.y)
  }
  land.fill(0)
  woodland()
  paths()
}

configureWorld(0)
