import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { atlas, BANK, CROSSINGS, FROST, PIERS, configureWorld, riverRoutes, setIceFord, travelFactor } from '../src/game/atlas'
import { Battle } from '../src/game/battle'
import { watchfires } from '../src/game/beacons'
import { defaultPlan } from '../src/game/content'
import { resetLandscape } from '../src/game/landscape'
import { departurePier, isWater, makeSites } from '../src/game/map'
import { CAMPS, FIELD, MID, SIDES, TILT, dist2, homeBank } from '../src/game/model'
import { Navigation } from '../src/game/navigation'
import { Nearby } from '../src/game/nearby'
import { layout } from '../src/game/rampart'
import { region } from '../src/game/regions'
import { RouteAtlas } from '../src/game/routes'
import { COLS, ROWS, FieldIntel, exploredCell, sight, visibility } from '../src/game/vision'
import { pack, unpackSolo } from '../src/game/wire'
import { LAND_SCALE, apron } from '../src/view/terrain'
import { sectors } from '../src/view/territory'
import { continuousView } from '../src/view/worldMotion'

// The classic column was recorded before adding a second map size. Include
// the movement raster as well as visible coordinates, trails and clearings.
const snapshots = [
  [0, 'aff3f9bce216a687ce9f9a962593318b4f1603cfeb173761863da7556e82b914',
    '48e307a49887c59f224369a77af0c1e635d4cf72732b085da9df28dfe8561302'],
  [351, '6a49b61853980a787000dff81c244132d5bcffefa9e10d5e7445f80cca87a920',
    '13b52bb4b10d080a43a9b6affe09d1eeedd593ae191e56a6809effec723a925c'],
  [4711, '049be9696385dce6cbe8f2acd855f25d034ddfc2603432551f5314cddbdd3e8b',
    '643c34c1d79bd313d18b2a80f2de392c7f85c5401c9fe87a1bd675fe0c956557'],
  [0xffffffff, '90ccad1ef4df2fe9e69828b3c7c7f6d4f26125a7877980ea42135c1872f8e163',
    '4ee794906b57d03021bb9aba984ef2ef57dc3043b47838759a99ccabf36b09cf'],
] as const

test('same-seed map switches restore classic terrain, roads, movement costs and projected boundaries', () => {
  for (const [seed, classic, large] of snapshots) {
    const maps = new Map<boolean, string>()
    for (const expanded of [false, true, false, true]) {
      configureWorld(seed, true, expanded)
      const sites = makeSites(seed, false, false, expanded)
      assert.equal(atlas.expandedTowns, true)
      assert.equal(atlas.borderlands, expanded)
      assert.deepEqual([FIELD.width, FIELD.height], expanded ? [10240, 9216] : [8600, 7600])
      assert.equal(MID.y, FIELD.height / 2)
      assert.deepEqual(riverRoutes(), CROSSINGS)
      assert.equal(LAND_SCALE, expanded ? 2.96 : 2.55)
      const pad = apron(false)
      assert((FIELD.width + 2 * pad.x) / LAND_SCALE <= 4096)
      assert((FIELD.height * TILT + 2 * pad.y) / LAND_SCALE <= 4096)
      const samples = []
      for (let y = 13; y < FIELD.height; y += 57)
        for (let x = 11; x < FIELD.width; x += 59) samples.push(travelFactor({x, y}))
      const fields = [FIELD, MID, CAMPS, BANK, CROSSINGS, FROST, PIERS, atlas.biome, sites, atlas.trails, atlas.groves, samples]
      assert.equal(createHash('sha256').update(JSON.stringify(fields)).digest('hex'), expanded ? large : classic)
      const zones = sectors(sites), beacons = watchfires()
      const towns = sites.slice(0, 2).map((p, i) => {
        const c = layout(i, 0)!.center
        assert.equal(dist2(c, p), 0)
        return region(p.x, p.y)
      })
      const record = JSON.stringify([zones, beacons, towns])
      if (maps.has(expanded)) assert.equal(record, maps.get(expanded))
      assert.notEqual(record, maps.get(!expanded))
      maps.set(expanded, record)
      setIceFord(FROST)
    }
  }
})

test('the longer river keeps both landings accessible without lengthening the first village trip', () => {
  for (let seed = 0; seed < 90; seed++) {
    const sites = makeSites(seed, false, false, true)
    assert(CROSSINGS.includes(MID.y))
    assert(isWater({ x: MID.x, y: FROST }, false))
    assert(!isWater({ x: MID.x, y: FROST }, true))
    for (const s of SIDES) {
      assert.equal(departurePier(sites[3], s), homeBank(s))
      assert.equal(PIERS[s].y, sites[3].y)
      assert(!isWater(PIERS[s], false))
      assert(dist2(CAMPS[s], sites[s]) < 1320 ** 2)
    }
    for (const site of sites) {
      assert(site.x >= 400 && site.x <= FIELD.width - 400)
      assert(site.y >= 400 && site.y <= FIELD.height - 400)
      assert(!isWater(site, false))
    }
    for (const road of atlas.trails) for (const p of road.points) assert(!isWater(p, false))
  }
})

test('last sightings survive a classic restore but stay out of the larger world with the same seed', () => {
  const intel = new FieldIntel()
  const frame = (borderlands?: true) => {
    const g = new Battle(40, 1, {
      seed: 351, growth: true, adventure: true, opening: true, borderlands, plans: [defaultPlan(), defaultPlan()],
    }, true)
    Object.assign(g.heroes[0], { x: FIELD.width - 40, y: FIELD.height - 40 })
    return unpackSolo(pack(g))
  }
  const original = frame(), town = original.basin!.sites[1]
  town.owner = 1
  Object.assign(original.heroes[0], { x: town.x, y: town.y })
  intel.project(original, 0)
  assert.equal(visibility(original, 0, town), 2)
  const memory = JSON.parse(JSON.stringify(intel))
  assert.equal(memory.lastSeed, 351)
  const larger = frame(true), otherTown = larger.basin!.sites[1]
  intel.project(larger, 0)
  assert.equal(visibility(larger, 0, otherTown), 0)
  assert.equal(larger.basin!.sites[1].owner, -1)
  assert.equal(dist2(larger.basin!.sites[1], otherTown), 0)
  assert(dist2(otherTown, town) > 0)
  Object.assign(intel, memory)
  const restored = frame()
  intel.project(restored, 0)
  assert.equal(visibility(restored, 0, town), 0)
  assert.equal(restored.basin!.sites[1].owner, 1)
})

test('a party at the southeast edge is visible, targetable and able to navigate after each resize', () => {
  const nav = new Navigation({ buildings: [], freeze: false, journey: { founded: false } })
  for (const borderlands of [undefined, true, undefined, true] as const) {
    const g = new Battle(40, 1, {
      seed: 351, growth: true, adventure: true, opening: true, borderlands, plans: [defaultPlan(), defaultPlan()],
    }, true)
    const b = g.basin!, corner = { x: FIELD.width - 40, y: FIELD.height - 40 }
    Object.assign(g.heroes[0], corner)
    assert(b.journey!.join(corner, 'pike'))
    g.army.refreshRoster(b)
    const slots: number[] = []
    g.army.nearby(corner, 64, u => slots.push(u.slot), 0)
    assert.deepEqual(slots, [b.units(0)[0].slot])
    const points = [corner, ...Array.from({ length: 28 }, (_, i) => ({ x: 40 + i, y: 90 }))]
    const grid = new Nearby(64)
    grid.refresh(points)
    assert.deepEqual(grid.at(corner, 64, points), [corner])

    b.survey[0].refresh(b, 0)
    assert.deepEqual([COLS, ROWS], borderlands ? [160, 144] : [135, 119])
    assert(b.survey[0].live(corner))
    const explored = b.teams[0].explored!
    assert.equal(explored.length, Math.ceil(COLS * ROWS / 6))
    assert(exploredCell(explored, corner))
    const frame = unpackSolo(pack(g))
    assert.equal(sight(frame, 0).length, COLS * ROWS)
    assert.equal(sight(frame, 0).at(-1), 2)
    assert.equal(visibility(frame, 0, corner), 2)
    assert.equal(visibility(frame, 0, { ...corner, x: FIELD.width }), 0)
    assert.equal(continuousView(frame, { ...frame, basin: { ...frame.basin!, borderlands: borderlands ? undefined : true } }, 0), false)

    nav.refresh()
    const target = { x: corner.x - 620, y: corner.y - 600 }
    const step = nav.walk(corner, target, 0)
    assert(dist2(step, target) < dist2(corner, target))
    assert(dist2(step, corner) < 80 ** 2)
    assert(step.x < FIELD.width && step.y < FIELD.height)
  }
})

test('live marches and route previews detour only around capitals still standing on either map', () => {
  const state = { founded: true, peaceAt: undefined as number | undefined }
  const nav = new Navigation({ buildings: [], freeze: false, journey: state })
  const previews = new RouteAtlas()
  for (const borderlands of [undefined, true, undefined] as const) {
    const g = new Battle(40, 1, {
      seed: 351, growth: true, adventure: true, opening: true, borderlands, plans: [defaultPlan(), defaultPlan()],
    }, true)
    const b = g.basin!, view = b.snapshot()
    // Isolate the capital footprint from walls, trees and defenders.
    view.buildings = []
    view.creatures = []
    resetLandscape()
    for (const side of SIDES) {
      const camp = CAMPS[side], dir = camp.x > FIELD.width / 2 ? -1 : 1
      const start = { x: camp.x - dir * 400, y: camp.y }
      const goal = { x: camp.x + dir * 530, y: camp.y, mission: 'guard' as const, post: -1, site: -1 }
      assert(b.journey!.join(start, 'pike'))
      const soldier = b.units(0).find(u => u.hp && !dist2(u, start))!
      for (const standing of [true, false, true]) {
        state.founded = side === 1 || standing
        state.peaceAt = side === 1 && !standing ? 1222 : undefined
        Object.assign(view.journey!, state)
        nav.refresh()
        let at = start, closest = Infinity
        for (let i = 0; i < 100 && dist2(at, goal) > 360 ** 2; i++) {
          const step = nav.walk(at, goal, 0)
          const k = Math.max(1, Math.sqrt(dist2(step, at)) / 12)
          at = { x: at.x + (step.x - at.x) / k, y: at.y + (step.y - at.y) / k }
          closest = Math.min(closest, Math.sqrt(dist2(at, camp)))
        }
        assert(dist2(at, goal) <= 360 ** 2)
        assert(standing ? closest > 65 : closest < 24)
        const { walk } = previews.compare(view, 0, goal, [soldier])
        const detour = Math.max(...walk.points.map(p => Math.abs(p.y - camp.y)))
        assert(standing ? detour > 65 : detour < 24)
      }
    }
  }
})
