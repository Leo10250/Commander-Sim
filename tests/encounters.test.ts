import assert from 'node:assert/strict'
import test from 'node:test'
import { field } from './fixture'
import { EVENTS, TYPES, type EventName } from '../src/game/content'
import { Button, MID, RETURN_TIME, dist2 } from '../src/game/model'
import { unpack, pack } from '../src/game/wire'
import { FROST, isWater } from '../src/game/map'

function outbreak(n: 40 | 100 = 40) {
  const f = field(n)
  f.b.creatures = []
  f.b.wild.schedule('blood', 0)
  f.tick(2)
  const zombie = f.b.creatures.find((a) => a.kind === 'zombie')!
  return { ...f, zombie }
}

test('a bite can spread on either side, disappears on bash and never rewards repeat conversion', () => {
  const { b, blue, left, right, zombie, tick, game } = outbreak()
  for (const u of [left[1], right[0]]) b.wild.bite(u, zombie)
  assert.equal(b.bites.length, 2)
  b.wild.damage(zombie, 10, 0, true)
  assert.equal(b.bites.length, 0)
  assert.equal(blue.rescues, 2)
  assert.equal(blue.points, 0)
  b.wild.bite(left[1], zombie)
  b.wild.bite(left[1], zombie)
  const before = b.creatures.filter((m) => m.kind === 'zombie').length
  left[1].hp = 0
  game.fallen(left[1])
  tick(2)
  assert.equal(b.creatures.filter((m) => m.kind === 'zombie').length, before + 1)
  assert.equal(b.bites.length, 0)
  assert.equal(game.army.count(game.heroes[0]), 39)
  assert.equal(game.army.reserves[0], 20)
  const newZombie = b.creatures.at(-1)!
  b.wild.bite(right[3], newZombie)
  assert.equal(b.bites[0].side, 1)
})

test('infection of a possessed soldier transfers control without resetting the timer', () => {
  const { b, zombie, left, hero, tick, game } = outbreak()
  Object.assign(left[0], { x: hero.x, y: hero.y })
  b.wild.bite(left[0], zombie)
  hero.hp = 0
  tick(1)
  assert.equal(hero.slot, 0)
  tick(60 * 6 + 6)
  assert.equal(b.bites.length, 0)
  assert(hero.slot > 0)
  assert(hero.back < RETURN_TIME - 6)
  assert.equal(game.army.count(hero), 39)
  assert.equal(left[0].hp, 0)
  assert.equal(zombie.kind, 'zombie')
})

test('infection has a hard cap, and dawn clears pending marks without refunding dead slots', () => {
  const { b, left, game, tick, zombie } = outbreak()
  for (const u of left.slice(0, 25)) {
    b.wild.bite(u, zombie)
    u.hp = 0
    game.fallen(u)
  }
  assert.equal(b.creatures.filter((m) => m.kind === 'zombie').length, 16)
  b.wild.bite(left[30], zombie)
  assert.equal(b.bites.length, 0)
  b.wild.damage(zombie, 1000, 0, true)
  b.wild.bite(left[30], b.creatures.find((m) => m.hp && m.kind === 'zombie')!)
  b.event!.left = 0.02
  tick(2)
  assert.equal(b.bites.length, 0)
  assert.equal(b.event, null)
  assert.equal(game.army.count(game.heroes[0]), 15)
})

test('bash the volley caller to cancel the locked circle, or move to avoid the hit', () => {
  for (const outcome of ['bash', 'move', 'hit']) {
    const { b, hero, right, rival, game, input, tick } = field()
    b.creatures = []
    const caller = right[1]
    Object.assign(caller, { x: hero.x + 45, y: hero.y })
    b.train(caller, 'archer')
    caller.wait = 1.4 // The live volley sets the same delay on the archer's next normal shot.
    assert(b.fight.warn('volley', 1, caller, hero, 65, 1, 22, caller))
    const initial = hero.hp
    if (outcome === 'bash') input({ aim: 0, press: Button.bash })
    if (outcome === 'move') input({ dy: 1 })
    rival.x = 3000
    // Separate the rest of the army to isolate the one telegraph.
    for (const u of b.units(0)) u.stun = 4
    tick(60)
    assert(!b.zones.some((z) => z.kind === 'volley'))
    if (outcome === 'hit') assert.equal(hero.hp, initial - 53)
    else assert.equal(hero.hp, initial)
    assert.equal(game.outcome, null)
  }
})

test('only ground soldiers expose a camp and occupied armor takes a full soldier slot', () => {
  const { b, game, hero, left, tick } = field()
  for (const u of left) u.hp = 0
  left[0].hp = 48
  b.train(left[0], 'dragon')
  hero.hp = 0
  tick(2)
  assert.equal(hero.act, 'dead')
  assert.equal(b.onGround(0), 0)
  assert.equal(game.exposed[0], true)
  assert.equal(game.army.count(hero), 1)
  assert.equal(game.outcome, null)
})

test('a fully disabled yard delays reinforcements, raiders cannot remove the last stronghold', () => {
  const { b } = field()
  const yard = b.buildings[0],
    post = b.buildings[1]
  b.land.disable(yard, 21)
  assert.equal(b.waveLimit(0), 4)
  b.land.hit(yard, 3000, -1)
  b.land.hit(post, 5000, -1)
  assert.equal(post.hp, 1)
  assert.equal(b.exposed(0), false)
})

test('river crossing opens and closes, returning troops to the bank on the thaw', () => {
  const { b, hero, left, tick } = field()
  b.wild.schedule('freeze', 0)
  tick(4)
  const position = { x: MID.x, y: FROST }
  Object.assign(hero, position)
  Object.assign(left[0], position)
  tick(2)
  assert.equal(b.freeze, true)
  assert(dist2(position, hero) < 4)
  b.event!.left = 0.01
  tick(6)
  assert.equal(b.freeze, false)
  assert.equal(isWater(hero, false), false)
  assert.equal(isWater(left[0], false), false)
})

test('independent armies share warnings and every major event is reachable on the world clock', () => {
  const seen = new Set<EventName>()
  for (let i = 0; i < 145; i++) {
    const seed = (i * 2654435761) >>> 0
    const { b, game, blue, red, tick } = field(40, {}, undefined, seed)
    blue.points = 240
    tick(6)
    for (let second = 20; second < 90 && !b.event; second++) {
      game.tick = second * 60 - 2
      tick(2)
    }
    const first = b.event!
    assert(first)
    assert(!first.active)
    assert(first.left >= 14.9)
    seen.add(first.name)
    assert.notEqual(blue.era, red.era)
    const view = unpack(pack(game)).basin!
    assert.equal(view.event!.name, first.name)
    assert(view.teams[0].era > view.teams[1].era)
    first.active = true
    first.left = 0.01
    tick(2)
    for (let second = 200; second < 401 && !b.event; second += 4) {
      game.tick = second * 60 - 2
      tick(2)
    }
    const second = b.event!
    assert(second)
    seen.add(second.name)
    assert.notEqual(first.name, second.name)
  }
  assert.deepEqual([...seen].sort(), [...EVENTS].sort())
})

test('all events start, update and round-trip with finite state', () => {
  for (const kind of EVENTS) {
    const { b, game, tick } = field(40)
    b.wild.schedule(kind, 0)
    tick(60 * 4)
    assert.equal(b.event?.name, kind)
    assert(b.event.active)
    const packet = pack(game)
    assert(packet.byteLength < 16384)
    const v = unpack(packet).basin!
    assert.equal(v.event!.name, kind)
    if (kind === 'merchant') assert(v.loot.some((l) => l.kind === 'relic'))
    if (kind === 'blood') assert(v.creatures.some((m) => m.kind === 'caller'))
    if (kind === 'orcs') assert(v.creatures.some((m) => m.kind === 'chief'))
    for (const m of v.creatures) assert(m.hp <= m.max && Number.isFinite(m.x + m.y))
    for (const u of b.units(0)) assert(u.hp <= TYPES[u.kind].hp)
  }
})
