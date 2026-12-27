import test from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { CAMPS, CAMP_HP, MID, SIDES, dist2 } from '../src/game/model'
import { choices, economicPoint, isWater, PIERS, waypoint, FROST } from '../src/game/map'
import { TYPES, isSupport } from '../src/game/content'
import { pack, unpack } from '../src/game/wire'

test('T sends 15% of eligible troops, excludes pinned support, redirects survivors and long 1 reunites everyone', () => {
  const { left, blue, b, input, tick, game } = field(100)
  for (const unit of left.slice(0, 20)) b.train(unit, 'archer')
  input({ pin: true })
  tick(2)
  assert.equal(blue.pinned, 20)
  input({ dispatch: b.sites[0] })
  tick(2)
  assert.equal(blue.squads[0]?.left, 12)
  assert.equal(left.filter((u) => u.group && isSupport(u.kind)).length, 0)
  const first = left.find((u) => u.group)!
  first.hp = 0
  game.fallen(first)
  tick(2)
  input({ dispatch: b.sites[4] });tick(2)
  input({order:'charge'})
  tick(2)
  assert.equal(blue.squads[0]?.site, 4)
  assert.equal(blue.squads[0]?.left, 11)
  assert(blue.pin)
  assert.equal(game.army.count(game.heroes[0]), 99)
  input({order:'follow',recallAll:true})
  tick(2)
  assert.equal(blue.squads[0], null)
  assert.equal(blue.pin, null)
  assert(!left.some((u) => u.group))
})

test('a pinned line survives Hold and Charge without chasing a distant target', () => {
  const { b, blue, left, input, tick } = field()
  for (const u of left.slice(0, 8)) b.train(u, 'archer')
  input({ pin: true })
  tick(2)
  const anchor = { ...blue.pin! }
  input({ order: 'hold' })
  tick(100)
  input({ order: 'charge' })
  tick(410)
  assert.deepEqual(blue.pin, anchor)
  for (const u of left.slice(0, 8)) assert(dist2(anchor, u) < 132 ** 2)
  assert(left.some((u) => dist2(anchor, u) > 220 ** 2))
  input({ pin: true })
  tick(2)
  assert.equal(blue.pin, null)
})

test('a squad alone can defeat guards, occupy Ashwick, construct and move a capped wave', () => {
  const { hero, b, blue, input, game, tick, left } = field(100)
  const town = b.sites[0]
  input({ dispatch: town })
  tick(60 * 19)
  assert.equal(town.owner, 0)
  assert.equal(blue.captures, 1)
  assert.equal(blue.rally, 0)
  assert.equal(blue.points, 34)
  const target = economicPoint(town, 0, false, 0)
  Object.assign(hero, target)
  input({ interact: true, dy: 1 })
  tick(12)
  const barracks = b.buildings.find((p) => p.kind === 'barracks')
  assert(barracks && barracks.worker >= 0)
  const first = left[barracks.worker]
  first.hp = 0
  game.fallen(first)
  tick(4)
  input({})
  assert.notEqual(barracks.worker, first.slot)
  tick(60 * 13)
  assert.equal(barracks.progress, 1)
  assert.equal(game.army.reserves[0], 50)
  assert.equal(blue.points, 57)
  tick(60 * 8)
  assert.equal(game.army.reserves[0], 49)
  assert.equal(game.army.count(hero), 100)
  assert(dist2(first, town) < 235 ** 2)
  b.land.hit(barracks, 5555, 1)
  tick(60 * 12)
  Object.assign(hero, target)
  input({ interact: true })
  tick(60 * 12)
  assert.equal(barracks.hp, barracks.max)
  assert.equal(blue.supply.produced,1)
  assert.equal(game.army.reserves[0], 50)
})

test('working yard allows 15 per 100, losing it preserves the five unused reserves', () => {
  const { game, hero, b, left, tick } = field(100)
  assert.equal(b.waveLimit(0), 15)
  const yard = b.buildings.find((p) => p.owner === 0 && p.kind === 'yard')!
  b.land.hit(yard, 9999, 1)
  assert.equal(b.waveLimit(0), 10)
  for (const u of left.slice(0, 24)) {
    u.hp = 0
    game.fallen(u)
  }
  game.army.reserves[0] = 35
  tick(1200)
  assert.equal(game.army.reserves[0], 25)
  assert.equal(game.army.count(hero), 86)
  assert.equal(unpack(pack(game)).count[0], 86)
})

test('training increases only the active cap, fills by waves and never kills soldiers on loss', () => {
  const { b, blue, game, hero, tick } = field(100)
  const ground = b.land.add(0, -1, 'training', { x: 380, y: 1340 }, true)
  tick(12)
  assert.equal(blue.cap, 120)
  assert.equal(game.army.count(hero), 100)
  tick(60 * 21)
  assert.equal(game.army.count(hero), 115)
  assert.equal(game.army.reserves[0], 35)
  b.land.hit(ground, 8888, 1)
  tick(60 * 23)
  assert.equal(blue.cap, 100)
  assert.equal(game.army.count(hero), 115)
  assert.equal(game.army.reserves[0], 35)
  assert.equal(unpack(pack(game)).count[0], 115)
})

test('outer strongholds provide a third breach and a repair closes only that breach', () => {
  const { b, left, right, game, hero } = field()
  const [yard, post] = b.buildings.filter((p) => p.owner === 1)
  b.land.hit(yard, 9000, 0)
  assert.equal(b.exposed(1), false)
  b.land.hit(post, 9000, 0)
  assert.equal(b.exposed(1), true)
  game.army.updateCamps(game)
  game.campHit(1, 100, hero)
  assert(game.camps[1] < CAMP_HP)
  post.hp = post.max
  assert.equal(b.exposed(1), false)
  Object.assign(left[0], { x: CAMPS[1].x - 108, y: MID.y })
  b.train(left[0], 'dragon')
  assert.equal(b.exposed(1), false)
  b.train(left[0], 'pike')
  assert.equal(b.exposed(1), true)
  left[0].x = CAMPS[0].x
  for (const u of right) u.hp = 0
  assert.equal(b.exposed(1), true)
  assert.equal(game.outcome, null)
})

test('ferry only transports a real squad that has time to reach the departure pier', () => {
  const { b, hero, left, blue, game, input, tick } = field(100)
  b.sites[3].owner = 0
  b.creatures = []
  Object.assign(hero, PIERS[0])
  input({ dispatch: PIERS[0] })
  tick(2)
  const members = left.filter((u) => u.group)
  assert.equal(members.length, 15)
  for (const u of members) Object.assign(u, PIERS[0])
  input({ interact: true })
  tick(4)
  assert(blue.ferry > 0)
  assert(members.every((u) => u.x < MID.x))
  tick(60 * 14)
  assert(members.every((u) => u.x > MID.x))
  assert.equal(game.army.count(hero), 100)
  assert.equal(game.army.reserves[0], 50)
})

test('all sites can be approached by a dispatched party without capturing another first', () => {
  for (const index of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    const { b, input, tick } = field(40)
    const v = b.sites[index]
    // Ignore combat to check that the chosen route is traversable.
    b.creatures = []
    for (const u of b.units(1)) u.hp = 0
    b.game.army.reserves[1] = 0
    b.game.heroes[1].x = 3200
    for (const post of b.buildings.filter((p) => p.owner === 1)) post.hp = 0
    input({ dispatch: v })
    tick(60 * 47)
    assert.equal(v.owner, 0, v.name + ' ' + index)
  }
  assert.equal(isWater({ x: MID.x, y: FROST }, false), true)
  assert.equal(isWater({ x: MID.x, y: FROST }, true), false)
  for (const s of SIDES) {
    const to = CAMPS[s],
      from = CAMPS[s === 1 ? 0 : 1]
    assert.equal(waypoint(from, to, false), to)
  }
})

test('soldier conversion during a takeover waits on the original commander timer', () => {
  const { b, game, left, hero, tick } = field(40)
  b.creatures = []
  for (const u of left) u.hp = 0
  left[0].hp = TYPES.archer.hp
  left[0].kind = 'archer'
  hero.hp = 0
  tick(2)
  assert.equal(hero.kind, 'archer')
  assert.equal(hero.slot, 0)
  const before = hero.back
  hero.hp = 0
  tick()
  assert.equal(hero.act, 'dead')
  assert.equal(hero.slot, -1)
  assert.equal(game.outcome, null)
  tick(20 * 60)
  assert(hero.slot >= 0)
  assert(hero.back > 0 && hero.back < before - 19)
  assert.equal(game.army.reserves[0], 14)
  assert.equal(game.army.count(hero), 6)
})

test('taking a village from an enemy suspends its services, drops no repeat reward', () => {
  const { b, blue, red, hero, left, right, tick } = field(40)
  b.creatures = []
  const target = b.sites[0]
  const march = (team: typeof left, x: number, y: number) =>
    team.forEach((u) => {
      u.x = x
      u.y = y
    })
  Object.assign(hero, { x: target.x, y: target.y })
  march(left, target.x, target.y)
  tick(370)
  assert.equal(target.owner, 0)
  const reward = blue.points
  const actions = choices(b, 0)
  assert(actions.some((p) => p.action === 'barracks' && p.target === 0))
  const hall = b.land.add(0, 0, 'range', actions.find((p) => p.action === 'range' && p.target === 0)!, true)
  Object.assign(hero, { x: 490, y: 900 })
  Object.assign(b.game.heroes[1], { x: target.x, y: target.y })
  march(left, 480, 910)
  march(right, target.x, target.y)
  tick(380)
  assert.equal(target.owner, 1)
  assert.equal(hall.hp, 0)
  assert.equal(red.captures, 1)
  b.award(0, 'capture', 0)
  assert.equal(blue.points, reward + 6)
})
