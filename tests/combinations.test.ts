import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CRY_DURATION, CRY_RADIUS, ECHO_DELAY, SIEGE_DELAY, TOWER_STUN } from '../src/game/combinations'
import { LEGENDS, type Family, type Legend } from '../src/game/content'
import { castLegend, tickLegend } from '../src/game/legendCombat'
import { adopt } from '../src/game/lineage'
import { pack, unpack } from '../src/game/wire'
import { field } from './fixture'

function armed(id: Legend, family?: Family) {
  const f = field()
  const { b, game, blue, hero, right } = f
  b.creatures = []
  game.tick = 3
  blue.era = 1
  blue.points = 60
  if (family) assert(adopt(blue, family, 3))
  blue.legend = { id, cast: 0, ready: 3, since: 3, x: hero.x, y: hero.y }
  const target = right[0]
  b.train(target, 'frostColossus')
  Object.assign(target, { x: hero.x + 55, y: hero.y })
  const at = (elapsed: number) => {
    game.tick = 4 + elapsed
    tickLegend(b)
  }
  return { ...f, target, at }
}

for (const id of LEGENDS) {
  test('Industry × ' + id + ' bombards the recorded area without friendly fire or camp damage', () => {
    const { b, game, hero, at, target, blue } = armed(id, 'industry')
    const enemy = b.land.add(1, -1, 'tower', { x: hero.x + 90, y: hero.y }, true)
    const friend = b.land.add(0, -1, 'tower', { x: hero.x - 70, y: hero.y }, true)
    const camps = [...game.camps]
    assert(castLegend(b, 0))
    assert.equal(blue.legend?.family, 'industry')
    const hp = target.hp
    hero.x -= 400
    at(SIEGE_DELAY - 2)
    assert.equal(enemy.hp, enemy.max)
    at(SIEGE_DELAY)
    assert.equal(enemy.max - enemy.hp, 185)
    assert(hp - target.hp >= 19)
    assert.deepEqual(game.camps, camps)
    assert.equal(friend.hp, friend.max)
    at(SIEGE_DELAY + 2)
    assert.equal(enemy.max - enemy.hp, 185)
  })
  test('Arcane × ' + id + ' repeats the real opening effect once without spending a cast', () => {
    const { b, game, blue, target, at } = armed(id, 'arcane')
    const hp = target.hp
    assert(castLegend(b, 0))
    const damage = hp - target.hp
    assert(blue.legend)
    const ready = blue.legend.ready
    assert.equal(unpack(pack(game)).basin!.teams[0].legend?.family, 'arcane')
    if (id === 'frost') target.stun = 0
    at(ECHO_DELAY)
    const alsoScheduled = id === 'storm' || id === 'grave'
    assert.equal(hp - target.hp, damage * (alsoScheduled ? 3 : 2))
    if (id === 'frost') assert.equal(target.stun, 3)
    assert.equal(blue.legend.ready, ready)
    at(ECHO_DELAY + 2)
    assert.equal(hp - target.hp, damage * (alsoScheduled ? 3 : 2))
  })
  test('Savage × ' + id + ' hastens nearby soldiers and moves with the commander', () => {
    const { b, left, hero, at } = armed(id, 'savage')
    const [a, c] = left
    Object.assign(a, { x: hero.x, y: hero.y, wait: 2 })
    Object.assign(c, { x: hero.x + CRY_RADIUS + 8, y: hero.y, wait: 2 })
    assert(castLegend(b, 0))
    assert(a.wait < 0.2)
    assert.equal(c.wait, 2)
    hero.x = c.x
    at(30)
    assert(c.wait < 2)
    const after = c.wait
    at(CRY_DURATION)
    assert.equal(c.wait, after)
  })
}

test('Adopting a civilization mid-cast cannot change a relic already in flight', () => {
  const { b, blue, target, at } = armed('phoenix')
  assert(castLegend(b, 0))
  const hp = target.hp
  assert(adopt(blue, 'arcane', 4))
  at(ECHO_DELAY)
  assert.equal(hp, target.hp)
  assert.equal(blue.legend?.family, undefined)
})

function defend(family?: Family) {
  const { game, b, blue, right } = field()
  b.creatures = []
  blue.era = 1
  if (family) assert(adopt(blue, family, 1))
  b.land.add(0, -1, 'tower', { x: 1300, y: 930 }, true)
  const [center, edge] = right
  Object.assign(center, { x: 1430, y: 930 })
  Object.assign(edge, { x: 1510, y: 930 })
  game.tick = 12
  b.fight.update()
  const shot = b.zones.find((z) => z.kind === 'towerShot')!
  assert(shot)
  for (game.tick = 14; game.tick <= 72; game.tick += 2) b.fight.update()
  return { center, edge, shot, second: b.zones.some((z) => z.kind === 'towerShot' && z !== shot) }
}

test('The same tower gains real area, interruption or faster volleys from its civilization', () => {
  const base = defend(),
    industry = defend('industry'),
    arcane = defend('arcane'),
    savage = defend('savage')
  assert(industry.shot.radius > base.shot.radius && industry.edge.hp < base.edge.hp)
  assert.equal(arcane.center.stun, TOWER_STUN)
  assert.equal(base.center.stun, 0)
  assert(!base.second && savage.second)
})
