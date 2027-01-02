import assert from 'node:assert/strict'
import test from 'node:test'
import { field } from './fixture'
import { scoutPreview } from '../src/exploration'
import { HOME_RADIUS } from '../src/game/homeGuard'
import { economicPoint, worksOrder } from '../src/game/map'
import { CAMPS, SIDES, dist2, foe, homeSign, neutral } from '../src/game/model'
import { FIRST_BATCH, FIRST_PERIOD, FOUNDERS, GROWTH_SLOTS } from '../src/game/muster'
import { planMission } from '../src/game/mission'
import { cleanInput, pack, unpack } from '../src/game/wire'

test('Growth starts with a small escort and staffs home from the actual recruits, in both seats', () => {
  const { game, b, tick } = field(40, {}, undefined, 351, true)
  for (const s of SIDES) {
    const f = unpack(pack(game, s))
    assert.equal(f.count[s], 16)
    assert.equal(f.reserves[s], 20)
    assert.equal(f.armies[s].length, GROWTH_SLOTS)
    assert.equal(f.armies[s].filter(u => u.hp && u.guard).length, 4)
    assert.equal(f.armies[s].filter(u => u.hp && !u.guard).length, 12)
    assert(b.units(s).slice(FOUNDERS).every(u => !u.hp && !u.serial))
  }
  tick(FIRST_PERIOD)
  assert.deepEqual(unpack(pack(game)).count, [FOUNDERS, FOUNDERS])
  tick()
  for (const s of SIDES) {
    const f = unpack(pack(game, s))
    assert.equal(f.count[s], FOUNDERS + FIRST_BATCH)
    assert.equal(f.armies[s].filter(u => u.guard).length, 5)
    assert.equal(f.reserves[s], 20)
  }
})

test('Field casualties cannot automatically drain the guard during a siege. A new policy still takes effect', () => {
  const { b, blue, game, left, tick, input } = field()
  blue.alarmUntil = game.tick + 480
  const defenders = left.filter(u => u.guard)
  const column = left.filter(u => u.hp && !u.guard)
  for (const u of column.slice(0, 20)) {
    u.hp = 0
    game.fallen(u)
  }
  tick(4)
  assert.equal(game.army.count(game.heroes[0]), 20)
  assert.equal(defenders.length, 10)
  assert(defenders.every(u => u.guard))
  input({ works: worksOrder(b, -1, 'expedition') })
  tick(2)
  assert.equal(defenders.filter(u => u.guard).length, 1)
})

test('A home crew borrows a guard, pauses for an alarm and finishes without pulling back a field soldier', () => {
  const { game, b, left, hero, blue, tick, input } = field()
  b.creatures = []
  for (const p of b.wilderness) p.guards = 0
  const guards = left.filter(u => u.guard)
  const away = { x: CAMPS[0].x, y: CAMPS[0].y + 1200 }
  Object.assign(hero, away)
  for (const u of left) if (u.hp && !u.guard) Object.assign(u, away)
  tick(120)
  input({ works: worksOrder(b, -1, 'training') })
  tick(60)
  const post = b.buildings.find(p => p.owner === 0 && p.kind === 'training')!
  const worker = left[post.worker]
  assert(worker?.guard)
  assert.equal(worker.duty, post)
  assert.deepEqual(left.filter(u => u.guard), guards)
  assert(!b.land.available(worker))
  blue.alarmUntil = game.tick + 60
  tick(6)
  assert.equal(worker.duty, undefined)
  assert.equal(post.worker, -1)
  assert.equal(post.stalled, true)
  assert.deepEqual(left.filter(u => u.guard), guards)
  tick(65)
  assert(left[post.worker]?.guard)
  tick(60 * 15)
  assert.equal(post.progress, 1)
  assert.equal(post.worker, -1)
  // The same local labor is also available to the automatic repair queue.
  post.hp -= 20
  tick(12)
  assert.equal(post.upgrade, 'training')
  assert(left[post.worker]?.guard)
  tick(60 * 15)
  assert.equal(post.hp, post.max)
  assert.equal(post.worker, -1)
  // The newly built training camp may already have supplied fresh troops.
  assert(guards.every(u => u.guard))
  assert.equal(left.filter(u => u.guard).length, Math.round(game.army.count(hero) / 4))
  assert(left.slice(0, 40).every(u => !u.hp || u.guard || dist2(CAMPS[0], u) > 900 ** 2))
})

for (const s of SIDES) {
  test('Policy orders reassign living units on foot without taking squads, side ' + s, () => {
    const { b, game, tick, input } = field()
    // Isolate troop movement from casualties along the charging column.
    b.creatures = []
    for (const p of b.wilderness) p.guards = 0
    const home = CAMPS[s], units = b.units(s), t = b.teams[s]
    const guards = () => units.filter(u => u.hp && u.guard)
    assert.equal(guards().length, 10)
    const preview = scoutPreview(unpack(pack(game, s)), s, CAMPS[foe(s)])
    assert.equal(preview.remaining, 27)
    input({ dispatch: preview.order }, s)
    tick(2)
    const party = units.filter(u => u.group)
    assert.equal(party.length, 3)
    // The commander and all unassigned soldiers have left the homeland.
    const far = { x: home.x + homeSign(s) * 660, y: home.y }
    Object.assign(game.heroes[s], far)
    for (const u of units) if (u.hp && !u.guard && !u.group)
      Object.assign(u, { x: far.x + u.slot % 6 * 29, y: far.y + Math.floor(u.slot / 6) * 29 })
    const cmd = { ...neutral(), works: worksOrder(b, -1, 'fortify') }
    const decoded = cleanInput(cmd)
    assert(decoded)
    input(decoded, s)
    tick(2)
    assert.equal(t.policy, 2)
    assert.equal(guards().length, 20)
    assert.equal(guards().filter(u => dist2(home, u) > 500 ** 2).length, 10)
    assert(party.every(u => u.group === 1 && !u.guard))
    assert.equal(unpack(pack(game, s)).basin!.teams[s].policy, 2)
    assert.equal(unpack(pack(game, foe(s))).basin!.teams[s].policy, undefined)
    const order = planMission(b, s, b.sites[0], 2, 50)
    assert.equal(order.units.length, 9)
    assert(order.units.every(u => !u.guard))
    assert.equal(order.remaining, 8)
    input({ order: 'follow', recallAll: true }, s)
    tick(2)
    assert(t.squads.every(q => !q))
    input({ order: 'charge' }, s)
    tick(60 * 15)
    assert.equal(guards().length, 20)
    assert(guards().every(u => dist2(u, home) < 190 ** 2 && !u.group))
    input({ works: worksOrder(b, -1, 'expedition') }, s)
    tick(2)
    assert.equal(t.policy, 0)
    assert.equal(guards().length, 2)
    assert(units.filter(u => u.hp && !u.guard && dist2(u, home) < 200 ** 2).length >= 18)
    input({ works: worksOrder(b, -1, 'balanced') }, s)
    tick(2)
    assert.equal(guards().length, 10)
    assert.equal(game.army.count(game.heroes[s]), 40)
  })

  test('A raid draws the home guard into combat while the main army is away, side ' + s, () => {
    const { game, b, tick } = field()
    b.creatures = []
    for (const p of b.wilderness) p.guards = 0
    const home = CAMPS[s], units = b.units(s)
    const far = { x: home.x + homeSign(s) * 720, y: home.y }
    Object.assign(game.heroes[s], far)
    for (const u of units) if (u.hp && !u.guard) Object.assign(u, far, { stun: 40 })
    // Disable roof volleys so only the sentries can stop this raider.
    b.buildings.find(p => p.owner === s && p.kind === 'bastion')!.down = 40
    tick(60 * 6)
    const raider = b.units(foe(s)).find(u => u.hp && !u.guard)!
    const flank = s ? economicPoint(home, 3, true, s) : { x: home.x - homeSign(s) * 220, y: home.y + 105 }
    Object.assign(raider, flank, { stun: 20 })
    tick(60 * 12)
    assert.equal(raider.hp, 0)
    assert(units.some(u => u.guard && u.actionAt))
    assert(!units.some(u => !u.guard && u.actionAt))
    assert(units.filter(u => u.guard).every(u => dist2(home, u) < HOME_RADIUS ** 2))
    tick(60 * 10)
    assert(units.filter(u => u.guard).every(u => dist2(home, u) < 180 ** 2))
  })
}
