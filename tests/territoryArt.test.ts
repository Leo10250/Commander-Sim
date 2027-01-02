import test from 'node:test'
import assert from 'node:assert/strict'
import { alarm, EVACUATE, QUIET, RETURN } from '../src/game/activity'
import type { Evacuation } from '../src/game/content'
import { dist2, FIELD, MID, SIDES, type Vec } from '../src/game/model'
import { BANK, isWater, makeSites } from '../src/game/map'
import { sectors } from '../src/view/territory'
import { bridgeHands, householdDoor, resident, Shifts, type Walk } from '../src/view/homestead'
import { travel, wagonRoad } from '../src/view/wagonRoads'

function inside(v: readonly Vec[], p: Vec) {
  let hit = false
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const a = v[i],
      b = v[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit
  }
  return hit
}

test('ten banner sectors meet on dry land, including both alternative crossing layouts', () => {
  for (const [seed, comparison] of [
    [0, false],
    [2, true],
    [9, true],
  ] as const) {
    const v = makeSites(seed, false, comparison)
    const zones = sectors(v)
    assert.equal(zones.length, 10)
    for (const [i, sector] of zones.entries()) {
      assert.equal(sector.site, i)
      assert.deepEqual(
        v.filter((p) => inside(sector.outline, p)),
        [v[i]],
      )
      for (const post of sector.posts) {
        assert(inside(sector.outline, post))
        assert(!isWater(post, false))
      }
    }
    for (const hand of bridgeHands) {
      assert(inside(zones[2].outline, hand.from))
      assert(inside(zones[2].outline, hand.to))
    }
    for (let x = 695; x < FIELD.width - 695; x += 13)
      for (let y = 3; y < FIELD.height; y += 11) {
        const p = { x, y }
        const owners = zones.filter((z) => inside(z.outline, p))
        assert(owners.length <= 1)
        if (Math.abs(x - MID.x) > BANK) assert.equal(owners.length, 1)
        if (isWater(p, false)) assert.equal(owners.length, 0)
      }
    const map = zones.map((z) => JSON.stringify(z))
    for (const site of v) Object.assign(site, { owner: 1, contested: true })
    assert.strictEqual(sectors(v), zones)
    assert.deepEqual(
      zones.map((z) => JSON.stringify(z)),
      map,
    )
  }
})

test('every public trail starts at its wagon, crosses on decking and ends at the recipient door', () => {
  // The first two campaigns have wagons on each bank, the final two
  // have both on the same side of the river and both homes across it.
  for (const seed of [11, 53, 71, 133])
    for (const comparison of [false, true]) {
      const sites = makeSites(seed, false, comparison)
      const wagons = sites.filter((p) => p.name === 'wagon')
      assert.equal(wagons.length, 2)
      for (const wagon of wagons) {
        const road = wagonRoad(wagon)
        const other = wagons[1 - wagons.indexOf(wagon)]
        assert(road.signs.length && road.ruts.length)
        for (const p of [...road.signs, ...road.ruts]) assert(!isWater(p, false))
        for (const recipient of SIDES) {
          const journey = road.home[recipient]
          const t = { x: 0, y: 0, left: false, angle: 0 }
          const pos = () => ({ x: t.x, y: t.y })
          assert(!travel(journey, -1, t))
          assert(travel(journey, 0, t))
          assert.deepEqual(pos(), { x: wagon.x, y: wagon.y })
          for (let d = 0; d < journey.distance; d += 2) {
            assert(travel(journey, d, t))
            assert(!isWater(t, false))
            assert(dist2(t, other) > 80 ** 2, 'the rescue must clear the second wagon and its sentries')
          }
          assert(travel(journey, journey.distance, t))
          assert.deepEqual(pos(), householdDoor(recipient))
          assert(!travel(journey, journey.distance + 1, t))
          assert(journey.distance >= Math.sqrt(dist2(wagon,householdDoor(recipient))))
        }
      }
    }
})

test('evacuation, return and a second alarm use host ticks without restarting the work loop', () => {
  const shifts = new Shifts(),
    town: { evacuation?: Evacuation } = {}
  const pose = (tick: number, quiet = false, offset = 133) => {
    const out: Walk = { along: 0, inward: false, opacity: 0, step: 0 }
    const interrupted = shifts.read(0, 0, town.evacuation)
    resident(out, town.evacuation, tick, offset, quiet, interrupted)
    return out
  }
  const start = 164,
    before = pose(start)
  alarm(town, start, true)
  assert.equal(pose(start).along, before.along)
  assert(pose(start + 74).along < before.along)
  assert.deepEqual(pose(start + 20, true), pose(start + 91, true))
  assert.equal(pose(start + EVACUATE).opacity, 0)
  const safe = 500,
    open = safe + QUIET + RETURN
  alarm(town, safe, false)
  assert.equal(pose(open - RETURN - 1).opacity, 0)
  assert.deepEqual(pose(open - RETURN + 10, true), pose(open - 1, true))
  assert(pose(open - 80, false, 40).along > 0.3)
  const tick = open - 46,
    turning = pose(tick)
  assert(turning.along > 0)
  assert.equal(turning.inward, false)
  alarm(town, tick, true)
  assert.equal(pose(tick).along, turning.along)
  assert.equal(pose(tick).inward, true)
  assert.equal(pose(tick + EVACUATE).opacity, 0)
  alarm(town, tick + EVACUATE, false)
  const next = tick + EVACUATE + QUIET + RETURN
  const last = pose(next - 1)
  alarm(town, next, false)
  assert.equal(town.evacuation, undefined)
  assert(Math.abs(last.along - pose(next).along) < 0.02)
})
