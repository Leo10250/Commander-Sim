import test from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { WORKSHOPS } from '../src/game/content'
import { CAMPS, dist2, homeSign } from '../src/game/model'
import { choices, structuresAt, worksOrder } from '../src/game/map'
import { RECALL_CHANNEL, RECALL_REST, SETTLEMENTS, settlementRank, trading } from '../src/game/kingdom'
import { packSeats, unpack } from '../src/game/wire'

test('The camp has three slots for four roles. Training recruits, banners protect locally and forges travel with the army', () => {
  const { b, left, blue } = field(40, {}, undefined, 351, true)
  const options = () => choices(b, 0, false).filter(p => p.target === -1).map(p => p.action)
  assert.deepEqual(options(), [...WORKSHOPS])
  const post = b.land.add(0, -1, 'barracks', CAMPS[0], true)
  const village = b.sites[0]
  village.owner = 0
  b.supply.refresh(0)
  b.arms.refresh()
  assert.equal(blue.supply.active, 0)
  assert(b.arms.attack(left[0], CAMPS[0]) > b.arms.attack(left[0], village))
  assert(b.arms.armor(0, CAMPS[0]) < b.arms.armor(0, village))
  post.down = 1
  assert.equal(b.arms.attack(left[0], CAMPS[0]), 1)
  b.land.add(0, -1, 'smith', CAMPS[0], true)
  b.land.add(0, -1, 'training', CAMPS[0], true)
  b.supply.refresh(0)
  b.arms.refresh()
  assert.equal(blue.supply.active, 1)
  assert.equal(blue.gear, 1)
  assert.deepEqual(options(), [])
  const steel = b.arms.attack(left[0], village)
  const forge = b.land.add(0, 0, 'smith', village, true)
  b.arms.refresh()
  assert.equal(blue.gear, 2)
  assert(b.arms.attack(left[0], village) > steel)
  forge.hp = 0
  b.arms.refresh()
  assert.equal(blue.gear, 1)
})

test('Safe roads speed growth. An unbuilt village stalls, then develops walls, a bastion and healing', () => {
  const { b, game, blue, left } = field()
  const site = b.sites[0]
  site.owner = 0
  b.creatures = b.creatures.filter(m => dist2(m, site) > 345 ** 2)
  const second = () => { game.tick += 60; b.arms.step() }
  assert(trading(b, 0, game.tick, 0))
  second()
  assert.equal(site.prosperity, 2)
  site.contested = true
  assert(!trading(b, 0, game.tick, 0))
  second()
  assert.equal(site.prosperity, 2)
  site.contested = false
  blue.alarmUntil = game.tick + 120
  second()
  assert.equal(site.prosperity, 3)
  site.prosperity = SETTLEMENTS[2] - 1
  second()
  assert.equal(settlementRank(site), 1)
  b.land.add(0, 0, 'smith', site, true)
  second()
  assert.equal(settlementRank(site), 2)
  assert(b.buildings.some(p => p.site === 0 && p.kind === 'gate'))
  assert.equal(structuresAt(b, 0, 0).length, 1)
  site.prosperity = SETTLEMENTS[3] - 1
  second()
  assert(b.buildings.some(p => p.site === 0 && p.kind === 'bastion'))
  site.prosperity = SETTLEMENTS[4] - 1
  Object.assign(left[0], { x: site.x, y: site.y, hp: 1 })
  second()
  second()
  second()
  assert.equal(settlementRank(site), 4)
  assert(left[0].hp > 1)
  for (const packet of packSeats(game)) assert.equal(unpack(packet).basin!.sites[0].prosperity, SETTLEMENTS[4])
})

test('Emergency return requires an alarm, a safe channel and a cooldown. The column stays in the field', () => {
  const { b, game, hero, blue, left, input, tick } = field()
  const home = CAMPS[0], away = { x: home.x + homeSign(0) * 830, y: home.y }
  const march = left.find(u => !u.guard)!
  Object.assign(hero, away)
  Object.assign(march, away)
  b.arms.recall(0)
  assert(!blue.returningAt)
  blue.alarmUntil = 600
  input({ works: worksOrder(b, -1, 'returnHome') })
  tick(2)
  assert(blue.returningAt)
  hero.hurt = 1
  b.arms.step()
  assert(!blue.returningAt)
  hero.hurt = 0
  b.arms.recall(0)
  game.tick += RECALL_CHANNEL * 60
  b.arms.step()
  assert(dist2(hero, home) < 100 ** 2)
  assert(dist2(march, home) > 700 ** 2)
  assert.equal(blue.returnReady, game.tick + RECALL_REST * 60)
  Object.assign(hero, away)
  b.arms.recall(0)
  assert(!blue.returningAt)
})
