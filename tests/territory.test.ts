import test from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { CAMPS, CAMP_HP, MARCH_SPEED, MID, SIDES, WAVE_PERIOD, dist2, foe, type Vec } from '../src/game/model'
import { choices, economicPoint, isWater, PIERS, waypoint, FROST, SAFE_SECONDS } from '../src/game/map'
import { FERRY_TIME, REWARDS, TYPES, isSupport } from '../src/game/content'
import { boardingRange } from '../src/game/ferry'
import { pack, unpack } from '../src/game/wire'

test('T sends 15% of eligible troops, excludes pinned support, redirects survivors and long 1 reunites everyone', () => {
  const { left, blue, b, input, tick, game } = field(100)
  const column = left.filter((u) => u.hp && !u.guard)
  assert.equal(column.length, 75)
  for (const unit of column.slice(0, 20)) b.train(unit, 'archer')
  input({ pin: true })
  tick(2)
  assert.equal(blue.pinned, 20)
  input({ dispatch: b.sites[0] })
  tick(2)
  // 15% of the 55 mobile soldiers left after pinning the archers.
  const members = left.filter((u) => u.group)
  assert.equal(blue.squads[0]?.left, 8)
  assert.equal(members.length, 8)
  assert(members.every((u) => !u.guard && !isSupport(u.kind)))
  const [first, ...survivors] = members
  first.hp = 0
  game.fallen(first)
  tick(2)
  input({ dispatch: b.sites[4] })
  tick(2)
  input({ order: 'charge' })
  tick(2)
  assert.equal(blue.squads[0]?.site, 4)
  assert.equal(blue.squads[0]?.left, 7)
  assert(survivors.every((u) => u.group === 1))
  assert(blue.pin)
  assert.equal(game.army.count(game.heroes[0]), 99)
  input({ order: 'follow', recallAll: true })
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
  assert(b.wild.guarded(0))
  input({ dispatch: town })
  tick(60 * 19)
  assert(!b.wild.guarded(0))
  assert.equal(town.owner, 0)
  assert.equal(blue.captures, 1)
  assert.equal(blue.rally, 0)
  // The opening grants one passive point every three seconds.
  const occupation = REWARDS.survey + REWARDS.capture
  assert.equal(blue.points, occupation + 6)
  // Release the occupying squad for local work when the commander arrives.
  const party = left.filter((u) => u.group === 1)
  const target = economicPoint(town, 0, false, 0)
  Object.assign(hero, target)
  input({ order: 'follow', recallAll: true })
  tick(2)
  input({ interact: true, dy: 1 })
  tick(12)
  const barracks = b.buildings.find((p) => p.kind === 'barracks')
  assert(barracks && barracks.worker >= 0)
  const first = left[barracks.worker]
  assert(party.includes(first))
  first.hp = 0
  game.fallen(first)
  const waveAt = game.tick + 60 * WAVE_PERIOD
  tick(4)
  input({})
  assert.notEqual(barracks.worker, first.slot)
  assert(party.includes(left[barracks.worker]))
  tick(60 * 13)
  assert.equal(barracks.progress, 1)
  assert(b.arms.sheltered(0, town))
  assert.equal(blue.points, occupation + REWARDS.build + REWARDS.develop + 10)
  tick(waveAt - game.tick - 2)
  assert.equal(game.army.count(hero), 99)
  assert.equal(game.army.reserves[0], 50)
  tick(2)
  assert.equal(blue.supply.sent, 1)
  assert.equal(blue.supply.forward, 1)
  assert.equal(blue.supply.destination, 0)
  assert.equal(game.army.reserves[0], 49)
  assert.equal(game.army.count(hero), 100)
  assert(first.hp && dist2(first, town) < 235 ** 2)
  b.land.hit(barracks, 5555, 1)
  assert.equal(barracks.hp, 0)
  assert(!b.arms.sheltered(0, town))
  tick(60 * SAFE_SECONDS)
  Object.assign(hero, target)
  tick(2)
  assert(blue.focus && blue.focus.action === 'mend' && !blue.focus.blocked)
  input({ interact: true, expect: blue.focus })
  tick(2)
  assert.equal(barracks.upgrade, 'barracks')
  assert(barracks.worker >= 0)
  tick(60 * 12)
  assert.equal(barracks.hp, barracks.max)
  assert(b.arms.sheltered(0, town))
  // Barracks protect the town. Without training grounds, 100 troops
  // produce two reserves per minute, starting when the wave spends one.
  assert.equal(blue.supply.active, 0)
  tick(waveAt + 60 * 30 - game.tick - 2)
  assert.equal(blue.supply.produced, 0)
  assert.equal(game.army.reserves[0], 49)
  tick(2)
  assert.equal(blue.supply.produced, 1)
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
  Object.assign(left[0], { x: CAMPS[1].x - 108, y: CAMPS[1].y })
  b.train(left[0], 'dragon')
  assert.equal(b.exposed(1), false)
  b.train(left[0], 'pike')
  assert.equal(b.exposed(1), true)
  Object.assign(left[0], CAMPS[0])
  assert.equal(b.exposed(1), false)
  for (const u of right) u.hp = 0
  assert.equal(b.exposed(1), true)
  assert.equal(game.outcome, null)
})

test('ferry only transports a real squad that has time to reach the departure pier', () => {
  const { b, hero, left, blue, game, input, tick } = field(100)
  b.sites[3].owner = 0
  b.creatures = []
  for (const p of b.wilderness) p.guards = 0
  Object.assign(hero, PIERS[0])
  input({ dispatch: PIERS[0] })
  tick(2)
  const members = left.filter((u) => u.group)
  assert.equal(members.length, 11) // 15% of the 75 mobile troops.
  for (const u of members) Object.assign(u, { x: PIERS[0].x - 2 * boardingRange, y: PIERS[0].y })
  input({ interact: true })
  tick(4)
  assert.equal(blue.sailing, 1)
  assert.equal(blue.ferry, 0)
  tick(60 * 3)
  assert(blue.ferry > 0)
  assert(members.every((u) => u.x < MID.x))
  tick(60 * FERRY_TIME)
  assert.equal(blue.sailing, 0)
  assert(members.every((u) => dist2(u, PIERS[1]) < boardingRange ** 2))
  assert.equal(left.filter((u) => u.hp && u.x > MID.x).length, members.length)
  assert(hero.x < MID.x)
  assert.equal(game.army.count(hero), 100)
  assert.equal(game.army.reserves[0], 50)
})

test('all sites can be approached by a dispatched party without capturing another first', () => {
  for (const index of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    const { b, blue, game, input, tick } = field(40)
    const v = b.sites[index]
    // Allow a march from the generated camp plus six seconds at the flag.
    const seconds = Math.ceil(Math.sqrt(dist2(CAMPS[0], v)) / MARCH_SPEED) + 6
    // Remove the site guards and sleeping packs, and defer seasonal combat.
    b.creatures = []
    for (const p of b.wilderness) p.guards = 0
    b.wild.schedule('merchant', seconds + 1)
    for (const u of b.units(1)) u.hp = 0
    game.army.reserves[1] = 0
    for (const post of b.buildings.filter((p) => p.owner === 1)) post.hp = 0
    input({ dispatch: v })
    for (let elapsed = 0; elapsed < seconds && v.owner !== 0; elapsed++) tick(60)
    assert.equal(v.owner, 0, v.name + ' ' + index)
    assert.equal(blue.captures, 1)
    assert.equal(blue.squads[0]?.site, index)
    assert.equal(blue.squads[0]?.left, 5)
  }
  assert.equal(isWater({ x: MID.x, y: FROST }, false), true)
  assert.equal(isWater({ x: MID.x, y: FROST }, true), false)
  for (const s of SIDES) {
    const approach = waypoint(CAMPS[foe(s)], CAMPS[s], false)
    assert(!isWater({ x: MID.x, y: approach.y }, false))
    // A march already aligned with the central bridge needs no detour.
    const from = { x: CAMPS[foe(s)].x, y: MID.y }
    const to = { x: CAMPS[s].x, y: MID.y }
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
  const { b, blue, red, hero, rival, left, right, tick } = field(40)
  b.creatures = []
  const target = b.sites[0]
  const march = (team: Vec[], { x, y }: Vec) => {
    for (const u of team) Object.assign(u, { x, y })
  }
  march([hero, ...left], target)
  tick(370)
  assert.equal(target.owner, 0)
  const reward = blue.points
  const plot = choices(b, 0).find((p) => p.action === 'barracks' && p.target === 0)
  assert(plot && !plot.blocked)
  const hall = b.land.add(0, 0, 'barracks', plot, true)
  tick(6)
  assert(b.arms.sheltered(0, target))
  march([hero, ...left], CAMPS[0])
  march([rival, ...right], target)
  tick(380)
  assert.equal(target.owner, 1)
  assert.equal(hall.owner, 1)
  assert.equal(hall.hp, 0)
  assert(!b.arms.sheltered(0, target))
  assert(!b.arms.sheltered(1, target))
  assert.equal(blue.rally, -1)
  assert.equal(red.captures, 1)
  march([rival, ...right], CAMPS[1])
  march([hero, ...left], target)
  tick(380)
  assert.equal(target.owner, 0)
  assert.equal(hall.owner, 0)
  assert.equal(hall.hp, 0)
  assert.equal(blue.captures, 2)
  assert.equal(blue.points, reward + 4) // Only passive income during the two occupations.
})
