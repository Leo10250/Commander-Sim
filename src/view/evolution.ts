import { settlementRank, tradeLinks } from '../game/kingdom'
import type { Trail } from '../game/atlas'
import { visibility } from '../game/vision'
import { Container, Sprite, Texture } from 'pixi.js'
import { CAMPS, MID, SIDES, TILT, type Frame, type Side, type Vec } from '../game/model'
import { hasCamp, town, techLevel, workingTech } from '../game/map'
import { activity } from '../game/activity'
import { ECONOMY, type Structure, type Family, type Path } from '../game/content'
import {
  district,
  origin,
  pad,
  Homecoming,
  householdDoor,
  bridgeHands,
  resident,
  Shifts,
  type Neighbour,
  type Style,
  type Pad,
} from './homestead'
import {
  activityAtlas,
  cottage,
  well,
  market,
  lamp,
  hearthCart,
  workbench,
  brazier,
  garden,
  laundry,
} from './homesteadArt'
import { canvas, oval, random, rect, stamp, type Brush } from './art'
import { roads } from './basinTerrain'
import { sectors } from './territory'
import { travel, wagonRoad, type Journey } from './wagonRoads'
import { tile } from './roadArt'
import { siteSeat } from './playerColors'
import { districtKind, masonry } from './cityKit'
import { materials } from './legendArt'

const span = 344,
  homeHeight = 464,
  resolution = 1.6
function farm(g: Brush, seed: number) {
  const r = random(seed)
  const pick = seed % 3,
    crop = ['#dcb74f', '#a9bd51', '#eaa147'][pick],
    sun = ['#ffec88', '#e3ed73', '#ffda65'][pick]
  oval(g, '#54663377', -1, 1, 29, 17)
  // The two outer fence lines lean with the furrows.
  for (let y = -12; y <= 13; y++) {
    const dx = Math.round(y * 0.4)
    rect(g, '#865239', dx - 20, y, 41, 1)
    if (y % 4) rect(g, '#ae6d43', dx - 19, y, 39, 1)
    for (const u of [-22, 21]) rect(g, '#815637', dx + u, y - 4, 2, 1)
  }
  for (let i = -3; i <= 3; i++) {
    for (let j = -6; j <= 6; j++) {
      const x = Math.round(j * 3 + i * 1.6),
        y = i * 4
      const h = r() < 0.23 ? 3 : 5
      rect(g, '#82542e', x, y - h + 1, 2, h + 1)
      rect(g, crop, x, y - h, 2, h)
      rect(g, sun, x + 1, y - h, 1, 2)
      if (r() > 0.66) rect(g, crop, x + 2, y - 2, 1, 1)
    }
  }
  for (const dx of [-4, 6]) {
    const y = dx > 0 ? 13 : -12
    rect(g, '#6d412a', dx - 21, y - 3, 43, 3)
    rect(g, '#c48b4f', dx - 21, y - 3, 43, 1)
    for (let x = dx - 22; x <= dx + 22; x += 11) {
      rect(g, '#684226', x - 1, y - 6, 3, 9)
      rect(g, '#ad7437', x, y - 5, 2, 6)
      rect(g, '#f4d578', x, y - 6, 2, 2)
    }
  }
}

// Keep the blue of a player's district distinct from a rival's storm
// clouds and frost. These colours only affect streets and their inlays.
const rivalStreets = {
  ...materials,
  storm: { d: '#352a45', h: '#d0accd', a: '#fff3b4', soil: '#51425b', road: '#785b76' },
  frost: { d: '#594d56', h: '#edf4ee', a: '#ffffff', soil: '#9b999d', road: '#c1bfc1' },
}
const streetTint = (style: Style) => style.legend && (style.s ? rivalStreets : materials)[style.legend]

// A tapered edge returns to the original terrain before the river or forest.
function districtFloor(g: Brush, style: Style, home: boolean) {
  if (!style.era && !style.legend) return
  const type = districtKind(style.era, style.path ?? style.family)
  const r = random(style.seed)
  const tint = streetTint(style)
  const [base, shadow, spark] = tint ? [tint.soil,tint.d,tint.a] : {
    stone: ['#718f66', '#446447', '#bae592'],
    wood: ['#b09149', '#79532c', '#ffcb6d'],
    industry: ['#826956', '#503b38', '#c19a6c'],
    alien: style.s ? ['#394f49', '#233834', '#73d6a8'] : ['#344b60', '#223352', '#55c7cd'],
    arcane: style.s ? ['#5e4465', '#402b49', '#e5afde'] : ['#305972', '#213752', '#81dbdd'],
    savage: ['#9b5f39', '#623b32', '#eab452'],
  }[type]
  const wide = home ? 164 : 149,
    high = home ? 220 : 134,
    cx = home ? (style.s ? -53 : 53) : 0
  g.save()
  for (let i = -high; i < high; i++) {
    const dx = Math.sqrt(1 - (i / high) ** 2) * wide
    for (let j = 0; j < 6; j++) {
      const radius = dx * (0.99 - 0.047 * j)
      g.globalAlpha = Math.min(1, (high - Math.abs(i)) / 32) * (j === 0 ? 0.15 : 0.31)
      rect(g, base, cx - radius, i, 2 * radius, 1)
    }
  }
  g.globalAlpha = 0.46
  for (let j = 0; j < 1500; j++) {
    const x = (r() * 2 - 1) * wide,
      y = (r() * 2 - 1) * high
    if ((x * x) / (wide * wide) + (y * y) / (high * high) > 0.86) continue
    const mark = r() > 0.68
    rect(g, mark ? spark : shadow, cx + x, y, r() * 3 + 1, 1)
    if (j % 7 === 0) rect(g, mark ? spark : shadow, cx + x + 2, y - 2, 1, 2)
  }
  g.restore()
}

function paving(g: Brush, style: Style) {
  const tile = canvas(80, 60),
    r = random(style.seed)
  const t = districtKind(style.era, style.path ?? style.family)
  const tint = streetTint(style)
  const [bed, slab, top] = tint ? [tint.d,tint.road,tint.h] : {
    wood: ['#c9905d', '#e1ba75', '#efcf85'],
    stone: ['#968471', '#cebd98', '#f3e3bd'],
    industry: ['#443c40', '#786964', '#ac9981'],
    alien: style.s ? ['#293d38', '#58796b', '#99bca6'] : ['#27394c', '#527392', '#83abbd'],
    arcane: style.s ? ['#543e5b', '#906e92', '#d3b2ce'] : ['#424769', '#71779f', '#abb8d7'],
    savage: ['#68352e', '#b17c58', '#edb87b'],
  }[t]
  rect(tile, bed, 0, 0, 80, 60)
  if (!style.era && !style.legend) {
    rect(tile, slab, 0, 0, 80, 60)
    for (let j = 0; j < 110; j++) rect(tile, r() > 0.55 ? bed : top, r() * 80, r() * 60, 2 + r() * 3, 1)
  } else
    for (let j = 0; j < 10; j++)
      for (let i = -1; i < 8; i++) {
        const x = i * 10 + (j % 2) * 5,
          y = 6 * j
        rect(tile, slab, x, y, 9, 5)
        rect(tile, top, x, y, r() > 0.4 ? 7 : 3, 1)
        if (t === 'industry' || t === 'alien') rect(tile, top, x + 7, y + 3, 1, 1)
      }
  return g.createPattern(tile.canvas, 'repeat')!
}

function inlay(g: Brush, px: number, py: number, nx: number, ny: number, t: number, style: Style) {
  const m = streetTint(style)
  if(m) {
    for(const sign of [-1,1]){
      const x=px+sign*nx*9, y=py+sign*ny*9
      rect(g,m.d,x-1,y-1,4,4)
      rect(g,t%6===0?m.a:m.h,x,y,2,2)
    }
    if(t%20===0) {
      oval(g,m.d,px,py,6,5)
      oval(g,m.h,px,py,4,3)
      rect(g,m.a,px-1,py-3,2,6)
    }
    return
  }
  const civil = districtKind(style.era, style.path ?? style.family)
  const p = masonry[civil]
  if (civil === 'industry') {
    for (const sign of [-1, 1]) {
      const x = px + sign * nx * 6,
        y = py + sign * ny * 6
      if (t % 6 === 0) rect(g, p.edge, x - 4, y - 2, 9, 5)
      rect(g, p.edge, x - 1, y - 1, 4, 4)
      rect(g, t % 6 === 0 ? p.light : p.shine, x, y, 2, 2)
    }
  } else if (civil === 'alien' || civil === 'arcane') {
    if (t % 22 === 0) {
      for (let j = -6; j <= 6; j++) {
        const w = 6 - Math.abs(j)
        rect(g, p.edge, px - w - 2, py + j, w * 2 + 5, 1)
        rect(g, p.light, px - w, py + j, w * 2 + 1, 1)
        if (w > 1) rect(g, p.middle, px - w + 2, py + j, w * 2 - 3, 1)
      }
      rect(g, '#fffada', px - 1, py - 1, 3, 3)
    }
    for (const sign of [-1, 1]) rect(g, p.light + 'a0', px + nx * sign * 9, py + ny * sign * 9, 2, 2)
  } else if (civil === 'savage' && t % 17 === 0)
    for (let i = -1; i <= 1; i++) {
      for (let y = -3; y <= 3; y++)
        rect(g, i ? p.shine : p.edge, px + i * 4 + Math.floor(y * 0.4), py + y, 2, 1)
    }
}

function pave(at: Vec, id: number, style: Style, built: Structure[]) {
  const n = Math.ceil((span * 2) / resolution),
    h = id < 0 ? Math.ceil((homeHeight * 2) / resolution) : n,
    g = canvas(n, h)
  g.translate(n / 2, h / 2)
  districtFloor(g, style, id < 0)
  const stone = style.era > 0 || !!style.legend,
    bed = paving(g, style)
  if (stone || id >= 0)
    roads((points, radius) => {
      for (let j = 1; j < points.length; j++) {
        const [x, y] = points[j - 1],
          dx = points[j][0] - x,
          dy = points[j][1] - y
        const steps = Math.ceil(Math.hypot(dx, dy) / 3)
        const angle = Math.atan2(dy * TILT, dx),
          nx = -Math.sin(angle),
          ny = Math.cos(angle)
        g.fillStyle = stone ? bed : '#cda360'
        for (let i = 0; i < steps; i++) {
          const a = x + (i * dx) / steps - at.x,
            b = y + (i * dy) / steps - at.y
          const d2 = a * a + b * b
          if (d2 > span * span) continue
          const px = Math.round(a / resolution),
            py = Math.round((b * TILT) / resolution)
          if (stone) {
            const fade = Math.min(1, (span - Math.sqrt(d2)) / 72)
            const w = Math.round(radius * 0.66 * fade),
              h = Math.round(w * TILT)
            g.fillRect(px - w, py - h, w * 2 + 1, h * 2 + 1)
          } else {
            if (i % 17 === 0) continue
            for (const sign of [-1, 1])
              g.fillRect(px + Math.round(nx * sign * 6), py + Math.round(ny * sign * 6), 3, 2)
          }
        }
        if (stone && (style.family || style.legend) && radius >= 18)
          for (let i = 0; i < steps; i++) {
            const a = x + (i * dx) / steps - at.x,
              b = y + (i * dy) / steps - at.y
            if (a * a + b * b > (span - 49) ** 2) continue
            inlay(g, Math.round(a / resolution), Math.round((b * TILT) / resolution), nx, ny, i, style)
          }
      }
    })
  g.scale(at.x > MID.x ? -1 : 1, 1)
  streets(g, at, id, style, built, bed)
  const texture = Texture.from(g.canvas)
  texture.source.scaleMode = 'nearest'
  return texture
}
// Bake short spurs to real doors and a lane past the new households.
// Coordinates below are survey points on the west bank. A captured site
// keeps its orientation and spent foundations keep their old dirt track.
function streets(g: Brush, at: Vec, id: number, style: Style, built: Structure[], bed: CanvasPattern) {
  const row = district(id)
  const [center, ground] = origin(id)
  const pos = ([x, y]: Pad): Pad => [
    Math.round((x - center) / resolution),
    Math.round(((y - ground) * TILT) / resolution),
  ]
  const road = (...points: Pad[]) => {
    for (let i = 1; i < points.length; i++) {
      const [x, y] = pos(points[i - 1]),
        [X, Y] = pos(points[i])
      const n = Math.ceil(Math.hypot(X - x, Y - y) / 2)
      if (!n) continue
      g.fillStyle = bed
      for (let j = 0; j <= n; j++) {
        const px = Math.round(x + ((X - x) * j) / n),
          py = Math.round(y + ((Y - y) * j) / n)
        g.fillRect(px - 5, py - 4, 11, 9)
      }
    }
  }
  if (id < 0) {
    road([201, 915], [174, 816], [122, 820])
    road([174, 816], [185, 785], [269, 770])
    road([188, 951], [110, 971], [140, 1026])
    if (style.era || style.hearth) road([140, 1026], [202, 1062], [245, 1102])
    if (style.era) road([245, 1102], [209, 1166])
    if (style.hearth === 'wagon') road([245, 1102], [289, 1102])
    if (style.established || style.era) road([337, 864], [342, 778], [407, 626])
    if (style.era >= 2) {
      const [x, y] = pos([359, 951])
      g.fillStyle = bed
      g.fillRect(x - 3, y, 37, 13)
      g.fillRect(x + 14, y + 8, 49, 16)
      road([333, 860], [388, 907], [369, 973], [464, 993])
      road([104, 1167], [210, 1175], [291, 1178])
      road([407, 626], [389, 528], [114, 516])
      if (style.era === 3) road([389, 528], [472, 527])
    }
  } else if (id < 2) {
    road([771, 715], [829, 764], [905, 780], [976, 754], [1048, 711])
    road([690, 784], [654, 875], [699, 1024], [784, 1087])
    if (style.era >= 2) road([1141, 547], [1154, 670], [1168, 732], [1186, 845])
  } else {
    road([1346, 1175], [1328, 1255], [1364, 1322])
    road([972, 1180], [964, 1246], [980, 1329], [937, 1376])
    if (style.era) road([928, 1110], [973, 1179])
  }
  for (const b of built) {
    if (b.span !== undefined) continue
    const x = center + (at.x > MID.x ? at.x - b.x : b.x - at.x),
      y = ground + b.y - at.y + 14
    if (id < 0) {
      if (y < 930) road([338, 843], [339, y + 21], [x, y + 21], [x, y])
      else road([373, 1066], [386, y + 21], [x, y + 21], [x, y])
    } else {
      const join: Pad = [center, ground]
      road(join, [x, y < ground ? Math.min(y + 36, ground) : Math.max(y - 36, ground)], [x, y])
    }
  }

  const place = (p: Pad, draw: () => void) => {
    g.save()
    g.translate(...pos(p))
    draw()
    g.restore()
  }
  if (id >= 0 || style.era || style.established) {
    place(row.farms[0], () => farm(g, style.seed))
    if (row.farms[1] && style.era >= 2) place(row.farms[1], () => farm(g, style.seed + 10))
  }
  if (style.established || style.family)
    place(row.workshop, () => {
      if (style.family) workyard(g, style.family, style.path, style.powered)
      else workbench(g)
    })
  const n = Math.min(
    row.roofs.length,
    id < 0 ? [2, 4, 6, 9][style.era] : 1 + style.era + (style.era >= 3 ? 1 : 0),
  )
  for (let i = 0; i < n; i++) place(row.roofs[i], () => cottage(g, style, i))
  place(row.well, () => well(g))
  if (style.era || id >= 0) for (const pot of row.pots) place(pot, () => garden(g))
  if (style.era >= 2 && !style.closed) place(row.laundry, () => laundry(g))
  if (!style.closed) place(row.fire, () => brazier(g))
  if (style.era >= 2) {
    for (const [i, [x, y]] of row.stalls.entries()) {
      place([x, y], () => market(g, style, i > 0))
      place([x + 28, y + 7], () => lamp(g, !style.closed))
    }
  }
  if (style.hearth && row.household) {
    const [x, y] = row.household
    place([x, y], () => {
      // The family's stained glass or first market should still read at
      // ordinary follow zoom. Stamp by nearest neighbour so individual
      // mullions stay crisp when the landmark is enlarged.
      const door = canvas(40, 40)
      door.translate(20, 30)
      if (style.hearth === 'wagon') cottage(door, style, 0, true)
      else market(door, style, false, true)
      g.drawImage(door.canvas, -24, -36, 48, 48)
    })
    if (style.hearth === 'wagon') place([x + 42, y + 6], () => hearthCart(g, style))
    else place([x + 30, y + 9], () => lamp(g, !style.closed))
  }
}

type Parcel = {
  texture: Texture
  stamp: string
  tick: number
  people: Neighbour[]
  smoke: Vec[]
  closed: boolean
}

function refresh(frame: Frame, p: Vec, id: number, s: Side, closed: boolean, prior?: Parcel): Parcel {
  const view = frame.basin!,
    t = view.teams[s]
  const site = id < 0 ? -1 : id
  const built: Structure[] = []
  const home = site < 0
  let rebuilding = false
  let doors = ''
  for (const b of view.buildings) {
    if (b.site !== site || b.owner !== s || b.vacant) continue
    if (b.span !== undefined && b.span > 0) continue
    if (!home && !b.hp) rebuilding = true
    if (b.progress < 1 || (!techLevel(b.kind) && !ECONOMY.some((k) => k === b.kind))) continue
    built.push(b)
    doors += b.x + ',' + b.y + '/'
  }
  const family = t.phase ? t.primary : null,
    path = t.phase >= 2 ? t.path : null
  const powered = !!family && workingTech(view, s) >= Math.min(2, t.phase)
  const hearth = home ? t.household : undefined
  // Encounter pairing is public and fixed for the round. It affects only
  // roof tones, crops, and clock offsets, never the surveyed coordinates.
  const seed =
    Math.round(p.x + p.y * 100) +
    (view.sites[6]?.name.charCodeAt(1) ?? 0) * 37 +
    (view.sites[8]?.name.charCodeAt(0) ?? 0)
  const era = home ? t.era : Math.min(3, settlementRank(view.sites[site]))
  const stamp = [s, era, t.legend?.id, family, path, powered, seed, hearth, closed, rebuilding, doors].join('/')
  if (prior?.stamp === stamp) {
    prior.tick = frame.tick
    return prior
  }
  const style: Style = {
    legend: t.legend?.id,
    s,
    era,
    family,
    path,
    powered,
    seed,
    hearth,
    closed,
    rebuilding,
    established: built.length > 0,
  }
  const row = district(id)
  const texture = pave(p, id, style, built)
  const count = Math.min(row.lanes.length, (home ? 2 : 1) + era)
  const people = row.lanes.slice(0, count).map(([a, b], i) => ({
    from: pad(p, a),
    to: pad(p, b),
    offset: Math.floor(seed / 31) + i * 153,
    basket: home ? i >= 2 : i < 2,
  }))
  const smoke = [pad(p, row.fire)]
  if (hearth === 'wagon' && row.household) {
    const [x, y] = row.household
    smoke.push(pad(p, [x - 9, y - 52]))
  }
  if (era) {
    const [x, y] = row.roofs[0]
    smoke.push(pad(p, [x - 8, y - 45]))
  }
  if (home && family === 'industry' && path !== 'alien' && powered) {
    const height = path ? 142 : 114,
      dx = t.era === 1 ? 28 : 41
    smoke.push({ x: p.x - dx, y: p.y - height }, { x: p.x + dx, y: p.y - height + (path ? 13 : 0) })
  }
  prior?.texture.destroy(true)
  return { texture, stamp, tick: frame.tick, people, smoke, closed }
}

// The atlas draws each road outwards. Return the wagons along the same
// bends, fitting whole tiles between turns to keep the rails continuous.
type TradeRoad = Journey & { tiles: (Vec & { angle: number; scale: number; at: number })[] }
const routes = new WeakMap<Trail, TradeRoad>()
function tradeRoute(trail: Trail): TradeRoad {
  const cached = routes.get(trail)
  if (cached) return cached
  const points = trail.points
  const stops = [{ ...points[points.length - 1], distance: 0 }]
  const tiles: TradeRoad['tiles'] = []
  let distance = 0
  for (let i = points.length - 2; i >= 0; i--) {
    const a = points[i + 1], b = points[i]
    const dx = b.x - a.x, dy = b.y - a.y
    const length = Math.hypot(dx, dy)
    if (!length) continue
    const angle = Math.atan2(dy * TILT, dx)
    const projected = Math.hypot(dx, dy * TILT)
    const n = Math.ceil(projected / 28), scale = (projected / n + 2) / 24
    for (let j = 0; j < n; j++) {
      const u = (j + 0.5) / n
      tiles.push({ x: a.x + dx * u, y: a.y + dy * u, angle, scale, at: distance + length * u })
    }
    distance += length
    stops.push({ x: b.x, y: b.y, distance })
  }
  const road = { stops, distance, tiles }
  routes.set(trail, road)
  return road
}

// One ground texture per town, shared tiny activity atlas, pooled sprites.
// No transform, worker path or resident count enters the simulation.
export class Districts extends Container {
  private cache = new Map<number, Parcel>()
  private atlas?: ReturnType<typeof activityAtlas>
  private news = new Homecoming()
  private shifts = new Shifts()
  private step = { along: 0, inward: false, opacity: 1, step: 0 }
  private trace = { x: 0, y: 0, left: false, angle: 0 }
  private used = 0

  reset() {
    this.news = new Homecoming()
    this.shifts = new Shifts()
    for (const p of this.cache.values()) p.tick = -1
  }
  locate(p: Vec) {
    this.news.locate(p)
  }

  private place(
    tex: Texture,
    x: number,
    y: number,
    z: number,
    alpha = 1,
    flip = false,
    ground = false,
    angle = 0,
  ) {
    let sprite = this.children[this.used++] as Sprite | undefined
    if (!sprite) {
      sprite = new Sprite()
      this.addChild(sprite)
    }
    sprite.texture = tex
    sprite.anchor.set(0.5, ground ? 0.5 : 19 / 24)
    sprite.visible = true
    sprite.alpha = alpha
    sprite.rotation = angle
    sprite.scale.set(flip ? -z : z, z)
    sprite.position.set(Math.round(x), Math.round(y))
  }

  private smoke(px: number, py: number, z: number, now: number, offset: number, direction = 1) {
    const puff = this.atlas!.road[tile.smoke]
    for (let i = 0; i < 3; i++) {
      const r = ((now + offset + i * 64) % 192) / 192
      this.place(
        puff,
        px + direction * (r * r * 14 + Math.sin(r * 7) * 3) * z,
        py - r * 42 * z,
        z * (0.95 + r),
        0.9 * (1 - r),
      )
    }
  }

  private roads(f: Frame, me: Side, ox: number, oy: number, z: number, w: number, h: number, quiet: boolean) {
    const view = f.basin!,
      sites = view.sites,
      atlas = this.atlas!.road
    const visible = (x: number, y: number) => x > -50 && x < w + 50 && y > -40 && y < h + 72
    const culture = f.basin!.teams[me].primary
    const paving = culture === 'industry' ? tile.rail : culture === 'arcane' ? tile.rune :
      culture === 'savage' ? tile.bone : tile.tracks
    const now = quiet ? 0 : f.tick
    for (const trail of f.basin!.frontier ? [] : tradeLinks(f.basin!, me, f.tick)) {
      const road = tradeRoute(trail)
      const run = road.distance - 320
      if (run <= 0) continue
      for (const p of road.tiles) {
        // The last stretch at each end is already paved by the district.
        if (p.at < span - 56 || p.at > road.distance - (span - 56)) continue
        const x = ox + p.x * z, y = oy + p.y * TILT * z
        if (!visible(x, y) || !visibility(f, me, p)) continue
        const alpha = paving === tile.rune ? 0.77 + 0.22 * Math.cos(p.at / 55 - now / 19) : 0.9
        this.place(atlas[paving], x, y, z * p.scale, alpha, false, true, p.angle)
      }
      const count = Math.ceil(run / 800)
      for (let i = 0; i < count; i++) {
        const d = (now * 1.38 + ((i + 0.5) * run) / count) % run
        const t = this.trace
        if (!travel(road, d + 160, t)) continue
        const x = ox + t.x * z, y = oy + t.y * TILT * z
        if (!visible(x, y) || !visibility(f, me, t)) continue
        const fade = Math.min(1, d / 42, (run - d) / 42)
        const rise = paving === tile.rune ? 8 + 3 * Math.sin(now / 15) : 2 + Math.sin(now / 3)
        this.place(atlas[tile.cart + me], x, y - rise * z, z * 1.6, fade, t.left)
        if (paving === tile.rail && !quiet && fade === 1 && z > 0.64)
          this.smoke(x, y - 22 * z, z, now, i * 27, t.left ? 1 : -1)
        if (paving === tile.rune)
          this.place(atlas[tile.glint], x, y - (rise + 30) * z, z * 1.25, fade)
      }
    }
    for (const { site, posts } of sectors(sites)) {
      const p = sites[site]
      if (!p) continue
      for (const post of posts) {
        const x = ox + post.x * z,
          y = oy + post.y * TILT * z
        if (!visible(x, y)) continue
        const scale = Math.max(1, z * 1.55)
        const reverse = post.x > MID.x
        let marker = p.owner < 0 ? tile.neutral : tile.owned + p.owner
        const seat = f.partner && siteSeat(view, site)
        if (seat !== undefined) {
          if (!view.journey?.realms) marker = tile.shared
          else marker = visibility(f, me, p) === 2 ? tile.captain + seat : tile.neutral
        }
        this.place(atlas[marker], x, y, scale, 1, reverse)
        if (p.contested) this.place(atlas[tile.disputed], x, y, scale, 1, reverse)
      }
      if (p.name !== 'wagon') continue
      const road = wagonRoad(p)
      if (!p.rescue) {
        for (const a of road.ruts) {
          const x = ox + a.x * z,
            y = oy + a.y * TILT * z
          if (visible(x, y)) this.place(atlas[tile.tracks], x, y, z * 1.25, a.opacity, false, true, a.angle)
        }
        for (const a of road.signs) {
          const x = ox + a.x * z,
            y = oy + a.y * TILT * z
          if (!visible(x, y)) continue
          const flip = a.x > MID.x,
            scale = Math.max(1.1, z * 1.8)
          this.place(atlas[tile.sign], x, y, scale, 1, flip)
          if (!quiet && z > 0.64)
            this.smoke(x + (flip ? 7 : -7) * scale, y - 3 * scale, z, f.tick, a.y, flip ? 1 : -1)
        }
        continue
      }

      // An illustrated trace, not a second escort. A spent flag may have
      // changed hands already. Follow the recipient saved on the day.
      const { at, side } = p.rescue
      const route = road.home[side],
        distance = (f.tick - at) * 2.7
      if (distance < 0 || distance > route.distance + 150) continue
      if (quiet) {
        const x = ox + p.x * z,
          y = oy + p.y * TILT * z
        if (visible(x, y))
          for (const dx of [-52, 52]) this.place(atlas[tile.glint], x + dx * z, y - 16 * z, z * 1.55)
        continue
      }
      for (let i = 5; i >= 0; i--) {
        const d = distance - i * 28,
          t = this.trace
        if (!travel(route, d, t)) continue
        const x = ox + t.x * z,
          y = oy + t.y * TILT * z
        if (!visible(x, y)) continue
        const fade = Math.min(1, d / 36, (route.distance - d) / 44)
        if (i)
          this.place(atlas[tile.trail + side], x, y, z * 1.25, fade * (6 - i) * 0.16, false, true, t.angle)
        else {
          this.place(atlas[tile.cart + side], x, y - 4 * z, z * 1.65, 0.93 * fade, t.left)
          this.place(atlas[tile.glint], x + (t.left ? 11 : -11) * z, y - 32 * z, z * 1.05, fade)
        }
      }
    }
  }

  update(f: Frame, me: Side, ox: number, oy: number, z: number, w: number, h: number, quiet: boolean) {
    this.used = 0
    const view = f.basin
    if (view) {
      const { road: atlas, logger, grocer } = (this.atlas ??= activityAtlas())
      const now = quiet ? 0 : f.tick
      const parcel = (p: Vec, s: Side, id: number) => {
        const x = ox + p.x * z,
          y = oy + p.y * TILT * z
        const wide = span * z,
          high = (id < 0 ? homeHeight : span) * z
        if (x < -wide || y < -high || x > w + wide || y > h + high) return
        const schedule = id < 0 ? view.teams[s].evacuation : view.sites[id].evacuation
        const phase = activity(schedule, f.tick),
          closed = phase !== 'productive'
        const turn = this.shifts.read(id, s, schedule)
        let workers: Neighbour[]
        if (id === 2) {
          workers = bridgeHands
          for (const { from, to } of workers) {
            const x = ox + from.x * z
            this.place(
              atlas[tile.lane],
              x,
              oy + (from.y - 23) * TILT * z,
              z * 1.85,
              1,
              false,
              true,
              Math.PI / 2,
            )
            this.place(
              atlas[tile.lane],
              ox + ((from.x + to.x) / 2) * z,
              oy + from.y * TILT * z,
              z * 1.95,
              1,
              false,
              true,
            )
            this.place(atlas[closed ? tile.shut : tile.open], x, oy + (from.y - 10) * TILT * z, z * 1.6)
          }
        } else {
          let city = this.cache.get(id)
          if (city?.tick !== f.tick) {
            city = refresh(f, p, id, s, closed, city)
            this.cache.set(id, city)
          }
          this.place(city.texture, x, y, z * resolution, 1, false, true)
          workers = city.people
          if (!closed && !quiet && z >= 0.65)
            for (const spot of city.smoke) {
              const px = ox + spot.x * z,
                py = oy + spot.y * TILT * z
              if (px < -48 || py < -30 || px > w + 32 || py > h + 78) continue
              this.smoke(px, py, z, now, spot.y)
            }
        }
        if (phase === 'disrupted' || z < 0.65) return
        const step = this.step
        // Match the settlement's normal, fleeing and returning strides.
        const ticks = phase === 'evacuating' ? 3 : phase === 'returning' ? 5 : 4
        for (let i = 0; i < workers.length; i++) {
          const { from, to, offset, basket } = workers[i]
          resident(step, schedule, f.tick, offset, quiet, turn)
          if (!step.opacity) continue
          const px = ox + (from.x + (to.x - from.x) * step.along) * z
          const py = oy + (from.y + (to.y - from.y) * step.along) * TILT * z
          if (px < -18*z || py < -4*z || px > w + 18*z || py > h + 26*z) continue
          const stride = quiet || step.along === 1 ? 0 : Math.floor((now + offset) / ticks) & 7
          this.place(
            (basket ? grocer : logger)[phase][stride],
            px,
            py,
            z,
            step.opacity,
            step.inward ? to.x > from.x : to.x < from.x,
          )
        }
      }
      for (const s of SIDES) if (hasCamp(view, s)) parcel(CAMPS[s], s, -1 - s)
      for (let i = 0; i < view.sites.length; i++) {
        const site = view.sites[i]
        if (site.owner !== -1 && town(site) && !view.frontier?.towns.some(t=>t.site===i)) parcel(site, site.owner, i)
      }
      if (!quiet && z > 0.52) {
        for (const b of view.buildings) {
          if (!b.hp || b.vacant || b.down || b.progress < 1) continue
          const k = b.kind,
            production = k === 'foundry' || k === 'factory' || k === 'smith'
          if (!production && k !== 'barracks' && k !== 'yard' && k !== 'training' && k !== 'range') continue
          const t = view.teams[b.owner]
          const x = ox + b.x * z,
            y = oy + b.y * TILT * z
          if (x < -60 || x > w + 60 || y < -40 || y > h + 165) continue
          const style = districtKind(t.era, t.phase >= 2 ? t.path : t.phase ? t.primary : null)
          const top = y - 1.53 * z * ((t.era === 0 ? 16 : k === 'barracks' ? 28 : 22) + (t.era === 3 ? 5 : 0))
          if (k === 'smith' && (style === 'wood' || style === 'stone' || style === 'industry')) {
            this.smoke(x - 34 * z, top - 28 * z, z * 1.2, now, b.x)
            this.smoke(x + 34 * z, top - 12 * z, z, now, b.y)
          } else if (k === 'barracks' && style === 'industry') {
            const offset = (t.era >= 2 ? 26 : 19) * 1.53 * z
            for (const sign of [-1, 1])
              this.smoke(x + sign * offset, top - (14 + 5 * t.era) * 1.53 * z, z, now, b.x + sign * 40)
          } else if (k === 'training' && style === 'industry') {
            this.smoke(x - 28 * z, top - 32 * z, z, now, b.x)
            this.smoke(x + 28 * z, top - 20 * z, z, now, b.y)
          } else if ((production && k !== 'smith') || style === 'industry') {
            this.smoke(x - 18 * z, top - 32 * z, z * 1.2, now, b.x)
            if (k === 'factory' || k === 'foundry')
              this.smoke(x + 15 * z, top - 23 * z, z, now, b.y)
          } else if (style === 'arcane' || style === 'alien') {
            const period = ((now + Math.floor(b.x)) % 127) / 127
            const spread = period * 8 + 12
            this.place(
              atlas[tile.glint],
              x + Math.cos(6.28 * period) * spread * z,
              top - 30 * z - period * 35 * z,
              z,
              0.75 * Math.sin(period * Math.PI),
            )
          }
        }
      }
      this.roads(f, me, ox, oy, z, w, h, quiet)
      const hearth = view.teams[me].household
      const spot = this.news.update(f, me)
      if (spot) {
        const door = householdDoor(me)
        const wagon = hearth === 'wagon' && door.x === spot.x && door.y === spot.y
        const hall = CAMPS.some((p) => p.x === spot.x && p.y === spot.y)
        const x = ox + (spot.x + (wagon ? (me ? -16 : 16) : 0)) * z,
          y = oy + spot.y * TILT * z,
          spread = hall ? 78 : wagon ? 58 : 49
        const range = (spread + 22) * z
        if (x < -range || y < -range || x > w + range || y > h + range) return this.hideUnused()
        for (const sign of [-1, 1]) {
          const gleam = quiet ? 1 : 1 + 0.18 * Math.sin(now / 10 + sign)
          this.place(atlas[tile.glint], x + sign * spread * z, y - 5 * z, Math.max(1, z * 1.6) * gleam)
          this.place(atlas[tile.glint], x + sign * (spread - 7) * z, y - 24 * z, Math.max(0.8, z) * gleam)
        }
      }
    }
    this.hideUnused()
  }
  private hideUnused() {
    for (let i = this.used; i < this.children.length; i++) this.children[i].visible = false
  }
}
// Low relief scenery only. No flags, health bars or fake collision.
function workyard(g: Brush, family: Family, path: Path | null, online: boolean) {
  const palette = {
    '#': '#473542',
    s: '#798394',
    d: '#4d6276',
    w: '#ffebc1',
    l: '#f8ffe5',
    b: '#82553e',
    r: '#b67443',
    e: '#d98e32',
    p: '#8447bd',
    m: '#d286ff',
    v: '#42286e',
    a: online ? '#64f4eb' : '#73878a',
    f: online ? '#ff762c' : '#9a6441',
    g: '#668a3f',
  }
  g.save()

  oval(g, '#6d874a', 0, 0, 32, 14)
  if (family === 'industry') {
    for (let i = -2; i < 3; i++) {
      rect(g, '#62717c', i * 10 - 6, -6, 10, 13)
      rect(g, '#a6adb3', i * 10 - 6, -7, 9, 13)
      rect(g, '#cbc7b7', i * 10 - 5, -5, 2, 2)
    }
    if (path === 'alien') {
      oval(g, '#31385c', 0, -4, 20, 9)
      oval(g, palette.a, 0, -6, 17, 7)
      oval(g, '#546c98', 0, -7, 13, 6)
      stamp(
        g,
        ['...###...', '..#lal#..', '.#laaad#.', '#aaaaadd#', '.ddaaadd.', '..ddddd..', '...#a#...'],
        -5,
        -16,
        palette,
      )
    } else {
      for (const x of [-23, -9, 5])
        stamp(
          g,
          [
            '.#########.',
            '#lsllllssd#',
            '#sssssddds#',
            '#dwwdddeed#',
            '#dwwdddeed#',
            '#ddddddddd#',
            '.#########.',
          ],
          x,
          -7,
          palette,
        )
      if (path === 'modern')
        for (const x of [10, 18])
          stamp(
            g,
            [
              '######',
              '#ssss#',
              '#dddd#',
              '#lssl#',
              '#dddd#',
              '#ssss#',
              '#dddd#',
              '#lssl#',
              '#dddd#',
              '#dddd#',
              '#dddd#',
              '######',
            ],
            x,
            -19 - (x % 5),
            palette,
          )
    }
  } else if (family === 'arcane') {
    if (path === 'mythic') {
      for (let i = 0; i < 5; i++)
        oval(g, i % 2 ? '#cb8641' : '#774027', 0, -i * 1.4, 24 - i * 2, 10 - i * 0.6)
      for (const x of [-9, 3, 10]) {
        oval(g, '#5c3550', x, -10, 6, 9)
        oval(g, '#ffdc8c', x, -11, 5, 8)
        rect(g, '#fff5c4', x - 3, -16, 3, 4)
        rect(g, '#dc8650', x + 1, -11, 3, 3)
      }
      rect(g, '#ac6036', -20, -3, 36, 3)
    } else {
      const crystal = [
        '....p....',
        '...pmp...',
        '..plmmp..',
        '.pllmmpp.',
        'pllmmmppv',
        'plmmmmppv',
        'pmmmmpppv',
        '.pmmpppv.',
        '..ppppv..',
        '...ppv...',
        '....v....',
      ]
      for (const x of [-23, -10, 8]) stamp(g, crystal, x, -11 + Math.floor(x / 5), palette)
      if (path === 'magic') {
        g.save()
        g.scale(1.8, 2)
        stamp(g, crystal, -6, -15, palette)
        g.restore()
      }
    }
  } else {
    oval(g, '#9d6c3b', 0, -1, 24, 9)
    for (const x of [-21, -13, -5, 3, 11, 19])
      stamp(g, ['..w..', '.www.', '.bbb.', '.rbb.', '.rbb.', '.rbb.', '.bbb.', '.bbb.'], x, -14, palette)
    rect(g, '#71442e', -20, -3, 40, 3)
    stamp(
      g,
      ['.www..www.', 'wwlwwwwlww', 'w.wwwwww.w', '..w##w##..', '...wwww...', '...w.w....'],
      -20,
      -6,
      palette,
    )
    if (path === 'monster')
      stamp(
        g,
        [
          'p......p..',
          'ppv..vpp..',
          'vpmmmmppv.',
          '.plmmmlpp.',
          '.p##m##pv.',
          'vpppppppv.',
          'vpwpppwpv.',
          'v...v...v.',
        ],
        6,
        -8,
        palette,
      )
    if (path === 'horde')
      for (const x of [-26, 21])
        stamp(
          g,
          ['....e.', '..ef..', '.effe.', '.efwe.', 'efwwe.', '.fwef.', 'brrbbb', '.b..b.'],
          x,
          -6,
          palette,
        )
  }
  g.restore()
}
