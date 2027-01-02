// Reproducible stress fixtures, distinct from ordinary matched games.
// node --import tsx bench/fortifications.ts
import { field } from '../tests/fixture'
import { CAMPS, SIDES, dist2, sign, type Vec } from '../src/game/model'
import { economicPoint, aroundAllies, waypoint } from '../src/game/map'
import { layout } from '../src/game/rampart'
import { packSeats, unpack } from '../src/game/wire'
import { MAX_PACKET } from '../src/game/validate'

function crowd(walls: boolean, charge: boolean, squads = false) {
  const { b, game, input } = field(250, {}, 'blood', 127)
  b.creatures = []
  for (const s of SIDES) {
    b.teams[s].era = 3
    const h = game.heroes[s]
    if (walls)
      for (const site of [-1, s, 4 + s, ...(s ? [] : [2])]) {
        if (site >= 0) b.sites[site].owner = s
        const center = site === -1 ? CAMPS[s] : b.sites[site]
        b.land.add(s, site, 'gate', layout(site, s)!.edges[0], true)
        b.land.add(
          s,
          site,
          site === 2 ? 'tower' : 'barracks',
          economicPoint(center, site === 2 ? 2 : 0, site === -1, s),
          true,
        )
        if (site === -1) b.land.add(s, site, 'training', economicPoint(center, 3, true, s), true)
      }
    if (squads) {
      for (const [j, k] of [1 - s, 2, 5 - s].entries()) {
        const p = b.sites[k]
        input({ dispatch: { x: p.x, y: p.y, slot: j + 1, share: 15, op: 'create' } }, s)
      }
    }
    if (charge) input({ order: 'charge' }, s)
    else {
      Object.assign(h, { x: s ? 2660 : 660, y: 1140 })
      for (const u of b.units(s)) {
        if (!u.hp) continue
        u.x = h.x - sign(s) * ((u.slot % 15) - 7) * 16
        u.y = h.y + (Math.floor(u.slot / 15) - 8) * 17
        b.constrain(u, s)
      }
    }
  }
  const ms: number[] = [],
    net: number[] = []
  let trace = 0
  let peak = 0,
    parties = 0
  for (let i = 0; i < 720; i++) {
    const start = performance.now()
    game.advance(false)
    if (game.tick % 2 === 0) {
      ms.push(performance.now() - start)
      const [, frame] = packSeats(game)
      net.push(performance.now() - start)
      const snapshot = unpack(frame)
      if (process.env.BENCH_TRACE) {
        // Compare each unit's packed pose, remaining HP, role and duty plus
        // all site/structure, order, damage, hazard and game-clock state.
        const meta = JSON.stringify({
          ...snapshot,
          ack: undefined,
          protocol: undefined,
          armies: undefined,
          heroes: snapshot.heroes.map((h) => ({ ...h, life: undefined })),
        })
        for (let j = 0; j < meta.length; j++) trace = (Math.imul(trace, 31) + meta.charCodeAt(j)) | 0
        for (const byte of new Uint8Array(frame, 2 + new DataView(frame).getUint16(0)))
          trace = (Math.imul(trace, 31) + byte) | 0
      }
      parties = Math.max(
        parties,
        snapshot.basin!.teams.reduce((n, t) => n + t.squads.filter(Boolean).length, 0),
      )
      peak = Math.max(peak, frame.byteLength)
    }
    game.fx.length = 0
  }
  const report = (v: number[]) => {
    v.sort((a, b) => a - b)
    return [0.5, 0.95, 0.99, 1].map((p) => +v[Math.min(v.length - 1, Math.floor(v.length * p))].toFixed(3))
  }
  if (squads && parties !== 6) throw new Error('did not observe all six detachments')
  console.log(
    JSON.stringify({
      walls,
      charge,
      parties,
      simulation: report(ms),
      withEncoding: report(net),
      overruns: net.filter((t) => t > 1000 / 60).length,
      samples: net.length,
      peak,
      cap: MAX_PACKET,
      ...(process.env.BENCH_TRACE ? { trace } : {}),
    }),
  )
}
// Measure traversing the same ground at a fixed 70 world units per second.
// A forced flank around the exterior is an option. AI attackers can breach.
function walk(points: Vec[], walls: boolean) {
  const { b } = field(40)
  if (walls) b.land.add(1, -1, 'gate', layout(-1, 1)!.edges[0], true)
  b.navigation.refresh()
  let steps = 0
  const at = { ...points[0] }
  for (const to of points.slice(1)) {
    while (dist2(at, to) > 16 ** 2 && steps < 60 * 30) {
      const dest = aroundAllies(at, waypoint(at, to, false), b, 0)
      const n = Math.hypot(dest.x - at.x, dest.y - at.y) || 1
      at.x += ((dest.x - at.x) * 70) / 30 / n
      at.y += ((dest.y - at.y) * 70) / 30 / n
      b.constrain(at, 0)
      steps++
    }
  }
  return steps >= 60 * 30 ? null : +(steps / 30).toFixed(1)
}
const start = { x: 2600, y: 932 },
  rear = { x: 3202, y: 1590 }
const direct = walk([start, rear], false)
const far = walk(
  [
    { x: 3212, y: 296 },
    { x: 3202, y: 1590 },
  ],
  false,
)
const long = walk(
  [
    { x: 3212, y: 296 },
    { x: 2770, y: 305 },
    { x: 2660, y: 460 },
    { x: 2660, y: 1440 },
    { x: 2850, y: 1545 },
    rear,
  ],
  true,
)
console.log({ far, long, extra: far && long ? +(long - far).toFixed(1) : null })
const flank = walk([start, { x: 2665, y: 1440 }, { x: 2850, y: 1545 }, rear], true)
console.log({ direct, flank, extra: direct && flank ? +(flank - direct).toFixed(1) : null })
for (const [walls, charge] of [
  [false, false],
  [true, false],
  [true, true],
])
  crowd(walls, charge)
crowd(true, true, true)
