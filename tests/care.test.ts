import assert from 'node:assert/strict'
import test from 'node:test'
import { field } from './fixture'
import { CARE, treats } from '../src/game/care'
import { TYPES, type Kind, type Building } from '../src/game/content'
import { pack, unpack } from '../src/game/wire'

function station(kind: Building, type: Kind = 'warrior') {
  const f = field(40, {}, 'merchant')
  const { b, hero, left, right, input, game } = f
  // Expedition policy rounds the home guard down to zero for eight survivors.
  // All eight wounded soldiers must stay at the treatment post.
  f.blue.policy = 0
  game.army.reserves = [0, 0]
  b.creatures = []
  Object.assign(hero, { x: 670, y: 420 })
  for (const [i, u] of left.entries()) {
    u.hp = i < 8 ? TYPES[u.kind].hp : 0
    if (u.hp) {
      b.train(u, type)
      Object.assign(u, { x: hero.x + ((i % 4) - 2) * 25, y: hero.y + 30 * Math.floor(i / 4) })
      b.fight.hurt(u, Math.round(TYPES[u.kind].hp * 0.39), right[0])
    }
  }
  const post = b.land.add(0, -1, kind, { x: hero.x + 6, y: hero.y - 21 }, true)
  input({ order: 'hold' })
  return { ...f, post }
}

test('recovery operates at physical matching facilities only', () => {
  const roster: [Building, Kind][] = [
    ['foundry', 'tank'],
    ['factory', 'tank'],
    ['barracks', 'pike'],
    ['training', 'horseBow'],
    ['training', 'armored'],
    ['training', 'dragon'],
    ['training', 'tank'],
    ['training', 'stormRay'],
    ['observatory', 'ufo'],
    ['observatory', 'plasma'],
    ['sanctuary', 'healer'],
    ['mageTower', 'wizard'],
    ['roost', 'dragon'],
    ['lodge', 'orc'],
    ['warCamp', 'troll'],
    ['lair', 'titan'],
    ['lair', 'spitter'],
  ]
  for (const [k, u] of roster) assert(treats(k, u), k + '/' + u)
  for (const k of [
    'barracks',
    'foundry',
    'factory',
    'sanctuary',
    'tower',
    'yard',
    'castle',
    'range',
  ] as const)
    assert(!treats(k, 'dragon'))
  for (const k of ['gunner', 'tank', 'aegisDrone', 'dragon', 'troll'] as const) assert(!treats('barracks', k))
  assert(!treats('factory', 'ufo'))
  assert(!treats('training', 'warrior'))
})
test('physical beds wait eight seconds, triage five at 2%/s, and release immediately on new orders', () => {
  const { game, b, post, left, right, tick, input, blue } = station('barracks')
  const start = left[0].hp
  tick(CARE.delay * 60 - 2)
  assert(!left.some((u) => u.recovering))
  assert.equal(left[0].hp, start)
  tick(2)
  const f = unpack(pack(game))
  assert.equal(f.armies[0].filter((u) => u.recovering).length, 5)
  assert.equal(f.basin!.buildings.at(-1)!.beds!.regular, 5)
  tick(120)
  assert.equal(post.beds?.regular, 5)
  assert(Math.abs(blue.aid.restored - 5 * 48 * 0.04) < 0.01)
  const treated = left.find((u) => u.recovering)!
  assert(Math.abs(treated.hp - (start + 1.92)) < 0.01)
  assert(!b.land.available(treated))
  b.fight.hurt(treated, 7, right[0])
  assert(!treated.recovering)
  assert.equal(post.beds?.regular, 4)
  assert.equal(blue.aid.interrupt, game.tick)
  const hp = treated.hp
  input({ order: 'charge' })
  tick(2)
  assert(!left.some((u) => u.recovering))
  tick(60)
  assert.equal(treated.hp, hp)
})
test('one major and five ordinary seats are independent, rates cannot stack, service stops under fire', () => {
  const { b, post, left, right, tick, blue, game } = station('factory', 'artillery')
  const tank = left[2]
  b.train(tank, 'tank')
  const start = tank.hp
  const forge = b.land.add(0, -1, 'foundry', { x: post.x - 15, y: post.y + 30 }, true)
  tick(600)
  assert(tank.recovering)
  assert.equal(left.filter((u) => u.recovering).length, 8)
  assert.equal(post.beds!.regular, 5)
  assert.equal(forge.beds!.regular, 2)
  assert.equal(Number(post.beds?.major) + Number(forge.beds?.major), 1)
  assert(Math.abs(tank.hp - start - TYPES.tank.hp * 0.03) < 0.1)
  const restored = 7 * TYPES.artillery.hp * 0.04 + TYPES.tank.hp * 0.03
  assert(Math.abs(blue.aid.restored - restored) < 0.01)
  assert.equal(blue.aid.post, b.buildings.indexOf(post))
  assert.equal(unpack(pack(game)).armies[0][tank.slot].recovering, true)
  b.land.disable(post, 4)
  assert(!tank.recovering)
  assert.equal(blue.aid.post, -1)
  tick(12)
  assert.equal(blue.aid.post, b.buildings.indexOf(forge))
  const when = tank.hp
  b.land.hit(forge, 5, 1, right[2])
  assert(!tank.recovering)
  tick(150)
  assert.equal(tank.hp, when)
  assert(forge.beds?.closed)
  tick(36)
  assert(tank.recovering)
  b.land.hit(forge, 1e5, 1, right[2])
  b.land.hit(post, 1e5, 1, right[2])
  assert(!tank.recovering)
  const hurt = tank.hp
  tick(600)
  assert.equal(tank.hp, hurt)
})
test('an exposed or contested facility admits nobody, walking away or dying ends care', () => {
  const { b, game, left, rival, tick, post, input, right, hero } = station('barracks')
  const u = left[0]
  post.site = 0
  const site = b.sites[0]
  site.owner = 0
  Object.assign(rival, { x: post.x - 150, y: post.y })
  tick(520)
  assert(post.beds?.closed)
  assert(!u.recovering)
  rival.x = 2400
  site.contested = true
  game.tick = 540
  b.recovery.update()
  assert(post.beds?.closed)
  site.contested = false
  tick(12)
  assert(left.some((u) => u.recovering))
  const dead = left.find((u) => u.recovering)!
  b.fight.hurt(dead, 1e5, right[0])
  assert(!dead.recovering)
  assert(!dead.hp)
  input({ order: 'follow', dx: 1 })
  tick(150)
  assert(!left.some((u) => u.recovering))
  assert(Math.abs(hero.x - post.x) > 146)
  assert(!dead.hp)
})

test('forward villages and outposts stage troops and the commander only with open, safe ground', () => {
  const { b, right, rival, blue } = field()
  b.creatures = []
  const v = b.sites.find((p) => p.name === 'outpost')!
  v.owner = 0
  blue.rally = b.sites.indexOf(v)
  assert.equal(b.returnPoint(0), v)
  assert.equal(b.waveDestination(0), v)
  assert.equal(b.supply.plan(0, 6).length, 6)
  assert(blue.supply.forward > 0)
  const old = rival.x
  Object.assign(right[0], { x: v.x + 170, y: v.y })
  assert(!b.returnPoint(0))
  assert(!b.waveDestination(0))
  Object.assign(right[0], { x: old, y: rival.y })
  v.contested = true
  assert(!b.returnPoint(0))
  v.contested = false
  assert(b.fight.warn('fire', -1, v, v, 60, 3, 4))
  assert(!b.returnPoint(0))
  assert(!b.waveDestination(0))
  b.zones = []
  b.land.add(0, blue.rally, 'barracks', v, true)
  assert(!b.returnPoint(0))
  assert(!b.waveDestination(0))
})

test('opposing batteries exclude part of an otherwise open forward staging lane on either bank', () => {
  for (const s of [0, 1] as const) {
    const { b } = field(100)
    const t = b.teams[s],
      v = b.sites[4 + s]
    b.creatures = []
    v.owner = s
    t.rally = 4 + s
    const turret = b.land.add(s ? 0 : 1, s, 'tower', { x: s ? 3320 - 999 : 999, y: 892 }, true)
    const point = { x: s ? 3320 - 1096 : 1096, y: 1094 }
    assert(!b.supply.clear(s, point))
    const launch = b.supply.plan(s, 12)
    assert(launch.length > 0 && launch.every((p) => Math.hypot(p.x - turret.x, p.y - turret.y) >= 245))
    b.land.disable(turret, 3)
    assert(b.supply.clear(s, point))
  }
})
