import { test } from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { MID, SIDES, dist2, sign } from '../src/game/model'
import { packSeats, unpack } from '../src/game/wire'
import { GIANT_OPEN_TICKS, giantHealth } from '../src/game/giants'

function bridge() {
  const f = field(40)
  f.b.creatures = []
  f.b.wild.schedule('giants', 0)
  f.tick(2)
  return { ...f, giants: f.b.creatures.filter((m) => m.kind === 'colossus') }
}

test('giants seize the crossing, resist interrupts and sweep both banks, then expose their cores', () => {
  const { b, game, tick, giants } = bridge()
  assert.equal(giants.length, 2)
  assert.equal(b.wild.guarded(2), true)
  for (const s of SIDES) {
    const m = giants[s]
    assert.equal(m.max, giantHealth(40, 0))
    assert.ok(dist2(m, MID) < 130 ** 2)
    const u = b.units(s)[0]
    Object.assign(u, { x: m.x - sign(s) * 50, y: m.y, stun: 5 })
    b.wild.damage(m, 10, s, true, true)
    assert.equal(m.max - m.hp, 6)
    assert.equal(b.fight.locked(m), true)
  }
  tick(118)
  for (const s of SIDES) {
    assert.ok((MID.x - b.units(s)[0].x) * sign(s) > 240)
    assert.ok(b.units(s)[0].hp)
  }
  for (const f of packSeats(game).map(unpack)) {
    // Other patrols can enter the map while the giants wind up.
    for (const giant of giants) {
      const m = f.basin!.creatures.find((mob) => mob.id === giant.id)
      assert.ok(m && m.kind === 'colossus')
      assert.equal(m.openUntil, giant.openUntil)
      assert.ok(m.openUntil! > f.tick && m.openUntil! <= f.tick + GIANT_OPEN_TICKS)
    }
    assert.ok(f.basin!.sites[2].contested)
  }
  // The opening changes damage, then the stone armor returns.
  const checkDamage = (expected: number) => {
    for (const s of SIDES) {
      const m = giants[s]
      const hp = m.hp
      b.wild.damage(m, 10, s, false, true)
      assert.equal(hp - m.hp, expected)
    }
  }
  checkDamage(18)
  tick(GIANT_OPEN_TICKS)
  checkDamage(6)
})

test('focused damage rewards both contributors on a clear, including across the wire', () => {
  const { b, game, tick, giants } = bridge()
  const [first, second] = giants
  b.wild.damage(first, 600, 0, false, true)
  const single = first.max - first.hp
  const before = first.hp
  b.wild.damage(first, 600, 1, false, true)
  assert.equal(before - first.hp, Math.round(single * 1.85))
  for (const f of packSeats(game).map(unpack)) {
    assert.equal(f.basin!.event!.giantCredit, 3)
    assert.equal(f.basin!.creatures[0].jointUntil, game.tick + 180)
  }
  b.wild.damage(first, 9000, 1, false, true)
  assert.ok(b.wild.guarded(2))
  assert.equal(b.teams[0].ward, 0)
  assert.equal(b.loot[0].offer?.kind, 'earthbreak')
  assert.equal(b.loot[0].offer?.eligible, 3)
  b.wild.damage(second, 9000, 0, false, true)
  assert.equal(b.wild.guarded(2), false)
  for (const s of SIDES) assert.equal(b.teams[s].ward, 25)
  tick(122)
  assert.equal(b.event, null)
  for (const f of packSeats(game).map(unpack)) {
    const report = f.basin!.teams[0].aftermath!
    assert.ok(report.cleared)
    assert.equal(report.giants, 2)
  }
})

test('an unresolved giant keeps the bridge closed long after its original deadline', () => {
  const { b, tick, giants } = bridge()
  b.wild.damage(giants[0], 9999, 0, false, true)
  b.event!.left = 0.03
  tick(2)
  assert.equal(b.event!.remaining, 1)
  assert.ok(b.wild.guarded(2))
  assert.equal(b.teams[0].aftermath, undefined)
  assert.equal(b.teams[0].ward, 0)
  assert.deepEqual(b.creatures, [giants[1]])
})

test('featured setup waits for the last caller before warning of giants', () => {
  const { b, game, tick } = field(40, {}, undefined, 351, true)
  b.wild.crisis()
  assert.equal(b.event!.name, 'blood')
  tick(15 * 60)
  assert.ok(b.event!.active)
  assert.ok(b.creatures.some((m) => m.kind === 'caller'))
  game.tick = 100 * 60
  tick(2)
  assert.equal(b.event!.name, 'blood')
  for (const m of b.creatures) if (m.kind === 'caller') b.wild.damage(m, 9999, 0)
  tick(122)
  assert.equal(b.event!.name, 'giants')
  assert.ok(!b.event!.active)
  tick(12 * 60)
  assert.ok(b.event!.active)
  assert.ok(b.wild.blockade())
  for (const q of packSeats(game)) assert.ok(unpack(q).basin!.event!.active)
})
