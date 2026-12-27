import { test } from 'node:test'
import assert from 'node:assert/strict'
import { observe } from '../bench/engagements'
import { field } from './fixture'
import { TYPES } from '../src/game/content'

test('scripted battles count actual branch roles, keep historical comparison and exclude ordinary family units', () => {
  for (const k of ['mage', 'spellblade', 'tempest', 'wizard'] as const) {
    const { b, game, blue, left, right } = field()
    const sample = observe(game)
    Object.assign(blue, { path: 'magic', primary: 'arcane', phase: 2, era: 3 })
    const unit = left[0],
      opponent = right[0]
    Object.assign(opponent, { x: unit.x + 30, y: unit.y })
    b.train(unit, k)
    for (let i = 1; i <= 8; i++) {
      game.tick = i * 60
      unit.hp = TYPES[k].hp
      opponent.hp = TYPES[opponent.kind].hp
      b.fight.hurt(unit, 2, opponent)
      b.fight.hurt(opponent, 2, unit)
    }
    const data = sample.result(0)
    assert.equal(data.fights, k === 'mage' ? 0 : 1)
    assert.equal(data.legacy.fights, k === 'mage' || k === 'wizard' ? 1 : 0)
  }
})
test('an undefended camp hit alone never becomes a major combat contact', () => {
  const { game, b, blue, left } = field()
  const observer = observe(game)
  Object.assign(blue, { path: 'magic', primary: 'arcane', phase: 2, era: 3 })
  b.train(left[0], 'wizard')
  game.exposed[1] = true
  for (let i = 1; i <= 8; i++) {
    game.tick = i * 60
    game.campHit(1, 10, left[0])
  }
  const data = observer.result(0)
  assert.equal(data.fights, 0)
  assert.equal(data.deployments[0].combat, undefined)
  assert.equal(data.legacy.fights, 0)
})
