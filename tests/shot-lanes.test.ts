import test from 'node:test'
import assert from 'node:assert/strict'
import { Button, CAMPS, CAMP_RADIUS, HERO_HP, SIDES, foe, sign, type Side } from '../src/game/model'
import { packSeats, unpack } from '../src/game/wire'
import { field } from './fixture'

type Weapon = 'bow' | 'archer' | 'rifle'

function lane(s: Side, weapon: Weapon, open = false) {
  const f = field(40, { weapon: 'bow' })
  const { game, b, tick } = f
  b.creatures = []
  const enemy = foe(s)
  const camp = CAMPS[enemy]
  const actor = game.heroes[s],
    defender = game.heroes[enemy]
  const dir = s ? Math.PI : 0
  const at = (offset: number) => ({ x: camp.x + sign(s) * offset, y: camp.y })
  const units = b.units(s)
  Object.assign(actor, at(-135), { dir, weapon: 'bow' })
  Object.assign(defender, at(85))
  if (weapon !== 'bow') {
    b.train(units[0], weapon)
    Object.assign(units[0], at(-135), { dir, wait: 0 })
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
        const cost = { bow: 5, archer: 2, rifle: 3 }
        assert.equal(hp - game.camps[enemy], open ? cost[weapon] : 0)
        for (const frame of packSeats(game).map(unpack)) {
          const shot = frame.releases[0]
          assert.equal(shot.outcome, open ? 'hit' : 'block')
          assert.equal(shot.endX, at(-CAMP_RADIUS).x)
        }
      }
    })
    test(`${weapon} Auto holds fire behind a protected camp, fires at an exposed one · ${s}`, () => {
      for (const open of [false, true]) {
        const { game, actor, input, tick, enemy, defender } = lane(s, weapon, open)
        tick(2)
        assert.equal(game.exposed[enemy], open)
        // Walking a possessed ground unit into the ring would open the camp.
        actor.dir = s ? Math.PI : 0
        input({ auto: true, aim: null }, s)
        tick()
        assert.equal(!!actor.guide?.target, open)
        tick(12)
        assert.equal(defender.hp, HERO_HP)
        assert.equal(game.releases.length, Number(open))
      }
    })
  }
  test('heavy pierces the first soldier, stops at the camp and spends no extra siege damage · ' + s, () => {
    const { game, b, actor, defender, at, enemy } = lane(s, 'bow')
    const soldier = b.units(enemy)[0]
    Object.assign(soldier, at(-95))
    game.exposed[enemy] = true
    const hp = game.camps[enemy],
      health = soldier.hp
    b.fight.strike(actor, 'heavy', 0)
    assert(soldier.hp < health)
    assert.equal(defender.hp, HERO_HP)
    assert.equal(game.camps[enemy], hp)
    const shot = game.releases[0]
    assert.equal(shot.through?.length, 1)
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
