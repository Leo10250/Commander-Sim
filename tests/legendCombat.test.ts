import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LEGEND_COOLDOWN, TYPES, type Legend } from '../src/game/content'
import { castLegend, LEGEND_RADIUS, tickLegend } from '../src/game/legendCombat'
import { followThrough } from '../src/game/specialists'
import { field } from './fixture'

function discovered(id: Legend) {
  const f = field(40, {}, undefined, 351, true)
  f.game.tick = 3
  f.blue.legend = { id, cast: 0, ready: 3, since: 3, x: 0, y: 0 }
  return f
}

test('Dawnfire heals and shelters the place of casting, cures bites, and respects commander life and cooldown', () => {
  const { game, b, hero, left, right, tick } = discovered('phoenix')
  b.wild.schedule('blood', 0)
  tick(1)
  const u = left[0]
  Object.assign(u, { x: hero.x, y: hero.y, hp: 2 })
  b.wild.bite(u, b.creatures.find((m) => m.kind === 'zombie')!)
  assert.equal(b.bites.length, 1)
  Object.assign(right[0], { x: hero.x + 100, y: hero.y })
  const hp = right[0].hp
  hero.hp = 300
  hero.back = 3
  assert.equal(castLegend(b, 0), false)
  hero.back = 0
  assert.ok(castLegend(b, 0))
  assert.equal(castLegend(b, 0), false)
  assert.ok(hero.hp > 300 && u.hp > 2 && right[0].hp < hp)
  hero.x += LEGEND_RADIUS.phoenix + 20
  assert.ok(b.fight.ward(0, u))
  assert.ok(!b.fight.ward(0, hero))
  tick(2)
  assert.equal(b.bites.length, 0)
  game.tick = 4 + LEGEND_COOLDOWN
  assert.ok(!b.fight.ward(0, u))
  assert.ok(castLegend(b, 0))
})

test('Skyfall selects a dense enemy flank and lands exactly five pulses after an odd-tick cast', () => {
  const { game, b, hero, right, blue } = discovered('storm')
  b.creatures = []
  const [lone, center, flank] = right
  Object.assign(lone, { x: hero.x + 24, y: hero.y })
  Object.assign(center, { x: hero.x + 270, y: hero.y })
  Object.assign(flank, { x: hero.x + 290, y: hero.y })
  b.train(center, 'frostColossus')
  const hp = center.hp
  assert.ok(castLegend(b, 0))
  assert.equal(blue.legend?.x, center.x)
  const damage = hp - center.hp
  assert.ok(damage > 0)
  const escaped = flank.hp
  flank.x += 190
  hero.y += 400
  for (game.tick = 4; game.tick <= 180; game.tick += 2) tickLegend(b)
  assert.equal(hp - center.hp, damage * 5)
  assert.equal(flank.hp, escaped)
  assert.equal(lone.hp, TYPES[lone.kind].hp)
})

test('Soul Harvest only pays out health actually drawn in its area', () => {
  const { game, b, hero, left, right } = discovered('grave')
  hero.hp = 300
  Object.assign(left[0], { x: hero.x, y: hero.y, hp: 10 })
  assert.ok(castLegend(b, 0))
  assert.equal(hero.hp, 300)
  for (const u of right.slice(0, 6)) Object.assign(u, { x: hero.x + 50, y: hero.y })
  game.tick = 34
  tickLegend(b)
  assert.ok(hero.hp > 300 && left[0].hp > 10)
  assert.ok(right[0].hp < TYPES[right[0].kind].hp)
})

test('Absolute Zero cancels windups and locks nearby ranks, leaving distant troops mobile', () => {
  const { b, hero, right } = discovered('frost')
  const [inside, outside] = right
  Object.assign(inside, { x: hero.x + 90, y: hero.y })
  Object.assign(outside, { x: hero.x + LEGEND_RADIUS.frost + 1, y: hero.y })
  assert.ok(b.fight.warn('shell', 1, inside, hero, 55, 1, 15, inside))
  assert.ok(castLegend(b, 0))
  assert.ok(!b.fight.locked(inside))
  assert.equal(inside.stun, 3)
  assert.equal(outside.stun, 0)
})

test('exclusive troops burn ground, arc shots, steal life and slow survivors', () => {
  const { b, game, left, right } = discovered('storm')
  const [bird, ray, knight, colossus] = left
  const [target, nearby] = right
  b.train(bird, 'sunwing')
  b.train(ray, 'stormRay')
  b.train(knight, 'graveKnight')
  b.train(colossus, 'frostColossus')
  Object.assign(target, { x: 950, y: 870 })
  Object.assign(nearby, { x: 1000, y: 870 })
  game.army.refreshRoster(b)
  followThrough(b, ray, target, 10)
  assert.ok(nearby.hp < TYPES[nearby.kind].hp)
  knight.hp = 20
  b.fight.hurt(target, 10, knight)
  assert.ok(knight.hp > 20)
  followThrough(b, colossus, target, 10)
  assert.ok(target.slowedUntil! > game.tick)
  assert.ok(b.fight.warn('shell', 0, bird, target, 55, 1 / 30, 15, bird))
  b.fight.update()
  assert.ok(b.zones.some((z) => z.kind === 'fire' && z.trail === 'sunwing'))
})
