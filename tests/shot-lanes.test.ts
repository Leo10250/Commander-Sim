import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Button,
  CAMPS,
  CAMP_RADIUS,
  HERO_HP,
  SIDES,
  SIEGE_RADIUS,
  foe,
  homeSign,
  type Side,
} from '../src/game/model'
import { packSeats, unpack } from '../src/game/wire'
import { field } from './fixture'

type Weapon = 'bow' | 'archer' | 'rifle'
const campDamage = { bow: 5, archer: 2, rifle: 3 }

function lane(s: Side, weapon: Weapon, open = false) {
  const f = field(40, { weapon: 'bow' })
  const { game, b, tick } = f
  b.creatures = []
  const enemy = foe(s)
  const camp = CAMPS[enemy]
  const actor = game.heroes[s],
    defender = game.heroes[enemy]
  // Keep the garrison on the field to protect the camp, clear of the firing lane and Auto's cone.
  for (const soldier of b.units(enemy)) soldier.y += 3 * SIEGE_RADIUS
  const direction = -homeSign(enemy)
  const dir = direction > 0 ? 0 : Math.PI
  const at = (offset: number) => ({ x: camp.x + direction * offset, y: camp.y })
  const units = b.units(s)
  const origin = at(-SIEGE_RADIUS - 3)
  Object.assign(actor, origin, { dir, weapon: 'bow' })
  Object.assign(defender, at(85))
  if (weapon !== 'bow') {
    b.train(units[0], weapon)
    Object.assign(units[0], origin, { dir, wait: 0 })
    game.hitHero(actor, defender, 9999, 0, 'heavy')
    tick()
    assert.equal(actor.kind, weapon)
  }
  if (open) Object.assign(units[1], at(-89), { y: camp.y - 70, stun: 5 })
  return { ...f, actor, defender, enemy, dir, at }
}

for (const s of SIDES) {
  for (const weapon of ['bow', 'archer', 'rifle'] as const) {
    test(`${weapon} stops at the camp face with a defender behind it · ${s}`, () => {
      for (const open of [false, true]) {
        const { game, input, tick, defender, dir, enemy, at } = lane(s, weapon, open)
        const hp = game.camps[enemy]
        input({ press: Button.attack, aim: dir }, s)
        tick(12)
        assert.equal(game.exposed[enemy], open)
        assert.equal(defender.hp, HERO_HP)
        assert.equal(hp - game.camps[enemy], open ? campDamage[weapon] : 0)
        for (const frame of packSeats(game).map(unpack)) {
          const shot = frame.releases[0]
          assert.equal(shot.outcome, open ? 'hit' : 'block')
          assert.equal(shot.amount, open ? campDamage[weapon] : 0)
          assert.equal(shot.endX, at(-CAMP_RADIUS).x)
        }
      }
    })
    test(`${weapon} Auto holds fire behind a protected camp, fires at an exposed one · ${s}`, () => {
      for (const open of [false, true]) {
        const { game, actor, input, tick, enemy, defender, dir, at } = lane(s, weapon, open)
        const hp = game.camps[enemy]
        tick(2)
        assert.equal(game.exposed[enemy], open)
        // Walking a possessed ground unit into the ring would open the camp.
        actor.dir = dir
        input({ auto: true, aim: null }, s)
        tick()
        assert.equal(!!actor.guide?.target, open)
        if (open) {
          assert.equal(actor.guide?.x, CAMPS[enemy].x)
          assert.equal(actor.guide?.y, CAMPS[enemy].y)
        }
        tick(12)
        assert.equal(defender.hp, HERO_HP)
        assert.equal(game.releases.length, Number(open))
        assert.equal(hp - game.camps[enemy], open ? campDamage[weapon] : 0)
        if (!open) {
          // The same defender becomes a legal target in front of the protected camp.
          Object.assign(defender, at(-95))
          tick(12)
          assert.equal(game.exposed[enemy], false)
          assert.equal(game.releases.length, 1)
          assert(defender.hp < HERO_HP)
          assert.equal(game.camps[enemy], hp)
        }
      }
    })
  }
  test('heavy pierces the first soldier, stops at the camp and spends no extra siege damage · ' + s, () => {
    const { game, b, actor, defender, at, enemy, tick } = lane(s, 'bow', true)
    tick(2)
    assert.equal(game.exposed[enemy], true)
    const soldier = b.units(enemy)[0]
    const contact = at(-95)
    Object.assign(soldier, contact)
    const hp = game.camps[enemy],
      health = soldier.hp
    b.fight.strike(actor, 'heavy', 0)
    assert(soldier.hp < health)
    assert.equal(defender.hp, HERO_HP)
    assert.equal(game.camps[enemy], hp)
    const shot = game.releases[0]
    assert.deepEqual(shot.through, [contact])
    assert.equal(shot.endX, at(-CAMP_RADIUS).x)
    assert.equal(shot.outcome, 'block')
  })
}

test('keyboard Auto maintains the bow guide while walking, preserving manual aim and guard cancels', () => {
  for (const mode of ['walk', 'rest', 'manual', 'guard', 'turn', 'pointer']) {
    const { game, b, hero, rival, input, tick } = field(40, { weapon: 'bow' })
    b.creatures = []
    Object.assign(hero, { x: 1200, y: 930, dir: 0 })
    Object.assign(rival, { x: 1370, y: 850 })
    const dx = mode === 'rest' ? 0 : 1
    input({ dx, aim: null, auto: true, press: mode === 'manual' ? Button.attack : 0 })
    tick()
    if (mode !== 'manual') assert.equal(hero.guide?.y, 850)
    if (mode === 'guard') input({ dx, aim: null, auto: true, press: Button.block, held: Button.block })
    if (mode === 'turn') input({ dx: -1, aim: null, auto: true })
    if (mode === 'pointer') input({ dx, aim: 0, auto: true })
    tick(13)
    const onTarget = mode === 'walk' || mode === 'rest'
    assert.equal(HERO_HP - rival.hp, onTarget ? 25 : 0, mode)
    if (onTarget) assert.equal(game.releases[0]?.outcome, 'hit')
    if (mode === 'guard') assert.equal(game.releases.length, 0)
    if (mode === 'manual' || mode === 'pointer') assert.equal(game.releases[0]?.dir, 0)
  }
})
