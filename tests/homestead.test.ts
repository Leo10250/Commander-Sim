import test from 'node:test'
import assert from 'node:assert/strict'
import { CAMPS, SIDES, dist2, clamp, type Vec } from '../src/game/model'
import { ECONOMY } from '../src/game/content'
import { economicPoint, landmarkPoint, makeSites, stronghold } from '../src/game/map'
import { flatDistance, layout } from '../src/game/rampart'
import { bridgeHands, district, pad, Homecoming, theme, type Pad } from '../src/view/homestead'
import { sectors } from '../src/view/territory'
import { wagonRoad } from '../src/view/wagonRoads'
import { roads } from '../src/view/basinTerrain'
import { LAND_SCALE } from '../src/view/terrain'
import { field } from './fixture'
import { pack, unpack } from '../src/game/wire'

test('mirrored civilian pads clear doors, paths, technology pads and every possible military plot', () => {
  const sites = makeSites(0)
  const towns = [-1, 0, 1, 4, 5]
  const rings = SIDES.flatMap((s) => [...towns, 2].map((i) => layout(i, s)!))
  const military = SIDES.flatMap((s) =>
    towns.flatMap((i) => {
      const p = i < 0 ? CAMPS[s] : sites[i]
      const foundation = landmarkPoint(p, s, i < 0, 1)
      return [
        { ...foundation, y: foundation.y + 76 },
        ...[0, 1, 2].map((k) => landmarkPoint(p, s, i < 0, k)),
        ...ECONOMY.map((_, k) => economicPoint(p, k, i < 0, s)),
        ...(i < 0 ? [stronghold(s, 'yard'), stronghold(s, 'bastion')] : []),
        ...(i === 4 || i === 5
          ? [-63, 0, 63].map((dy) => ({ x: p.x + (i === 4 ? 148 : -148), y: p.y - 12 + dy }))
          : []),
      ]
    }),
  )
  military.push(economicPoint(sites[2], 2, false, 0))
  function clear(p: Vec, radius: number) {
    const why = 'Civilian pad ' + p.x + ',' + p.y
    for (const ring of rings)
      for (const edge of ring.edges)
        assert(
          flatDistance(edge, p) >= (radius + (edge.gate ? 27 : 8)) ** 2,
          why + ' on ' + ring.site + ' span ' + edge.index,
        )
    for (const q of military)
      assert(dist2(p, q) >= (radius + 45) ** 2, why + ' next to plot ' + q.x + ',' + q.y)
    roads((line, width) => {
      for (let j = 1; j < line.length; j++) {
        const [x, y] = line[j - 1],
          dx = line[j][0] - x,
          dy = line[j][1] - y
        const t = clamp(((p.x - x) * dx + (p.y - y) * dy) / (dx * dx + dy * dy), 0, 1)
        assert(
          dist2(p, { x: x + t * dx, y: y + t * dy }) >= (radius + width * LAND_SCALE) ** 2,
          why + ' on road from ' + x + ',' + y,
        )
      }
    })
  }
  for (const { from, to } of bridgeHands) {
    clear({ x: from.x, y: from.y - 10 }, 20)
    clear(from, 10)
    clear(to, 10)
  }
  for (const seed of [351, 1])
    for (const crossing of [true, false]) {
      const sites = makeSites(seed, false, crossing)
      for (const { posts } of sectors(sites)) for (const p of posts) clear(p, 12)
      for (const site of sites)
        if (site.name === 'wagon') {
          for (const sign of wagonRoad(site).signs) clear(sign, 14)
        }
    }
  for (const i of [-1, -2, 0, 1, 4, 5]) {
    const center = i < 0 ? CAMPS[i === -1 ? 0 : 1] : sites[i]
    const { roofs, farms, fire, stalls, workshop, well, household, laundry, pots, lanes } = district(i)
    const footsteps: Pad[] = []
    for (const [[x, y], [u, v]] of lanes) {
      for (let t = 0; t <= 24; t++) footsteps.push([x + ((u - x) * t) / 24, y + ((v - y) * t) / 24])
    }
    const sideProps: Pad[] = stalls.map(([x, y]) => [x + 28, y + 7])
    if (household) sideProps.push([household[0] + 42, household[1] + 6])
    for (const a of [
      ...roofs,
      ...farms,
      fire,
      ...stalls,
      workshop,
      laundry,
      ...pots,
      ...sideProps,
      ...footsteps,
      well,
      ...(household ? [household] : []),
    ]) {
      const p = pad(center, a)
      const radius =
        a === household
          ? 31
          : farms.includes(a) || a === workshop
            ? 46
            : footsteps.includes(a) || sideProps.includes(a)
              ? 10
              : a === fire
                ? 12
                : 22
      clear(p, radius)
    }
  }
})

test('one homecoming highlight lasts two seconds and never replays old milestones', () => {
  const { game, hero, blue, b } = field()
  const changes = new Homecoming()
  const snapshot = (tick: number) => {
    game.tick = tick
    return unpack(pack(game))
  }
  Object.assign(hero, { x: 1370, y: 780 })
  assert.equal(changes.update(snapshot(40), 0), undefined)
  blue.era = 1
  game.tick = 50
  Object.assign(b.sites[6], { owner: 0, spent: true, raisedAt: game.tick, guarded: false })
  b.expeditions.convert(6, 0)
  assert.equal(blue.household, 'wagon')
  assert.equal(changes.update(snapshot(50), 0), undefined)
  blue.era = 2
  Object.assign(b.sites[6], { owner: 1, raisedAt: 209 })
  Object.assign(hero, CAMPS[0])
  const window = pad(CAMPS[0], district(-1).household!)
  assert.deepEqual(changes.update(snapshot(210), 0), window)
  assert.deepEqual(changes.update(snapshot(329), 0), window)
  assert.equal(changes.update(snapshot(330), 0), undefined)
  Object.assign(hero, { x: 1000 })
  changes.update(snapshot(500), 0)
  Object.assign(hero, CAMPS[0])
  assert.equal(changes.update(snapshot(600), 0), undefined)
  changes.locate(CAMPS[1])
  assert.deepEqual(changes.update(snapshot(601), 0), CAMPS[1])
  assert.equal(changes.update(unpack(pack(field().game)), 0), undefined)
})

test('completed home work follows the real slot and never a replacement or remote duplicate', () => {
  const { game, hero, blue, b } = field()
  const changes = new Homecoming()
  const paint = (tick: number, away: boolean) => {
    game.tick = tick
    Object.assign(hero, away ? { x: 1270, y: 790 } : CAMPS[0])
    return changes.update(unpack(pack(game)), 0)
  }
  const door = economicPoint(CAMPS[0], 0, true, 0)
  const post = b.land.add(0, -1, 'barracks', door)
  assert.equal(paint(40, true), undefined)
  post.hp = post.max
  post.progress = 1
  blue.completion = { at: 45, kind: 'barracks', repair: false }
  assert.equal(paint(45, true), undefined)
  assert.deepEqual(paint(80, false), door)
  post.vacant = true
  b.land.add(0, -1, 'range', economicPoint(CAMPS[0], 1, true, 0), true)
  assert.equal(paint(90, false), undefined)
  paint(200, true)
  b.land.add(0, 0, 'range', economicPoint(b.sites[0], 1, false, 0), true)
  blue.completion = { at: 225, kind: 'range', repair: false }
  assert.equal(paint(225, false), undefined)
  const replacement = b.buildings.find((a) => a.kind === 'range' && a.site === -1)!
  replacement.hp = 0
  paint(300, true)
  replacement.hp = replacement.max
  blue.completion = { at: 310, kind: 'range', repair: true }
  paint(310, true)
  replacement.vacant = true
  b.land.add(0, -1, 'tower', economicPoint(CAMPS[0], 2, true, 0), true)
  assert.equal(paint(515, false), undefined)
})

test('architecture changes on the army decision without construction', () => {
  const { blue, input, tick } = field()
  Object.assign(blue, { points: 228, era: 3 })
  assert.equal(theme(blue), null)
  input({ lineage: 'industry' })
  tick(2)
  assert.equal(theme(blue), 'industry')
  input({ lineage: 'alien' })
  tick(2)
  assert.equal(theme(blue), 'alien')
})
